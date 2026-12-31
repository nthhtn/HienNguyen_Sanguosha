import { canBeRemoved, createGame, generalSlots, isInPlay, pairHpSum, printedGeneralId, skillsInPlay } from 'engine';
import type { ContentRegistry, DamageDealtEvent, Effect, GameModeDefinition, GameState, GeneralDefinition, GeneralOwner, PhaseEndingEvent, SkillDefinition, SkillTrigger } from 'engine';
import { buildContentRegistry, guozhanMaxSeats, guozhanMode, removeGeneral } from 'content';
import { runGame } from './runGame';
import { findStepLeaks } from './leaks';
import { checkCardPlacement, checkInvariants, checkRestingState } from './invariants';

// Stand-in skills, until the pack has Generals of its own: one of each way the pack removes a General.
type Slot = 'main' | 'deputy';
const seatOf = (state: GameState, id: string) => state.seats.find((s) => s.id === id)!;
const removable = (state: GameState, seatId: string, slot: Slot) => isInPlay(seatOf(state, seatId)) && canBeRemoved(seatOf(state, seatId).generals?.[slot]);
// Once per turn, however it was used: nothing in the log since the turn began was removed by `skillId`.
const unusedThisTurn = (state: GameState, skillId: string) => {
  const from = state.log.map((e) => e.kind).lastIndexOf('TurnAdvancedEvent');
  return !state.log.slice(from + 1).some((e) => e.kind === 'GeneralRemovedEvent' && e.abilityId === skillId);
};
const reasonOf = (owner: GeneralOwner) => ({ kind: 'ability' as const, owner, abilityId: owner.skillId });
const idOf = (state: GameState, owner: GeneralOwner) => `${owner.skillId}-${owner.seatId}-${state.log.length}`;
// A bot says Don't to an ask it does not know, so these open their pick at once. That would show a face-down General: they
// wait until theirs is face up.
const onDamage = (whose: (event: DamageDealtEvent) => string | null, when: (state: GameState, owner: GeneralOwner) => boolean, open: (state: GameState, owner: GeneralOwner) => Effect[]): SkillTrigger => ({
  point: 'after:DamageDealtEvent',
  condition: (state, subject, owner) => owner?.kind === 'general' && whose(subject as DamageDealtEvent) === owner.seatId && !!seatOf(state, owner.seatId).generals?.[owner.slot]?.revealed && when(state, owner),
  effect: (state, _subject, owner) => open(state, owner as GeneralOwner),
});

// Once per turn, in his Play Phase or after damage he deals: removes the Deputy General of another player.
const ousted = (state: GameState, userId: string) => state.seats.map((s) => s.id).filter((id) => id !== userId && removable(state, id, 'deputy'));
const canOust = (state: GameState, owner: GeneralOwner) => isInPlay(seatOf(state, owner.seatId)) && unusedThisTurn(state, owner.skillId) && ousted(state, owner.seatId).length > 0;
const openOust = (state: GameState, owner: GeneralOwner): Effect[] => [{
  kind: 'OpenSelectionEffect',
  selection: {
    id: idOf(state, owner), seatId: owner.seatId, reason: reasonOf(owner), of: 'seats', eligibleIds: ousted(state, owner.seatId), min: 1, max: 1,
    then: { kind: 'skill-step', step: { kind: 'SkillStepEffect', owner, step: 'chosen', data: {} } }, onCancel: [],
  },
}];
const oust: SkillDefinition = {
  id: 'zz-oust',
  active: { canUse: (state, { owner }) => canOust(state, owner), start: (state, { owner }) => openOust(state, owner) },
  triggers: [onDamage(({ damage }) => (damage.source?.kind === 'seat' ? damage.source.seatId : null), canOust, openOust)],
  onStep: (state, { owner, data }, registry) => ((data?.['picked'] as string[] | undefined) ?? []).flatMap((id) => removeGeneral(state, id, 'deputy', registry, owner.skillId)),
};

// In his Play Phase, or after damage he survives: may remove one of his own Generals.
const openRetire = (state: GameState, owner: GeneralOwner): Effect[] => {
  // The rule-based bot takes the first option: it changes with the turn, so that it removes both kinds.
  const slots: Slot[] = state.turn.turnNumber % 2 ? ['main', 'deputy'] : ['deputy', 'main'];
  const own = slots.filter((slot) => removable(state, owner.seatId, slot));
  return [{
    kind: 'OpenChoiceEffect',
    choice: {
      id: idOf(state, owner), seatId: owner.seatId, reason: reasonOf(owner), verb: 'pick',
      options: [
        ...own.map((slot) => ({ id: slot, shows: { kind: 'label' as const, text: slot }, effects: [{ kind: 'SkillStepEffect' as const, owner, step: slot, data: {} }] })),
        { id: 'keep', shows: { kind: 'label', text: 'keep' }, effects: [] },
      ],
    },
  }];
};
const canRetire = (state: GameState, { seatId }: GeneralOwner) =>
  seatOf(state, seatId).combinedHp > 0 && (removable(state, seatId, 'main') || removable(state, seatId, 'deputy'));
