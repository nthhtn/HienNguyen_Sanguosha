import type {
  ContentRegistry,
  DamageDealtEvent,
  Effect,
  GameModeDefinition,
  GameState,
  GeneralsChosenEvent,
  HpLostEvent,
  Seat,
  SeatDiedEvent,
  SeatRegroupDueEvent,
  SeatSavedEvent,
  SkillTrigger,
  TriggerPoint,
} from 'engine';
import { shuffle, isInPlay } from 'engine';
import { identityPool } from './identity';
import { roleModeTable } from './setupHelpers';
import { discardEliminatedSeatTrigger, drawPhaseTrigger, hpDropTriggers, judgmentPhaseTrigger } from './commonTriggers';
import {
  ALLY_CANDIDATES,
  ALLY_ROLES_IN_TURN_ORDER,
  BANNED_GENERAL_IDS,
  EXCLUDED_CARD_IDS,
  HULAO_GATE_SEATS,
  hulaoGateResult,
  OPENING_HANDS,
  REGROUP_DRAW,
  RETREAT_TURNS,
  type HulaoGateRole,
} from './hulaoGateRules';
import { draw, heal, isHurt } from '../shared/skills';

// Hulao Gate (spec docs/superpowers/specs/2026-12-21-hulao-gate-mode-design.md): a fixed Lü Bu against three Allies.

// Lü Bu's fixed General: the Identity deck's Lü Bu (Matchless), seated at setup with 8 max HP and Horsemanship gained
// on his Main General. No seat chooses him, and he is banned from the Allies' pool.
export const LUBU_GENERAL_ID = 'lu-bu';
export const LUBU_FIRST_FORM_HP = 8;
export const LUBU_FIRST_FORM_GAINED_SKILL_IDS = ['horsemanship'] as const;

// The flip to the Enraged God of War: at this HP or less, max HP and HP become this, and he gains these skills.
export const FLIP_AT_HP = 4;
export const LUBU_SECOND_FORM_HP = 4;
export const LUBU_SECOND_FORM_SKILL_IDS = ['asura', 'divine-wrath', 'divine-halberd'] as const;
// The seat mark that records the flip (it happens once). Public seat state: The app reads it for the form label.
export const LUBU_FLIPPED_MARK = 'hulao-gate:enraged';

// The skill each Ally gains with its General.
export const ALLY_SKILL_ID = 'ally-reforge';

const isAllyRole = (role: string | undefined): boolean => (ALLY_ROLES_IN_TURN_ORDER as readonly string[]).includes(role ?? '');
const seatOf = (state: GameState, seatId: string | undefined): Seat | undefined => state.seats.find((s) => s.id === seatId);

// The Allies' pool: Identity's (no God Generals; the OKF add-on when ticked) less the banned Generals.
export function hulaoGatePool(registry: ContentRegistry, addOnPackIds: readonly string[] = []): string[] {
  return identityPool(registry, addOnPackIds).filter((id) => !BANNED_GENERAL_IDS.includes(id));
}

// Lü Bu's first form has not flipped yet.
const unflipped = (seat: Seat | undefined): seat is Seat => !!seat && seat.role === 'lubu' && isInPlay(seat) && !seat.marks?.[LUBU_FLIPPED_MARK];

// The flip, in order: the mark (once only), max HP and HP to 4 with no HP events (chain and face-down clear; one public
// SeatTransformedEvent, so the board shows the new form at its own beat), the three second-form skills on his Main
// General (Matchless and Horsemanship stay), then the turn in progress is cut short for his extra turn (in his own turn
// the extra turn replaces it).
function flipEffects(seatId: string): Effect[] {
  return [
    { kind: 'IncrementEffect', scope: 'seat', seatId, key: LUBU_FLIPPED_MARK, by: 1 },
    { kind: 'TransformSeatEffect', seatId, maxHp: LUBU_SECOND_FORM_HP, hp: LUBU_SECOND_FORM_HP },
    ...LUBU_SECOND_FORM_SKILL_IDS.map((skillId): Effect => ({ kind: 'GainSkillEffect', seatId, slot: 'main', skillId })),
    { kind: 'CutShortTurnEffect', extraSeatId: seatId },
  ];
}

