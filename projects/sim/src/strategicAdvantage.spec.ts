import { createGame } from 'engine';
import type { GameState } from 'engine';
import { buildContentRegistry, guozhanMaxSeats, guozhanMode } from 'content';
import { runGame } from './runGame';
import { findStepLeaks } from './leaks';
import { checkInvariants, checkRestingState } from './invariants';

// The pack's cards that work so far and are not in the Kingdom Wars deck without it.
const PACK_CARDS = ['drowning', 'fight-together', 'alliance-feast', 'iron-armor', 'breastplate', 'jing-fan'];
const RULES = { deck: 'kingdomWars', addOnPackIds: ['strategicAdvantage'] };

describe('simulation: Guozhan games with the Strategic Advantage pack', () => {
  it('plays seeded games to a result with no engine error, no leak and no broken invariant', () => {
    const registry = buildContentRegistry();
    const sizes = [2, 4, 6, guozhanMaxSeats(registry, 'kingdomWars')];
    const failures: string[] = [];
    // How often each pack card was played, over all the games.
    const played: Record<string, number> = Object.fromEntries(PACK_CARDS.map((id) => [id, 0]));
    const rows: string[] = [];
    // 20 seeds; every size is met by both bots.
    for (let seed = 1; seed <= 20; seed++) {
      const numSeats = sizes[(seed - 1) % 4];
      const kind = Math.floor((seed - 1) / 4) % 2 ? 'random' : 'rule-based';
      const where = `seed ${seed} (${numSeats} seats, ${kind})`;
      const seatIds = Array.from({ length: numSeats }, (_, i) => `seat-${i}`);
      const initial = createGame(guozhanMode, registry, seatIds, seed * 31 + 7, RULES);
      let prev: GameState = initial;
      const resting = new Set<string>();
      const record = (next: GameState) => {
        checkRestingState(next, registry).forEach((v) => resting.add(v));
        if (failures.length < 30) for (const leak of findStepLeaks(prev, next, registry)) failures.push(`${where}: ${leak}`);
        prev = next;
      };
      try {
        const { finalState } = runGame(initial, { registry, mode: guozhanMode }, seed, 20000, kind, record);
        for (const problem of resting) failures.push(`${where}: ${problem}`);
        if (!finalState.result) failures.push(`${where}: no result in 20000 actions`);
        for (const violation of checkInvariants(finalState, registry)) failures.push(`${where}: ${violation}`);
        const inGame: string[] = [];
        for (const e of finalState.log) if (e.kind === 'CardPlayedEvent' && e.card.as in played) inGame.push(e.card.as);
        for (const id of inGame) played[id]++;
        rows.push(`${where}: ${inGame.length} pack cards played`);
      } catch (e) {
        failures.push(`${where}: engine error ${(e as Error).message}`);
      }
    }
    if (process.env['SIM_VERBOSE']) process.stdout.write(`\npack card plays: ${JSON.stringify(played)}\n${rows.join('\n')}\n`);
    expect(failures).toEqual([]);
    // The run only means something if the new cards were actually used.
    expect(PACK_CARDS.filter((id) => played[id] === 0)).toEqual([]);
  }, 300_000);
});
