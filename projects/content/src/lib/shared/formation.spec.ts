import { registry, table } from '../generals/skills.testing';
import type { TableOptions } from '../generals/skills.testing';
import { besiegedSeatIds, formationMates } from './formation';
import { addFormationGenerals } from './formation.testing';

beforeAll(addFormationGenerals);

const hidden: [string, string, boolean] = ['filler-xu-huang', 'filler-dong-zhuo', false];

describe('formationMates', () => {
  const row = table({}, { kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Wei' } });

  it('is the others of the row; none for a row of one', () => {
    expect(formationMates(row, 'seat-a')).toEqual(['seat-d', 'seat-b']);
    expect(formationMates(row, 'seat-c')).toEqual([]);
  });

  it('is none while the seat is away', () => {
    expect(formationMates({ ...row, turn: { ...row.turn, away: ['seat-a'] } }, 'seat-a')).toEqual([]);
  });
});

describe('besiegedSeatIds', () => {
  // seat-a and seat-c show Wei, seat-b shows Shu, every other seat is hidden.
  const siege = (main: string, revealed = true, o: TableOptions = {}) => {
    const s = table({}, {
      seats: 6, kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Shu', 'seat-c': 'Wei' },
      generals: { 'seat-a': [main, 'filler-dong-zhuo'], 'seat-d': hidden, 'seat-e': hidden, 'seat-f': hidden }, ...o,
    });
    s.seats[0].generals!.main!.revealed = revealed; // its Deputy General shows the Kingdom either way
    return s;
  };

  it('is the besieged seats while a face-up General has a siege skill', () => {
    expect(besiegedSeatIds(siege('t-birds'), registry)).toEqual(new Set(['seat-b']));
    expect(besiegedSeatIds(siege('kingdomWars:zhang-ren'), registry)).toEqual(new Set(['seat-b']));
  });

  it('is none while that General is face down, or with only a skill of a row at the table', () => {
    expect(besiegedSeatIds(siege('t-birds', false), registry)).toEqual(new Set());
    expect(besiegedSeatIds(siege('t-wing'), registry)).toEqual(new Set());
  });
});