// The flip check, where an HP drop has resolved (after the damage's or HP loss's own skills) and when a dying Lü Bu is
// saved: an unflipped Lü Bu alive with 1 to 4 HP flips. At 0 or less he is dying first, and flips only once saved.
function flipTrigger(point: TriggerPoint, seatIdOf: (subject: unknown) => string | undefined): SkillTrigger {
  return {
    point,
    afterSkills: true,
    condition: (state, subject) => {
      const seat = seatOf(state, seatIdOf(subject));
      return unflipped(seat) && seat.combinedHp > 0 && seat.combinedHp <= FLIP_AT_HP;
    },
    effect: (_state, subject) => flipEffects(seatIdOf(subject)!),
  };
}

const damagedSeatId = (subject: unknown): string | undefined => {
  const target = (subject as DamageDealtEvent).damage.target;
  return target.kind === 'seat' ? target.seatId : undefined;
};

const flipTriggers: SkillTrigger[] = [
  flipTrigger('after:DamageDealtEvent', damagedSeatId),
  flipTrigger('after:HpLostEvent', (subject) => (subject as HpLostEvent).seatId),
  flipTrigger('after:SeatSavedEvent', (subject) => (subject as SeatSavedEvent).seatId),
];

// Each Ally gains Reforge with its General.
const allySkillTrigger: SkillTrigger = {
  point: 'after:GeneralsChosenEvent',
  condition: (state, subject) => isAllyRole(seatOf(state, (subject as GeneralsChosenEvent).seatId)?.role),
  effect: (_state, subject): Effect[] => [{ kind: 'GainSkillEffect', seatId: (subject as GeneralsChosenEvent).seatId, slot: 'main', skillId: ALLY_SKILL_ID }],
};

// The other Allies in play, in turn order after `seatId`.
function otherAlliesInPlay(state: GameState, seatId: string): Seat[] {
  const from = seatOf(state, seatId)?.index ?? 0;
  const n = state.seats.length;
  return state.seats
    .filter((s) => s.id !== seatId && isAllyRole(s.role) && isInPlay(s))
    .sort((a, b) => ((a.index - from + n) % n) - ((b.index - from + n) % n));
}

// The death penalty: when an Ally dies, each other Ally in play (not retreating, never the dead Ally) draws 1 card or
// recovers 1 HP (offered only when hurt; at full HP the draw is automatic). After the dead Ally's own skills; before it
// retreats (the hook's effects run after the death triggers).
const deathPenaltyTrigger: SkillTrigger = {
  point: 'after:SeatDiedEvent',
  afterSkills: true,
  condition: (state, subject) => {
    const { seatId } = subject as SeatDiedEvent;
    return isAllyRole(seatOf(state, seatId)?.role) && otherAlliesInPlay(state, seatId).length > 0;
  },
  effect: (state, subject): Effect[] =>
    otherAlliesInPlay(state, (subject as SeatDiedEvent).seatId).map(({ id }): Effect => {
      if (!isHurt(state, id)) return draw(id, 1);
      return {
        kind: 'OpenChoiceEffect',
        choice: {
          id: `death-penalty-${id}-${state.log.length}`,
          seatId: id,
          reason: { kind: 'death-penalty' },
          verb: 'pick',
          options: [
            { id: 'recover', shows: { kind: 'label', text: 'Recover 1 HP' }, effects: [heal(id, 1)] },
            { id: 'draw', shows: { kind: 'label', text: 'Draw 1 Card' }, effects: [draw(id, 1)] },
          ],
        },
      };
    }),
};

// A retreating Ally's third turn: it regroups at its General's full max HP (restored first, should the death have
// been its max HP reaching 0) and draws 4, then plays the turn.
const regroupTrigger: SkillTrigger = {
  point: 'after:SeatRegroupDueEvent',
  condition: (state, subject) => !!seatOf(state, (subject as SeatRegroupDueEvent).seatId)?.retreat,
  effect: (state, subject, _owner, registry): Effect[] => {
    const seat = seatOf(state, (subject as SeatRegroupDueEvent).seatId)!;
    const printed = registry?.generals.get(seat.generals?.main.generalDefinitionId ?? '')?.maxHp;
    const maxHp = printed ?? seat.maxCombinedHp;
    return [
      { kind: 'ResetHpEffect', seatId: seat.id, maxHp, hp: maxHp },
      { kind: 'RegroupSeatEffect', seatId: seat.id, draw: REGROUP_DRAW },
    ];
  },
};

