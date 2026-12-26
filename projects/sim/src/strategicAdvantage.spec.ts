import { createGame } from 'engine';
import type { ContentRegistry, GameState } from 'engine';
import { bigKingdoms, buildContentRegistry, guozhanMaxSeats, guozhanMode } from 'content';
import { runGame } from './runGame';
import { findStepLeaks } from './leaks';
import { checkCardPlacement, checkInvariants, checkRestingState } from './invariants';

// The pack's cards that are not in the Kingdom Wars deck without it.
const PACK_CARDS = ['drowning', 'fight-together', 'alliance-feast', 'iron-armor', 'breastplate', 'jing-fan', 'wooden-ox', 'jade-seal',
  'lure-tiger', 'burning-camps', 'imperial-order', 'threaten-emperor', 'strategic-green-dragon-blade', 'strategic-sky-scorcher'];
const RULES = { deck: 'kingdomWars', addOnPackIds: ['strategicAdvantage'] };

const cardsIn = (state: GameState, zoneId: string | undefined) => state.zones.find((z) => z.id === zoneId)?.cards ?? [];

// Whether a worn Jade Seal makes the big Kingdoms differ from what they are without it.
function sealChangesBigKingdoms(state: GameState, registry: ContentRegistry): boolean {
  const isSeal = (c: { definitionId: string }) => c.definitionId === 'jade-seal';
  if (!state.zones.some((z) => z.kind === 'equip' && z.cards.some(isSeal))) return false;
  const without = { ...state, zones: state.zones.map((z) => (z.kind === 'equip' ? { ...z, cards: z.cards.filter((c) => !isSeal(c)) } : z)) };
  const names = (s: GameState) => [...bigKingdoms(s, registry)].sort().join();
  return names(state) !== names(without);
}

describe('simulation: Guozhan games with the Strategic Advantage pack', () => {
  it('plays seeded games to a result with no engine error, no leak, no misplaced card and no broken invariant', () => {
    const registry = buildContentRegistry();
    const sizes = [2, 4, 6, guozhanMaxSeats(registry, 'kingdomWars')];
    const failures: string[] = [];
    // How often each pack card was played, over all the games.
    const played: Record<string, number> = Object.fromEntries(PACK_CARDS.map((id) => [id, 0]));
    // What the two Treasures did, over all the games.
    const treasures = { 'put under': 0, 'played from under': 0, 'Ox moved': 0, 'Seal Ascertain': 0, 'games with a big Kingdom changed': 0 };
    // What the cards that bend the table's rules did, over all the games.
    const table = { 'players lured': 0, 'extra turns': 0, 'Sha with Green Dragon Blade': 0, 'Sha at several with Sky Scorcher': 0, 'Sha ended by a dodge': 0 };
    // Gifts of cards with an alliance mark, and whether the giver drew for them.
    const gifts = { 'gifts that drew': 0, 'gifts that drew nothing': 0 };
    const rows: string[] = [];
    // 26 seeds; every size is met by both bots. Fewer never see a Wooden Ox passed on.
    for (let seed = 1; seed <= 26; seed++) {
      const numSeats = sizes[(seed - 1) % 4];
      const kind = Math.floor((seed - 1) / 4) % 2 ? 'random' : 'rule-based';
      const where = `seed ${seed} (${numSeats} seats, ${kind})`;
      const seatIds = Array.from({ length: numSeats }, (_, i) => `seat-${i}`);
      const initial = createGame(guozhanMode, registry, seatIds, seed * 31 + 7, RULES);
      let prev: GameState = initial;
      const broken = new Set<string>();
      let bigChanged = false;
      const record = (next: GameState) => {
        checkRestingState(next, registry).forEach((v) => broken.add(v));
        checkCardPlacement(next, registry).forEach((v) => broken.add(v));
        const pileOf = (seatId: string) => prev.seats.find((s) => s.id === seatId)?.underTreasure?.zoneId;
        for (const e of next.log.slice(prev.log.length)) {
          if (e.kind === 'CardMovedEvent') {
            const owner = next.seats.find((s) => s.underTreasure?.zoneId === e.toZoneId);
            if (owner && e.fromZoneId === owner.hand.zoneId) treasures['put under']++;
          } else if (e.kind === 'CardPlayedEvent') {
            const under = cardsIn(prev, pileOf(e.seatId));
            if (e.card.physical.some((c) => under.some((u) => u.instanceId === c.instanceId))) treasures['played from under']++;
            const wears = cardsIn(prev, prev.seats.find((s) => s.id === e.seatId)?.equipped.zoneId).map((c) => c.definitionId);
            if (e.card.as === 'sha' && e.targets.length > 1 && wears.includes('strategic-sky-scorcher')) table['Sha at several with Sky Scorcher']++;
            // Only the Seal uses an Ascertain with no card behind it.
            if (e.card.as === 'ascertain' && e.card.physical.length === 0) treasures['Seal Ascertain']++;
          } else if (e.kind === 'AbilityUsedEvent' && e.abilityId === 'wooden-ox' && e.outcome === 'passed') {
            treasures['Ox moved']++;
          } else if (e.kind === 'AbilityUsedEvent' && e.abilityId === 'strategic-green-dragon-blade') {
            table['Sha with Green Dragon Blade']++;
          } else if (e.kind === 'AbilityUsedEvent' && e.outcome === 'sha-stopped') {
            table['Sha ended by a dodge']++;
          } else if (e.kind === 'AllianceCardsGivenEvent') {
            const drew = next.log.slice(prev.log.length).some((x) => x.kind === 'CardsDrawnEvent' && x.seatId === e.seatId && x.cardInstanceIds.length === e.count);
            gifts[drew ? 'gifts that drew' : 'gifts that drew nothing']++;
          } else if (e.kind === 'SeatAwayEvent') {
            table['players lured']++;
          } else if (e.kind === 'ExtraTurnGrantedEvent' && e.cardId === 'threaten-emperor') {
            table['extra turns']++;
          }
        }
        bigChanged ||= sealChangesBigKingdoms(next, registry);
        if (failures.length < 30) for (const leak of findStepLeaks(prev, next, registry)) failures.push(`${where}: ${leak}`);
        prev = next;
      };
      try {
        const { finalState } = runGame(initial, { registry, mode: guozhanMode }, seed, 20000, kind, record);
        for (const problem of broken) failures.push(`${where}: ${problem}`);
        if (!finalState.result) failures.push(`${where}: no result in 20000 actions`);
        for (const violation of checkInvariants(finalState, registry)) failures.push(`${where}: ${violation}`);
        const inGame: string[] = [];
        for (const e of finalState.log) if (e.kind === 'CardPlayedEvent' && e.card.as in played) inGame.push(e.card.as);
        for (const id of inGame) played[id]++;
        if (bigChanged) treasures['games with a big Kingdom changed']++;
        rows.push(`${where}: ${inGame.length} pack cards played`);
      } catch (e) {
        failures.push(`${where}: engine error ${(e as Error).message}`);
      }
    }
    if (process.env['SIM_VERBOSE']) process.stdout.write(`\npack card plays: ${JSON.stringify(played)}\nTreasures: ${JSON.stringify(treasures)}\ntable: ${JSON.stringify(table)}\ngifts: ${JSON.stringify(gifts)}\n${rows.join('\n')}\n`);
    expect(failures).toEqual([]);
    // The run only means something if the new cards were actually used.
    expect(PACK_CARDS.filter((id) => played[id] === 0)).toEqual([]);
    expect(Object.entries({ ...treasures, ...table, ...gifts }).filter(([, count]) => count === 0)).toEqual([]);
  }, 300_000);
});
