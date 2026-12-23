import type { Effect, GameModeDefinition, GameState, GeneralsChosenEvent, SeatEliminatedEvent, SkillTrigger } from 'engine';
import { shuffle, isInPlay } from 'engine';
import { identityPool } from './identity';
import { roleModeTable } from './setupHelpers';
import { discardEliminatedSeatTrigger, drawPhaseTrigger, hpDropTriggers, judgmentPhaseTrigger, spareDealTrigger } from './commonTriggers';
import { landlordResult, LANDLORD_SEATS } from './landlordRules';
import { draw, heal, isHurt } from '../shared/skills';

// The skills the Landlord gains once its General is chosen (their definitions are in the registry's `skills`).
// Domineer comes first: its Prepare Phase draw resolves before Soar checks the hand (landlordSkills.ts).
export const LANDLORD_SKILL_IDS = ['domineer', 'soar'] as const;

// Candidates: the Landlord is dealt 5, each Peasant 3 once the Landlord has chosen.
const LANDLORD_CANDIDATES = 5;
const PEASANT_CANDIDATES = 3;
// The Landlord's extra max HP (and HP).
const LANDLORD_HP_BONUS = 1;

// When the Landlord's General is chosen: +1 max HP and HP, then Domineer and Soar on the Main General.
const landlordBonusTrigger: SkillTrigger = {
  point: 'after:GeneralsChosenEvent',
  condition: (state, subject) => state.seats.find((s) => s.id === (subject as GeneralsChosenEvent).seatId)?.role === 'landlord',
  effect: (_state, subject): Effect[] => {
    const seatId = (subject as GeneralsChosenEvent).seatId;
    return [
      { kind: 'GrantMaxHpEffect', seatId, amount: LANDLORD_HP_BONUS },
      ...LANDLORD_SKILL_IDS.map((skillId): Effect => ({ kind: 'GainSkillEffect', seatId, slot: 'main', skillId })),
    ];
  },
};

// A Peasant's elimination, while the game goes on, rewards the surviving Peasant: draw 2 cards, or recover 1 HP
// (offered only when hurt; at full HP the draw is automatic). The ids and labels match the partner reward's.
const peasantRewardTrigger: SkillTrigger = {
  point: 'after:SeatEliminatedEvent',
  afterSkills: true,
  condition: (state, subject) => {
    const victim = state.seats.find((s) => s.id === (subject as SeatEliminatedEvent).seatId);
    return victim?.role === 'peasant' && landlordResult(state) === null && survivingPeasant(state) !== undefined;
  },
  effect: (state): Effect[] => {
    const seatId = survivingPeasant(state)!.id;
    if (!isHurt(state, seatId)) return [draw(seatId, 2)];
    return [
      {
        kind: 'OpenChoiceEffect',
        choice: {
          id: `peasant-reward-${seatId}-${state.log.length}`,
          seatId,
          reason: { kind: 'peasant-reward' },
          verb: 'pick',
          options: [
            { id: 'recover', shows: { kind: 'label', text: 'Recover 1 HP' }, effects: [heal(seatId, 1)] },
            { id: 'draw', shows: { kind: 'label', text: 'Draw 2 Cards' }, effects: [draw(seatId, 2)] },
          ],
        },
      },
    ];
  },
};

const survivingPeasant = (state: GameState) => state.seats.find((s) => s.role === 'peasant' && isInPlay(s));

export const landlordMode: GameModeDefinition = {
  id: 'landlord',
  maxSeats: () => LANDLORD_SEATS,

  setup: (seatIds, registry, rng, rules) => {
    if (rules?.deck !== undefined && rules.deck !== 'identity') {
      throw new Error(`Landlord is dealt from the Identity deck, not "${rules.deck}"`);
    }
    if (seatIds.length !== LANDLORD_SEATS) {
      throw new Error(`Landlord needs exactly ${LANDLORD_SEATS} seats; got ${seatIds.length}`);
    }
    const addOns = rules?.addOnPackIds ?? [];
    const pool = identityPool(registry, addOns);
    // The Landlord is named by the rules, else drawn at random; done before the deal so the seed order is fixed.
    let afterRoles = rng;
    let landlordSeatId = rules?.landlordSeatId;
    if (landlordSeatId === undefined) {
      const drawn = shuffle(seatIds, rng);
      landlordSeatId = drawn.items[0];
      afterRoles = drawn.rng;
    } else if (!seatIds.includes(landlordSeatId)) {
      throw new Error(`The Landlord seat "${landlordSeatId}" is not at the table`);
    }
    const peasants = seatIds.filter((id) => id !== landlordSeatId);
    if (pool.length < LANDLORD_CANDIDATES) throw new Error(`Landlord needs at least ${LANDLORD_CANDIDATES} Generals to deal; the pool has ${pool.length}`);
    // The Landlord's pick is left out of the later deal, so the pool must cover 3 for each Peasant without it.
    if (pool.length - 1 < peasants.length * PEASANT_CANDIDATES) throw new Error('Landlord has too few Generals to deal the Peasants');

    const { items: dealt, rng: afterLandlordDeal } = shuffle(pool, afterRoles);
    const { items: later, rng: afterDeal } = shuffle(pool, afterLandlordDeal);
    // The Peasants are listed with nothing yet: A key means "still has to choose".
    const candidates: Record<string, string[]> = Object.fromEntries(seatIds.map((id) => [id, [] as string[]]));
    candidates[landlordSeatId] = dealt.slice(0, LANDLORD_CANDIDATES);
    const laterDeal = { seatIds: peasants, pool: later, perSeat: PEASANT_CANDIDATES };

    // Every role is public from the start.
    const { seats, players, zones, rng: currentRng } = roleModeTable(seatIds, registry, afterDeal, (id) => ({ role: id === landlordSeatId ? 'landlord' : 'peasant', revealed: true }));

    const state: GameState = {
      seats,
      players,
      // The Landlord takes the first turn.
      turn: { turnNumber: 1, ownerSeatId: landlordSeatId, extraTurnStack: [] },
      phase: 'GeneralSelection',
      zones,
      pendingResponse: null,
      log: [],
      rng: currentRng,
      result: null,
      // The Landlord chooses alone first, then both Peasants at once.
      generalSelection: { candidates, generalsPerSeat: 1, firstSeatId: landlordSeatId, laterDeal, hpBonus: { [landlordSeatId]: LANDLORD_HP_BONUS } },
      ...(rules ? { rules } : {}),
    };
    return { state, rng: currentRng };
  },

  checkWinCondition: landlordResult,

  triggers: [
    judgmentPhaseTrigger,
    discardEliminatedSeatTrigger,
    drawPhaseTrigger,
    landlordBonusTrigger,
    spareDealTrigger,
    peasantRewardTrigger,
    ...hpDropTriggers('after:DamageDealtEvent'),
    ...hpDropTriggers('after:HpLostEvent'),
  ],
};
