import { createGame, isInPlay } from 'engine';
import type { ContentRegistry, GameState } from 'engine';
import { buildContentRegistry, guozhanMode, kingdomHasRoom, livingLordOf, lordFallen } from 'content';
import { runGame } from './runGame';
import { findStepLeaks } from './leaks';
import { checkCardPlacement, checkInvariants, checkLords, checkRestingState } from './invariants';

const KINGDOMS = ['Wei', 'Shu', 'Wu', 'Qun'] as const;

// The real content plus a stand-in Lord version, 1 HP higher, of one General of each Kingdom.
function registryWithLords(): ContentRegistry {
  const registry = buildContentRegistry();
  for (const kingdom of KINGDOMS) {
    const general = [...registry.generals.values()].find((g) => g.id.startsWith('kingdomWars:') && g.kingdom === kingdom)!;
    const id = general.id.replace('kingdomWars:', 'kingdomWars:zz-lord-');
    registry.generals.set(id, { ...general, id, maxHp: general.maxHp + 1, pack: 'formation', lordOf: general.id });
  }
  return registry;
}

describe('simulation: Guozhan games with Lords', () => {
  it('plays seeded games to a result with no engine error, no leak, no misplaced card and no broken invariant', () => {
    const registry = registryWithLords();
    const failures: string[] = [];
    // What the rules of a Lord did, over all the games. No Ambitionist rejoins here: a Kingdom is rarely full before the first
    // turn of every seat is over (content's lord.spec.ts covers it).
    const counts = { 'Lords revealed': 0, 'Kingdoms over the cap': 0, 'left without a Lord': 0, 'Lords who died': 0, 'wins with a Lord': 0 };
    for (let seed = 1; seed <= 40; seed++) {
      const numSeats = [4, 6, 8, 10][seed % 4];
      const kind = seed % 8 < 4 ? 'rule-based' : 'random';
      const where = `seed ${seed} (${numSeats} seats, ${kind})`;
      const seatIds = Array.from({ length: numSeats }, (_, i) => `seat-${i}`);
      const initial = createGame(guozhanMode, registry, seatIds, seed * 17 + 3, { deck: 'kingdomWars', addOnPackIds: ['formation'] });
      let prev: GameState = initial;
      const broken = new Set<string>();
      const record = (next: GameState) => {
        [...checkRestingState(next, registry), ...checkCardPlacement(next, registry), ...checkLords(next)].forEach((v) => broken.add(v));
        for (const event of next.log.slice(prev.log.length)) {
          if (event.kind === 'GeneralRevealedEvent' && event.lord) counts['Lords revealed']++;
          if (event.kind === 'AllegianceChangedEvent' && event.allegiance === 'ambitionist') counts['left without a Lord']++;
          if (event.kind === 'SeatEliminatedEvent' && next.seats.find((s) => s.id === event.seatId)?.generals?.main.lord) counts['Lords who died']++;
        }
        for (const kingdom of KINGDOMS) {
          if (livingLordOf(next, kingdom) && !kingdomHasRoom(next, kingdom)) broken.add(`${kingdom} has no room under its Lord`);
          if (lordFallen(next, kingdom) && kingdomHasRoom(next, kingdom)) broken.add(`${kingdom} has room without its Lord`);
        }
        // The leak check is the slow part: the first 16 games have every size with both bots.
        if (seed <= 16 && failures.length < 30) for (const leak of findStepLeaks(prev, next, registry)) failures.push(`${where}: ${leak}`);
        prev = next;
      };
      try {
        const { finalState } = runGame(initial, { registry, mode: guozhanMode }, seed, 20000, kind, record);
        for (const violation of checkInvariants(finalState, registry)) broken.add(violation);
        for (const problem of broken) failures.push(`${where}: ${problem}`);
        if (!finalState.result) failures.push(`${where}: no result in 20000 actions`);
        const held = (k: string) => finalState.seats.filter((s) => s.kingdom === k && s.allegiance === 'kingdom').length;
        if (KINGDOMS.some((k) => held(k) > Math.floor(numSeats / 2))) counts['Kingdoms over the cap']++;
        if (finalState.seats.some((s) => s.generals?.main.lord && isInPlay(s) && finalState.result?.winningSeatIds.includes(s.id))) counts['wins with a Lord']++;
      } catch (e) {
        failures.push(`${where}: engine error ${(e as Error).message}`);
      }
    }
    if (process.env['SIM_VERBOSE']) process.stdout.write(`\n${JSON.stringify(counts)}\n`);
    expect(failures).toEqual([]);
    // The run only means something if every rule was met.
    expect(Object.entries(counts).filter(([, count]) => count === 0)).toEqual([]);
  }, 300_000);
});
