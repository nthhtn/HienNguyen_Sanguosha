import { createGame, resolve, skillsInPlay } from 'engine';
import type { Action, ContentRegistry, GameState, GeneralDefinition, SkillDefinition } from 'engine';
import { besiegedSeatIds, besiegersOf, buildContentRegistry, FORMATION_CALL_OPTIONS, formationMates, guozhanMaxSeats, guozhanMode, isFormationCallChoice, withFormationCall } from 'content';
import { runGame } from './runGame';
import { findStepLeaks } from './leaks';
import { checkCardPlacement, checkInvariants, checkRestingState } from './invariants';

// Stand-in skills, until the pack has Generals of its own: one of each kind the pack's rules add.
const row = withFormationCall({
  id: 'zz-row',
  modifiers: { distanceTo: (s, owner, from, to) => (from !== to && formationMates(s, owner).includes(to) ? 1 : 0) },
}, 'row');
const siege = withFormationCall({
  id: 'zz-siege',
  modifiers: {
    doubleShanFor: (s, owner, attacker, target) => {
      const by = besiegersOf(s, target);
      return !!by && by.includes(owner) && by.includes(attacker);
    },
  },
}, 'siege');
const mainOnly: SkillDefinition = { id: 'zz-main', slotOnly: 'main', halfHpCost: true };
const deputyOnly: SkillDefinition = {
  id: 'zz-deputy', slotOnly: 'deputy',
  active: { usesPerTurn: 1, canUse: () => true, start: (_s, { seatId }) => [{ kind: 'DrawCardsEffect', seatId, count: 1 }] },
};
const KINGDOMS = ['Wei', 'Shu', 'Wu', 'Qun'] as const;

// The real content plus 24 stand-in Generals of the pack, 6 per Kingdom; every Kingdom gets all four kinds. All of them
// pay the half HP as Main, so that enough seats do.
function registryWithStandIns(): ContentRegistry {
  const registry = buildContentRegistry();
  // A formation skill never asks to reveal its General and a bot has no reveal window, so a General with nothing else
  // would stay face down. Like the pack's own, each has a second skill: Zhou Yu's Brave Gesture, which bots use.
  const shows = registry.generals.get('kingdomWars:zhou-yu')!.skills.find((s) => s.id === 'brave-gesture')!;
  const kinds = [[row, shows, mainOnly], [siege, shows, mainOnly], [mainOnly], [deputyOnly, mainOnly]];
  for (let i = 0; i < 24; i++) {
    const id = `kingdomWars:zz-${i}`;
    const general: GeneralDefinition = { id, kingdom: KINGDOMS[i % 4], maxHp: 4, gender: 'male', pack: 'formation', skills: kinds[Math.floor(i / 4) % 4] };
    registry.generals.set(id, general);
  }
  return registry;
}

// Whether a Sha of `attacker` needs two Shan from `target` because of a siege.
function siegeDoublesShan(state: GameState, attacker: string, target: string, registry: ContentRegistry): boolean {
  const by = besiegersOf(state, target);
  return !!by && by.includes(attacker) && by.some((id) => skillsInPlay(state, id, registry).some(({ skill }) => skill.id === siege.id));
}

