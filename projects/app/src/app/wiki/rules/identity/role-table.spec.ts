import { IDENTITY_MAX_SEATS, IDENTITY_MIN_SEATS, roleSet } from 'content';
import type { IdentityRole } from 'content';
import { readIdentityPage } from './testing';

const ROLES: IdentityRole[] = ['lord', 'loyalist', 'rebel', 'traitor'];

describe('the Identity role table', () => {
  beforeEach(() => localStorage.clear());

  it('has one row per seat count, 4 to 8, and each row counts the roles of the mode\'s own role set', async () => {
    const { el } = await readIdentityPage('setup');
    const rows = [...el.querySelectorAll('table.roles tbody tr')].map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => Number(cell.textContent!.trim())));
    const seatCounts = Array.from({ length: IDENTITY_MAX_SEATS - IDENTITY_MIN_SEATS + 1 }, (_, i) => IDENTITY_MIN_SEATS + i);
    expect(rows.map((row) => row[0])).toEqual(seatCounts);
    // The rule as the design states it, not read back from roleSet.
    expect(rows).toEqual([
      [4, 1, 0, 2, 1],
      [5, 1, 1, 2, 1],
      [6, 1, 1, 3, 1],
      [7, 1, 2, 3, 1],
      [8, 1, 2, 4, 1],
    ]);
    for (const row of rows) {
      const set = roleSet(row[0]);
      expect(row.slice(1)).toEqual(ROLES.map((role) => set.filter((r) => r === role).length));
    }
  });

  it('heads its columns with the four role names', async () => {
    const { el } = await readIdentityPage('setup');
    expect([...el.querySelectorAll('table.roles thead th')].map((th) => th.textContent!.trim())).toEqual(['Seats', 'Lord', 'Loyalist', 'Rebel', 'Traitor']);
  });
});