const retire: SkillDefinition = {
  id: 'zz-retire',
  active: { usesPerTurn: 1, canUse: (state, { owner }) => canRetire(state, owner), start: (state, { owner }) => openRetire(state, owner) },
  triggers: [onDamage(({ damage }) => (damage.target.kind === 'seat' ? damage.target.seatId : null), canRetire, openRetire)],
  onStep: (state, { owner, step }, registry) => removeGeneral(state, owner.seatId, step as Slot, registry, owner.skillId),
};

// Compulsory: as his Play Phase ends, his own Deputy General is removed.
const wane: SkillDefinition = {
  id: 'zz-wane',
  compulsory: true,
  triggers: [{
    point: 'after:PhaseEndingEvent',
    condition: (state, subject, owner) => {
      const { phase, seatId } = subject as PhaseEndingEvent;
      return owner?.kind === 'general' && phase === 'Play' && seatId === owner.seatId && removable(state, seatId, 'deputy');
    },
    effect: (state, _subject, owner, registry) => removeGeneral(state, (owner as GeneralOwner).seatId, 'deputy', registry!, 'zz-wane'),
  }],
};

const KINGDOMS = ['Wei', 'Shu', 'Wu', 'Qun'] as const;

// The real content plus 24 stand-in Generals of the pack, 6 per Kingdom; every Kingdom gets all three kinds, with 3 and 4 HP.
function registryWithStandIns(): ContentRegistry {
  const registry = buildContentRegistry();
  // The rule-based bot reveals a General only for a skill it knows: the first two kinds have Zhou Yu's Brave Gesture too.
  const shows = registry.generals.get('kingdomWars:zhou-yu')!.skills.find((s) => s.id === 'brave-gesture')!;
  const kinds = [[oust, shows], [retire, shows], [wane]];
  for (let i = 0; i < 24; i++) {
    const id = `kingdomWars:zz-${i}`;
    const row = Math.floor(i / 4);
    const general: GeneralDefinition = { id, kingdom: KINGDOMS[i % 4], maxHp: 3 + (row % 2), gender: row % 2 ? 'female' : 'male', pack: 'momentum', skills: kinds[row % 3] };
    registry.generals.set(id, general);
  }
  return registry;
}

const newCounts = () => ({
  'Deputies removed face up': 0, 'Deputies removed face down': 0, 'Main Generals removed': 0, 'rounding draws after a removal': 0, 'Generals revealed beside a Soldier': 0,
});

// Guozhan, telling `onDraw` the seat of every rounding draw: the one bonus on a reveal that draws exactly 1 card. The log
// alone cannot tell it from a card the revealed General's own skill draws.
function modeTellingDraws(onDraw: (seatId: string) => void): GameModeDefinition {
  const triggers = guozhanMode.triggers.map((trigger): SkillTrigger => (trigger.point !== 'after:GeneralRevealedEvent' ? trigger : {
    ...trigger,
    effect: (...args) => {
      const effects = trigger.effect(...args) as Effect[];
      const [first] = effects;
      if (first?.kind === 'DrawCardsEffect' && first.count === 1) onDraw(first.seatId);
      return effects;
    },
  }));
  return { ...guozhanMode, triggers };
}

// Reads a finished game's log: counts what the removals did, and gives what went wrong. `draws`: the seats of the rounding draws.
function readRemovals({ log, seats }: GameState, draws: readonly string[], registry: ContentRegistry, counts: ReturnType<typeof newCounts>): string[] {
  const wrong: string[] = [];
  // The places that are face up, those a Soldier took, and the seats that have had both face up (a death reveals too, but pays nothing).
  const up = new Set<string>();
  const gone = new Set<string>();
  const wasFull = new Set<string>();
  const fullBesideSoldier = new Set<string>();
  // Places revealed for no skill, with no card played and no phase begun since: a removal that follows revealed them.
  let justShown = new Set<string>();
  for (const event of log) {
    if (event.kind === 'PhaseChangedEvent' || event.kind === 'CardPlayedEvent') justShown = new Set();
    if (event.kind !== 'GeneralRevealedEvent' && event.kind !== 'GeneralHiddenEvent' && event.kind !== 'GeneralRemovedEvent') continue;
    const { seatId, slot } = event;
    const place = `${seatId}:${slot}`;
    const other = `${seatId}:${slot === 'main' ? 'deputy' : 'main'}`;
    if (event.kind === 'GeneralHiddenEvent') {
      if (gone.has(place)) wrong.push(`the Soldier of ${place} was turned face down`);
      up.delete(place);
    } else if (event.kind === 'GeneralRemovedEvent') {
      if (gone.has(place)) wrong.push(`${place} was removed twice`);
      if (!up.has(place)) wrong.push(`${place} was removed face down`);
      gone.add(place);
      counts[slot === 'main' ? 'Main Generals removed' : justShown.has(place) ? 'Deputies removed face down' : 'Deputies removed face up']++;
    } else {
      up.add(place);
      if (!event.forAbilityId) justShown.add(place);
      if (event.onDeath || !up.has(other)) continue;
      if (gone.has(other)) counts['Generals revealed beside a Soldier']++;
      if (gone.has(other) && !wasFull.has(seatId)) fullBesideSoldier.add(seatId);
      wasFull.add(seatId);
    }
  }
  // The printed HP counts, the removed General's too: 1 card for an odd sum, once, the first time both places are face up.
  for (const { id, generals } of seats) {
    if (!generals?.deputy || (!generals.main.removed && !generals.deputy.removed)) continue;
    const [main, deputy] = [generals.main, generals.deputy].map((g) => registry.generals.get(printedGeneralId(g))!);
    const due = wasFull.has(id) && pairHpSum(main, deputy) % 2 === 1 ? 1 : 0;
    const drawn = draws.filter((seatId) => seatId === id).length;
    if (drawn !== due) wrong.push(`${id} had ${drawn} rounding draws, not ${due}`);
    if (fullBesideSoldier.has(id)) counts['rounding draws after a removal'] += drawn;
  }
  return wrong;
}