export const hulaoGateMode: GameModeDefinition = {
  id: 'hulao-gate',
  maxSeats: () => HULAO_GATE_SEATS,

  setup: (seatIds, registry, rng, rules) => {
    if (rules?.deck !== undefined && rules.deck !== 'identity') {
      throw new Error(`Hulao Gate is dealt from the Identity deck, not "${rules.deck}"`);
    }
    if (seatIds.length !== HULAO_GATE_SEATS) {
      throw new Error(`Hulao Gate needs exactly ${HULAO_GATE_SEATS} seats; got ${seatIds.length}`);
    }
    const lubuGeneral = registry.generals.get(LUBU_GENERAL_ID);
    if (!lubuGeneral) throw new Error(`Hulao Gate needs the General "${LUBU_GENERAL_ID}"`);
    const pool = hulaoGatePool(registry, rules?.addOnPackIds ?? []);
    // Lü Bu's seat is named by the rules, else drawn at random; done before the deal so the seed order is fixed.
    let afterRoles = rng;
    let lubuSeatId = rules?.lubuSeatId;
    if (lubuSeatId === undefined) {
      const drawn = shuffle(seatIds, rng);
      lubuSeatId = drawn.items[0];
      afterRoles = drawn.rng;
    } else if (!seatIds.includes(lubuSeatId)) {
      throw new Error(`The Lü Bu seat "${lubuSeatId}" is not at the table`);
    }
    // The Allies take Vanguard, Center and Marshal in turn order after Lü Bu.
    const lubuIndex = seatIds.indexOf(lubuSeatId);
    const allies = [1, 2, 3].map((step) => seatIds[(lubuIndex + step) % HULAO_GATE_SEATS]);
    const roles: Record<string, HulaoGateRole> = { [lubuSeatId]: 'lubu', ...Object.fromEntries(allies.map((id, i) => [id, ALLY_ROLES_IN_TURN_ORDER[i]])) };
    if (pool.length < allies.length * ALLY_CANDIDATES) throw new Error(`Hulao Gate needs ${allies.length * ALLY_CANDIDATES} Generals to deal; the pool has ${pool.length}`);

    // Each Ally is dealt 4 disjoint candidates from one shuffled pool; the three choose at the same time.
    const { items: dealt, rng: afterDeal } = shuffle(pool, afterRoles);
    const candidates: Record<string, string[]> = Object.fromEntries(allies.map((id, i) => [id, dealt.slice(i * ALLY_CANDIDATES, (i + 1) * ALLY_CANDIDATES)]));

    // Every role is public from the start. The deck has no Lightning or Indulgence; hands are 8, 4, 3 and 5.
    const table = roleModeTable(seatIds, registry, afterDeal, (id) => ({ role: roles[id], revealed: true }), {
      excludeCardIds: [...EXCLUDED_CARD_IDS],
      openingHand: (id) => OPENING_HANDS[roles[id]],
    });
    // Lü Bu is seated at once with his fixed General, 8 max HP and HP, and Horsemanship.
    const seats = table.seats.map((s): Seat =>
      s.id === lubuSeatId
        ? {
            ...s,
            kingdom: lubuGeneral.kingdom,
            generals: { main: { generalDefinitionId: LUBU_GENERAL_ID, revealed: true } },
            combinedHp: LUBU_FIRST_FORM_HP,
            maxCombinedHp: LUBU_FIRST_FORM_HP,
            gainedSkills: LUBU_FIRST_FORM_GAINED_SKILL_IDS.map((skillId) => ({ slot: 'main' as const, skillId })),
          }
        : s,
    );

    const state: GameState = {
      seats,
      players: table.players,
      // Lü Bu takes the first turn.
      turn: { turnNumber: 1, ownerSeatId: lubuSeatId, extraTurnStack: [] },
      phase: 'GeneralSelection',
      zones: table.zones,
      pendingResponse: null,
      log: [],
      rng: table.rng,
      result: null,
      // Lü Bu's General is fixed and public, so the Allies see it while they choose.
      generalSelection: { candidates, generalsPerSeat: 1, publicSeatIds: [lubuSeatId] },
      ...(rules ? { rules } : {}),
    };
    return { state, rng: table.rng };
  },

  checkWinCondition: hulaoGateResult,

  // An Ally who dies retreats; Lü Bu's death is a plain elimination.
  onUnsavedDeath: (state, seatId) => (isAllyRole(seatOf(state, seatId)?.role) ? [{ kind: 'RetreatSeatEffect', seatId, turns: RETREAT_TURNS }] : null),

  triggers: [
    judgmentPhaseTrigger,
    discardEliminatedSeatTrigger,
    drawPhaseTrigger,
    allySkillTrigger,
    deathPenaltyTrigger,
    regroupTrigger,
    ...hpDropTriggers('after:DamageDealtEvent'),
    ...hpDropTriggers('after:HpLostEvent'),
    ...flipTriggers,
  ],
};
