import type { Seat } from 'engine';
import { finalSeatViews } from './public-api';

function seat(over: Partial<Seat> & { main?: string; deputy?: string }): Seat {
  const { main, deputy, ...rest } = over;
  return {
    id: 'seat-0',
    kingdom: 'Wei',
    generals: main === undefined ? null : { main: { generalDefinitionId: main, revealed: true }, deputy: { generalDefinitionId: deputy ?? 'x', revealed: true } },
    eliminated: false,
    ...rest,
  } as unknown as Seat;
}

describe('finalSeatViews', () => {
  it('maps allegiance, Kingdom, Generals and eliminated in seat order', () => {
    const views = finalSeatViews({
      seats: [
        seat({ id: 'seat-0', kingdom: 'Wei', allegiance: 'kingdom', main: 'cao-cao', deputy: 'xu-chu' }),
        seat({ id: 'seat-1', kingdom: 'Wu', allegiance: 'ambitionist', main: 'sun-quan', deputy: 'lu-meng', eliminated: true }),
      ],
    });
    expect(views).toEqual([
      { seatId: 'seat-0', kingdom: 'Wei', allegiance: 'kingdom', mainGeneralId: 'cao-cao', deputyGeneralId: 'xu-chu', eliminated: false, role: null },
      { seatId: 'seat-1', kingdom: 'Wu', allegiance: 'ambitionist', mainGeneralId: 'sun-quan', deputyGeneralId: 'lu-meng', eliminated: true, role: null },
    ]);
  });

  it('carries the marks of a seat that has some, and leaves the field out for every other seat', () => {
    const views = finalSeatViews({ seats: [seat({ id: 'seat-0', main: 'a', marks: { 'hulao-gate:enraged': 1 } }), seat({ id: 'seat-1', main: 'b' }), seat({ id: 'seat-2', main: 'c', marks: {} })] });
    expect(views[0].marks).toEqual({ 'hulao-gate:enraged': 1 });
    expect('marks' in views[1]).toBe(false);
    expect('marks' in views[2]).toBe(false);
  });

  it('marks a seat in Retreat, and leaves the field out for every other seat', () => {
    const views = finalSeatViews({ seats: [seat({ id: 'seat-0', main: 'a', retreat: { turnsLeft: 1 } }), seat({ id: 'seat-1', main: 'b' })] });
    expect(views[0].retreating).toBe(true);
    expect(views[0].eliminated).toBe(false);
    expect('retreating' in views[1]).toBe(false);
  });

  it('names the General a Soldier replaced', () => {
    const generals = { main: { generalDefinitionId: 'cao-cao', revealed: true }, deputy: { generalDefinitionId: 'kingdomWars:soldier-wei-male', revealed: true, removed: 'kingdomWars:zhen-ji' } };
    const [view] = finalSeatViews({ seats: [{ ...seat({}), generals }] });
    expect([view.mainGeneralId, view.deputyGeneralId]).toEqual(['cao-cao', 'kingdomWars:zhen-ji']);
  });

  it('reads an undecided allegiance as null', () => {
    expect(finalSeatViews({ seats: [seat({ main: 'cao-cao' })] })[0].allegiance).toBeNull();
  });

  it('reads a hidden or missing General as null', () => {
    const [hidden, missing] = finalSeatViews({ seats: [seat({ id: 'a', main: 'hidden', deputy: 'hidden' }), seat({ id: 'b' })] });
    expect([hidden.mainGeneralId, hidden.deputyGeneralId]).toEqual([null, null]);
    expect([missing.mainGeneralId, missing.deputyGeneralId]).toEqual([null, null]);
  });

  it("finalSeatViews carries each seat's role and null for a Guozhan seat", () => {
    const identity = finalSeatViews({
      seats: [
        { ...seat({ id: 'seat-0', main: 'cao-cao' }), generals: { main: { generalDefinitionId: 'cao-cao', revealed: true } }, role: 'lord' } as Seat,
        { ...seat({ id: 'seat-1', main: 'liu-bei' }), generals: { main: { generalDefinitionId: 'liu-bei', revealed: true } }, role: 'traitor' } as Seat,
      ],
    });
    expect(identity.map((v) => [v.seatId, v.role, v.deputyGeneralId])).toEqual([['seat-0', 'lord', null], ['seat-1', 'traitor', null]]);
    expect(finalSeatViews({ seats: [seat({ main: 'cao-cao', deputy: 'xu-chu' })] })[0].role).toBeNull();
  });
});