describe('simulation: Guozhan games with the Formation rules', () => {
  it('plays seeded games to a result with no engine error, no leak, no misplaced card and no broken invariant', () => {
    const registry = registryWithStandIns();
    const sizes = [2, 4, 6, 8, guozhanMaxSeats(registry, 'kingdomWars', ['formation'])];
    const failures: string[] = [];
    // What the pack's rules did, over all the games.
    const counts = { 'row calls': 0, 'siege calls': 0, joined: 0, refused: 0, 'players besieged': 0, 'Sha that need two Shan by a siege': 0, 'seats that paid half an HP': 0, 'Deputy-only skills used': 0, 'cards discarded for Dragon Phoenix': 0 };
    const rows: string[] = [];
    // 30 seeds: the first 20 meet every size with both bots, with and without the pack's cards.
    for (let seed = 1; seed <= 30; seed++) {
      const numSeats = sizes[(seed - 1) % 5];
      const kind = Math.floor((seed - 1) / 5) % 2 ? 'random' : 'rule-based';
      const addOnPackIds = (seed + Math.floor((seed - 1) / 10)) % 2 ? ['formation'] : ['formation', 'strategicAdvantage'];
      const where = `seed ${seed} (${numSeats} seats, ${kind}, ${addOnPackIds.join(' + ')})`;
      const seatIds = Array.from({ length: numSeats }, (_, i) => `seat-${i}`);
      const initial = createGame(guozhanMode, registry, seatIds, seed * 31 + 7, { deck: 'kingdomWars', addOnPackIds });
      let prev: GameState = initial;
      let besieged: ReadonlySet<string> = new Set();
      const broken = new Set<string>();
      // The max HP of every seat as it takes its Generals, worked out here: half the printed HP, 1 less for a General that pays in
      // the slot it takes. Read off the printed skills, not the engine's own helper.
      const checkMaxHp = (next: GameState) => {
        for (const seat of next.seats) {
          if (!seat.generals?.deputy || prev.seats.find((s) => s.id === seat.id)?.generals) continue;
          const [main, deputy] = [seat.generals.main, seat.generals.deputy].map((g) => registry.generals.get(g.generalDefinitionId)!);
          const pays = ({ skills }: GeneralDefinition, slot: 'main' | 'deputy') => (skills.some((s) => s.halfHpCost === true && s.slotOnly === slot) ? 1 : 0);
          const printed = main.maxHp + deputy.maxHp;
          const expected = Math.floor((printed - pays(main, 'main') - pays(deputy, 'deputy')) / 2);
          if (seat.maxCombinedHp !== expected) broken.add(`${seat.id} has ${seat.maxCombinedHp} max HP, not ${expected}`);
          if (seat.maxCombinedHp < Math.floor(printed / 2)) counts['seats that paid half an HP']++;
        }
      };
      // Each Sha a siege makes harder to dodge, as its first Shan is asked for. A window that a skill interrupts opens again.
      const windowsSeen = new Set<string>();
      const checkShan = (next: GameState) => {
        const window = next.pendingResponse;
        const step = window?.onAnswer?.[0];
        const key = `${next.turn.turnNumber}/${window?.id}`;
        if (!window || windowsSeen.has(key) || step?.kind !== 'CardStepEffect' || step.step !== 'sha-shan') return;
        const { needed, provided } = step.data as { needed: number; provided: number };
        if (provided !== 1 || !siegeDoublesShan(next, step.userSeatId, window.respondingSeatId, registry)) return;
        windowsSeen.add(key);
        counts['Sha that need two Shan by a siege']++;
        if (needed !== 2) broken.add(`a besieged ${window.respondingSeatId} was asked for ${needed} Shan`);
      };
      const record = (next: GameState) => {
        checkRestingState(next, registry).forEach((v) => broken.add(v));
        checkCardPlacement(next, registry).forEach((v) => broken.add(v));
        checkMaxHp(next);
        checkShan(next);
        for (const e of next.log.slice(prev.log.length)) {
          if (e.kind === 'SelectionMadeEvent' && e.reason.kind === 'ability' && e.reason.abilityId === 'dragon-phoenix') counts['cards discarded for Dragon Phoenix']++;
        }
        const now = besiegedSeatIds(next, registry);
        counts['players besieged'] += [...now].filter((id) => !besieged.has(id)).length;
        besieged = now;
        if (failures.length < 30) for (const leak of findStepLeaks(prev, next, registry)) failures.push(`${where}: ${leak}`);
        prev = next;
      };
      const countDecision = ({ state, action }: { state: GameState; action: Action }) => {
        if (action.kind === 'UseSkillAction' && action.owner.kind === 'general') {
          const { skillId, slot } = action.owner;
          if (skillId === row.id) counts['row calls']++;
          if (skillId === siege.id) counts['siege calls']++;
          if (skillId === deputyOnly.id) counts['Deputy-only skills used']++;
          if (skillId === deputyOnly.id && slot !== 'deputy') broken.add('a Deputy-only skill was used by a Main General');
        } else if (action.kind === 'ChooseOptionAction' && state.pendingChoice && isFormationCallChoice(state.pendingChoice)) {
          counts[action.optionId === FORMATION_CALL_OPTIONS.refuse ? 'refused' : 'joined']++;
        }
      };
      try {
        const { finalState, actionsSubmitted } = runGame(initial, { registry, mode: guozhanMode }, seed, 20000, kind, record, undefined, countDecision);
        for (const problem of broken) failures.push(`${where}: ${problem}`);
        if (!finalState.result) failures.push(`${where}: no result in 20000 actions`);
        for (const violation of checkInvariants(finalState, registry)) failures.push(`${where}: ${violation}`);
        rows.push(`${where}: ${actionsSubmitted} actions`);
      } catch (e) {
        failures.push(`${where}: engine error ${(e as Error).message}`);
      }
    }
    if (process.env['SIM_VERBOSE']) process.stdout.write(`\n${JSON.stringify(counts)}\n${rows.join('\n')}\n`);
    expect(failures).toEqual([]);
    // The run only means something if every new rule was met.
    expect(Object.entries(counts).filter(([, count]) => count === 0)).toEqual([]);
  }, 300_000);

  // Four seats of four Kingdoms, all face up. The first to play wears Dragon Phoenix and holds a Sha; every other seat is at
  // 1 HP with two cards that save no one. The rest of the game is the bots' own.
  function phoenixWorn(registry: ContentRegistry): GameState {
    const ctx = { registry, mode: guozhanMode };
    const dealt = createGame(guozhanMode, registry, ['seat-0', 'seat-1', 'seat-2', 'seat-3'], 5, { deck: 'kingdomWars', addOnPackIds: ['formation'] });
    // No skill of its own, so no skill can come between the Sha and its target.
    KINGDOMS.forEach((kingdom, i) => {
      for (const n of [1, 2]) registry.generals.set(`plain-${i}-${n}`, { id: `plain-${i}-${n}`, kingdom, maxHp: 4, gender: 'male', skills: [] });
    });
    const start: GameState = { ...dealt, generalSelection: { candidates: Object.fromEntries(dealt.seats.map((s, i) => [s.id, [`plain-${i}-1`, `plain-${i}-2`]])) } };
    const chosen = start.seats.reduce((s, seat, i) => resolve(s, { kind: 'ChooseGeneralsAction', seatId: seat.id, mainId: `plain-${i}-1`, deputyId: `plain-${i}-2` }, ctx).state, start);
    const me = chosen.turn.ownerSeatId;
    const all = chosen.zones.flatMap((z) => z.cards);
    const take = (definitionId: string, count: number) => all.filter((c) => c.definitionId === definitionId).slice(0, count);
    const others = chosen.seats.filter((s) => s.id !== me);
    const spare = take('capture', 2).concat(take('steal', 4));
    const placed = new Map([[`${me}:equip`, take('dragon-phoenix', 1)], [`${me}:hand`, take('sha', 1)], ...others.map((s, i): [string, typeof all] => [`${s.id}:hand`, spare.slice(i * 2, i * 2 + 2)])]);
    const used = new Set([...placed.values()].flat().map((c) => c.instanceId));
    return {
      ...chosen,
      zones: chosen.zones.map((z) => ({ ...z, cards: placed.get(z.id) ?? (z.kind === 'drawPile' ? all.filter((c) => !used.has(c.instanceId)) : []) })),
      seats: chosen.seats.map((s) => ({
        ...s,
        combinedHp: s.id === me ? s.combinedHp : 1,
        allegiance: 'kingdom' as const,
        generals: { main: { ...s.generals!.main, revealed: true }, deputy: { ...s.generals!.deputy!, revealed: true } },
      })),
    };
  }

  it('Dragon Phoenix takes a hand card of the player its Sha brings to dying', () => {
    const registry = buildContentRegistry();
    const initial = phoenixWorn(registry);
    let prev = initial;
    let taken = 0;
    const problems = new Set<string>();
    const { finalState } = runGame(initial, { registry, mode: guozhanMode }, 5, 20000, 'rule-based', (next) => {
      [...checkRestingState(next, registry), ...checkCardPlacement(next, registry), ...findStepLeaks(prev, next, registry)].forEach((v) => problems.add(v));
      taken += next.log.slice(prev.log.length).filter((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === 'dragon-phoenix' && e.outcome === 'took-hand-card').length;
      prev = next;
    });
    expect([...problems, ...checkInvariants(finalState, registry)]).toEqual([]);
    expect(finalState.result).not.toBeNull();
    expect(taken).toBeGreaterThan(0);
  }, 120_000);
});
