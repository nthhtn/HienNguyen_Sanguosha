import { createGame } from 'engine';
import type { EngineContext, GameState } from 'engine';
import { identityMode } from 'content';
import { runGame } from './runGame';
import { checkInvariants, checkRestingState } from './invariants';
import { firedSkills } from './forcedPairing';

type Seat = GameState['seats'][number];

// Something a General must be seen doing: a skill id that `firedSkills` finds, or a named check for what it cannot see.
export type Wanted = string | { name: string; seen: (state: GameState, seat: Seat, fired: Set<string>) => boolean };

export interface WantedGeneral {
  name: string;
  id: string;
  // Ends the test title: "<name>, once chosen, <does>".
  does: string;
  wanted: Wanted[];
}

export interface SkillPass {
  failures: string[];
  gamesPlayed: number;
  // By General id, the names of the wanted things seen.
  seen: Map<string, Set<string>>;
}

const SEAT_IDS = Array.from({ length: 8 }, (_, i) => `seat-${i}`);

export const wantedName = (wanted: Wanted): string => (typeof wanted === 'string' ? wanted : wanted.name);

// Whether an ability left a log event of this kind, whoever it names.
export const logged = (state: GameState, kind: GameState['log'][number]['kind'], abilityId: string): boolean =>
  state.log.some((e) => e.kind === kind && 'abilityId' in e && e.abilityId === abilityId);

// Plays one run of seeded 8-seat Identity games with rule-based bots for all the Generals together, until each has been seen
// doing everything wanted of it. Every game is checked for its invariants, its resting states and its end.
//
// Rule-based bots never use the bot seed, so a game depends only on `seed` and the packs: two specs with the same packs and
// seeds play the same games. `firstSeed` gives each spec its own stretch of seeds, where its rare skills fire close together.
export function playSkillPass(
  ctx: EngineContext,
  packId: string,
  generals: readonly WantedGeneral[],
  { firstSeed = 1, maxGames = 2500 }: { firstSeed?: number; maxGames?: number } = {}
): SkillPass {
  const failures: string[] = [];
  const seen = new Map(generals.map((g) => [g.id, new Set<string>()]));
  const waiting = () => generals.some((g) => seen.get(g.id)!.size < g.wanted.length);
  let gamesPlayed = 0;
  while (gamesPlayed < maxGames && waiting()) {
    const seed = firstSeed + gamesPlayed++;
    const initial = createGame(identityMode, ctx.registry, SEAT_IDS, seed, { addOnPackIds: [packId], deck: 'identity', judgmentNotice: true, logPasses: true });
    const broken = new Set<string>();
    const { finalState } = runGame(initial, ctx, seed, 30000, 'rule-based', (s) => checkRestingState(s).forEach((v) => broken.add(v)));
    checkInvariants(finalState, ctx.registry).forEach((v) => broken.add(v));
    if (!finalState.result) broken.add('did not terminate');
    if (broken.size > 0) failures.push(`seed ${seed}: ${[...broken].join('; ')}`);
    for (const seat of finalState.seats) {
      const general = generals.find((g) => g.id === seat.generals?.main.generalDefinitionId);
      if (!general) continue;
      const fired = firedSkills(finalState, seat.id);
      for (const w of general.wanted) {
        if (typeof w === 'string' ? fired.has(w) : w.seen(finalState, seat, fired)) seen.get(general.id)!.add(wantedName(w));
      }
    }
  }
  return { failures, gamesPlayed, seen };
}

// The tests for one such run: the games are played once, then each General is asserted from what was seen.
export function describeSkillPass(ctx: EngineContext, packId: string, generals: readonly WantedGeneral[], options: { firstSeed?: number; maxGames?: number } = {}): void {
  describe('8 seats, rule-based bots, one run of games for every General', () => {
    let pass: SkillPass;
    beforeAll(() => {
      pass = playSkillPass(ctx, packId, generals, options);
    }, 2400000);

    it('every game finishes with no invariant broken', () => {
      expect(pass.gamesPlayed).toBeGreaterThan(0);
      expect(pass.failures).toEqual([]);
    });

    it.each(generals)('$name, once chosen, $does', ({ id, wanted }) => {
      expect([...pass.seen.get(id)!].sort()).toEqual(wanted.map(wantedName).sort());
    });
  });
}