describe('simulation: Guozhan games with removed Generals', () => {
  it('plays seeded games to a result with no engine error, no leak, no misplaced card and no broken invariant', () => {
    const registry = registryWithStandIns();
    const sizes = [2, 4, 6, 8, guozhanMaxSeats(registry, 'kingdomWars', ['momentum'])];
    const packs = [['momentum'], ['momentum', 'formation'], ['momentum', 'strategicAdvantage'], ['momentum', 'formation', 'strategicAdvantage']];
    const failures: string[] = [];
    // What the removals did, over all the games.
    const counts = newCounts();
    const rows: string[] = [];
    for (let seed = 1; seed <= 30; seed++) {
      const numSeats = sizes[(seed - 1) % 5];
      const kind = Math.floor((seed - 1) / 5) % 2 ? 'random' : 'rule-based';
      const addOnPackIds = packs[(seed - 1) % 4];
      // 20 of the 30 games have the Synergistic Partners reward, which may come between a reveal and its removal.
      const partnerReward = Math.floor((seed - 1) / 10) % 2 === 0;
      const where = `seed ${seed} (${numSeats} seats, ${kind}, ${addOnPackIds.join(' + ')})`;
      const seatIds = Array.from({ length: numSeats }, (_, i) => `seat-${i}`);
      const initial = createGame(guozhanMode, registry, seatIds, seed * 31 + 7, { deck: 'kingdomWars', addOnPackIds, partnerReward });
      let prev: GameState = initial;
      const broken = new Set<string>();
      const draws: string[] = [];
      const mode = modeTellingDraws((seatId) => void draws.push(seatId));
      // Only what the seat gained or was granted is left in a Soldier's place.
      const checkSoldierSkills = (next: GameState) => {
        for (const seat of next.seats) {
          if (!seat.generals) continue;
          for (const slot of generalSlots(seat.generals)) {
            if (!seat.generals[slot]!.removed) continue;
            const given = new Set([...(seat.gainedSkills ?? []), ...(next.turn.grantedSkills ?? []).filter((g) => g.seatId === seat.id)].filter((g) => g.slot === slot).map((g) => g.skillId));
            for (const { owner, skill } of skillsInPlay(next, seat.id, registry, true)) {
              if (owner.slot === slot && !given.has(skill.id)) broken.add(`the Soldier of ${seat.id} (${slot}) has ${skill.id}`);
            }
          }
        }
      };
      const record = (next: GameState) => {
        checkRestingState(next, registry).forEach((v) => broken.add(v));
        checkCardPlacement(next, registry).forEach((v) => broken.add(v));
        checkSoldierSkills(next);
        if (failures.length < 30) for (const leak of findStepLeaks(prev, next, registry)) failures.push(`${where}: ${leak}`);
        prev = next;
      };
      try {
        const { finalState, actionsSubmitted } = runGame(initial, { registry, mode }, seed, 20000, kind, record);
        readRemovals(finalState, draws, registry, counts).forEach((v) => broken.add(v));
        for (const problem of broken) failures.push(`${where}: ${problem}`);
        if (!finalState.result) failures.push(`${where}: no result in 20000 actions`);
        for (const violation of checkInvariants(finalState, registry)) failures.push(`${where}: ${violation}`);
        rows.push(`${where}: ${actionsSubmitted} actions, ${finalState.log.filter((e) => e.kind === 'GeneralRemovedEvent').length} removals`);
      } catch (e) {
        failures.push(`${where}: engine error ${(e as Error).message}`);
      }
    }
    if (process.env['SIM_VERBOSE']) process.stdout.write(`\n${JSON.stringify(counts)}\n${rows.join('\n')}\n`);
    expect(failures).toEqual([]);
    // The run only means something if every rule was met.
    expect(Object.entries(counts).filter(([, count]) => count === 0)).toEqual([]);
  }, 300_000);
});
