import { createGame } from 'engine';
import { buildContentRegistry, identityMode } from 'content';
import { botViewOf } from 'bots';
import { formatIdentityBalance, playIdentityGame, runIdentityBalance } from './identity';
import { findRoleLeaks } from './leaks';
import { runGame } from './runGame';

const onSide = (side: string, role: string): boolean => (side === 'lord' ? role === 'lord' || role === 'loyalist' : role === side);

describe('Identity in the simulator', () => {
  it('playIdentityGame finishes for 4 to 8 seats with the rule-based bot', () => {
    for (let seats = 4; seats <= 8; seats++) {
      for (const seed of [1, 2, 3]) {
        const { finalState } = playIdentityGame(seats, seed);
        const result = finalState.result;
        expect(result).toBeTruthy();
        expect(result!.winningSide).toBeDefined();
        expect(result!.winningSeatIds.length).toBeGreaterThan(0);
        for (const id of result!.winningSeatIds) expect(onSide(result!.winningSide!, result!.seatRoles![id])).toBe(true);
      }
    }
  });

  it("every step's bot view has no role leak", () => {
    const registry = buildContentRegistry();
    for (let g = 0; g < 5; g++) {
      const seats = 5 + (g % 4);
      const seatIds = Array.from({ length: seats }, (_, i) => `seat-${i}`);
      const leaks: string[] = [];
      let decisions = 0;
      runGame(createGame(identityMode, registry, seatIds, 100 + g), { registry, mode: identityMode }, 100 + g, 20000, 'rule-based', undefined, undefined, ({ seatId, state }) => {
        decisions += 1;
        leaks.push(...findRoleLeaks(state, botViewOf(state, seatId), seatId));
      });
      expect(decisions).toBeGreaterThan(0);
      expect(leaks).toEqual([]);
    }
  });

  it('runIdentityBalance counts wins and unfinished games', () => {
    const report = runIdentityBalance({ games: 2, seats: 5, policy: 'rule-based', firstSeed: 1 });
    expect(report.rows).toHaveLength(1);
    const row = report.rows[0];
    expect(row.seats).toBe(5);
    expect(row.games).toBe(2);
    expect(row.unfinished + row.wins.lord + row.wins.rebel + row.wins.traitor).toBe(2);
    expect(row.averageActions).toBeGreaterThan(0);
    const text = formatIdentityBalance(report);
    expect(text).toContain('Seats');
    expect(text).toContain('Unfinished');
  });
});
