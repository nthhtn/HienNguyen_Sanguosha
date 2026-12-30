import { GameResult, Kingdom } from 'engine';
import { FinalSeatView } from 'protocol';
import { GAME_OVER_CASES } from '../dev/game-over-fixtures';
import { cardsPerRow, victoryColumns } from './victory-columns';

const view = (n: number, kingdom: Kingdom, allegiance: FinalSeatView['allegiance'], eliminated = false): FinalSeatView => ({
  seatId: `seat-${n}`, kingdom, allegiance, mainGeneralId: `main-${n}`, deputyGeneralId: `deputy-${n}`, eliminated, role: null,
});
const result = (over: Partial<GameResult> = {}): GameResult => ({ endedAt: 1, winningSeatIds: [], losingSeatIds: [], ...over });
const groups = (v: ReturnType<typeof victoryColumns>) => v.columns.map((c) => c.group);

describe('victoryColumns', () => {
  it('Wei win with fallen teammates: columns are Wei, Shu, Wu, LosingAmbitionist; the fallen Wei seat is in the Wei column with survived false; only Wei is winning; headlineKind kingdom', () => {
    const seats = [view(0, 'Wei', 'kingdom'), view(1, 'Wei', 'kingdom', true), view(2, 'Shu', 'kingdom', true), view(3, 'Wu', 'kingdom', true), view(4, 'Qun', 'ambitionist', true)];
    const v = victoryColumns(seats, result({ winningKingdom: 'Wei', winningSeatIds: ['seat-0'], losingSeatIds: ['seat-2', 'seat-3', 'seat-4'] }), null);
    expect(groups(v)).toEqual(['Wei', 'Shu', 'Wu', 'LosingAmbitionist']);
    expect(v.columns[0].members.map((m) => [m.seatId, m.survived])).toEqual([['seat-0', true], ['seat-1', false]]);
    expect(v.columns.filter((c) => c.winning).map((c) => c.group)).toEqual(['Wei']);
    expect(v.winningGroup).toBe('Wei');
    expect(v.headlineKind).toBe('kingdom');
    expect(v.winningKingdom).toBe('Wei');
  });

  it('Ambitionist win with eight seats gives six columns in the fixed order; WinningAmbitionist holds only the winner; headlineKind ambitionist', () => {
    const seats = [
      view(0, 'Qun', 'ambitionist'), view(1, 'Wei', 'kingdom', true), view(2, 'Shu', 'kingdom', true), view(3, 'Wu', 'kingdom', true),
      view(4, 'Qun', 'kingdom', true), view(5, 'Wei', 'ambitionist', true), view(6, 'Shu', 'kingdom', true), view(7, 'Wu', 'kingdom', true),
    ];
    const v = victoryColumns(seats, result({ winningSeatIds: ['seat-0'] }), null);
    expect(groups(v)).toEqual(['Wei', 'Shu', 'Wu', 'Qun', 'WinningAmbitionist', 'LosingAmbitionist']);
    expect(v.columns[4].members.map((m) => m.seatId)).toEqual(['seat-0']);
    expect(v.columns[5].members.map((m) => m.seatId)).toEqual(['seat-5']);
    expect(v.columns[4].force).toBe('Ambitionist');
    expect(v.winningGroup).toBe('WinningAmbitionist');
    expect(v.headlineKind).toBe('ambitionist');
    expect(v.winnerSeatId).toBe('seat-0');
    expect(v.winningKingdom).toBeNull();
  });

  it('members who outlived their Lord are Ambitionists: only the one dead before him is with the Kingdom', () => {
    const { seats, result: ended } = GAME_OVER_CASES['lord-fell'];
    const v = victoryColumns(seats, ended, 'seat-0');
    expect(v.headlineKind).toBe('ambitionist');
    expect(v.columns.map((c) => [c.group, c.winning, c.members.map((m) => m.seatId)])).toEqual([
      ['Wei', false, ['seat-4']],
      ['Shu', false, ['seat-1', 'seat-3']],
      ['WinningAmbitionist', true, ['seat-0']],
      ['LosingAmbitionist', false, ['seat-2']],
    ]);
  });

  it('Qun win lists only the Kingdoms that took part', () => {
    const seats = [view(0, 'Qun', 'kingdom'), view(1, 'Wei', 'kingdom', true), view(2, 'Qun', 'kingdom')];
    const v = victoryColumns(seats, result({ winningKingdom: 'Qun', winningSeatIds: ['seat-0', 'seat-2'] }), null);
    expect(groups(v)).toEqual(['Wei', 'Qun']);
    expect(v.winningGroup).toBe('Qun');
  });

  it('a draw lights no column and has headlineKind draw', () => {
    const seats = [view(0, 'Wei', 'kingdom', true), view(1, 'Shu', 'kingdom', true)];
    const v = victoryColumns(seats, result(), null);
    expect(v.columns.some((c) => c.winning)).toBe(false);
    expect(v.winningGroup).toBeNull();
    expect(v.headlineKind).toBe('draw');
    expect(v.winnerSeatId).toBeNull();
  });

  it("a lone Kingdom survivor with a decided allegiance lights its own Kingdom's column, headlineKind kingdom", () => {
    const seats = [view(0, 'Wu', 'kingdom'), view(1, 'Shu', 'kingdom', true)];
    const v = victoryColumns(seats, result({ winningSeatIds: ['seat-0'] }), null);
    expect(v.winningGroup).toBe('Wu');
    expect(v.columns.find((c) => c.winning)?.group).toBe('Wu');
    expect(v.headlineKind).toBe('kingdom');
    expect(v.winningKingdom).toBe('Wu');
    expect(v.winnerSeatId).toBe('seat-0');
  });

  it("a lone survivor with a null allegiance lights its printed Kingdom's column, headlineKind lone-survivor", () => {
    const seats = [view(0, 'Wu', null), view(1, 'Shu', 'kingdom', true)];
    const v = victoryColumns(seats, result({ winningSeatIds: ['seat-0'] }), null);
    expect(v.winningGroup).toBe('Wu');
    expect(v.headlineKind).toBe('lone-survivor');
    expect(v.winningKingdom).toBeNull();
    expect(v.winnerSeatId).toBe('seat-0');
  });

  it('two losing Ambitionists share LosingAmbitionist; with a Kingdom win there is never a WinningAmbitionist column', () => {
    const seats = [view(0, 'Wei', 'kingdom'), view(1, 'Shu', 'ambitionist', true), view(2, 'Wu', 'ambitionist', true)];
    const v = victoryColumns(seats, result({ winningKingdom: 'Wei', winningSeatIds: ['seat-0'] }), null);
    expect(groups(v)).toEqual(['Wei', 'LosingAmbitionist']);
    expect(v.columns[1].members.map((m) => m.seatId)).toEqual(['seat-1', 'seat-2']);
    expect(groups(v)).not.toContain('WinningAmbitionist');
  });

  it('members are in seat order and only youSeatId is marked you; null marks none', () => {
    const seats = [view(0, 'Wei', 'kingdom'), view(1, 'Wei', 'kingdom'), view(2, 'Wei', 'kingdom')];
    const members = (you: string | null) => victoryColumns(seats, result({ winningKingdom: 'Wei' }), you).columns[0].members;
    expect(members('seat-1').map((m) => [m.seatId, m.you])).toEqual([['seat-0', false], ['seat-1', true], ['seat-2', false]]);
    expect(members(null).some((m) => m.you)).toBe(false);
  });

  it('a seat whose Kingdom is hidden and allegiance null is left out without throwing', () => {
    const seats = [view(0, 'Wei', 'kingdom'), view(1, 'hidden', null)];
    const v = victoryColumns(seats, result({ winningKingdom: 'Wei' }), null);
    expect(groups(v)).toEqual(['Wei']);
    expect(v.columns[0].members.map((m) => m.seatId)).toEqual(['seat-0']);
  });

  it('a winning seat id with no summary lights nothing and gives lone-survivor', () => {
    const seats = [view(0, 'Wei', 'kingdom', true)];
    const v = victoryColumns(seats, result({ winningSeatIds: ['seat-9'] }), null);
    expect(v.columns.some((c) => c.winning)).toBe(false);
    expect(v.winningGroup).toBeNull();
    expect(v.headlineKind).toBe('lone-survivor');
  });
});

describe('victoryColumns for Landlord', () => {
  const role = (n: number, r: string, eliminated = false): FinalSeatView => ({
    seatId: `seat-${n}`, kingdom: 'Wei', allegiance: null, mainGeneralId: `main-${n}`, deputyGeneralId: null, eliminated, role: r,
  });

  it('gives the columns LandlordSide and Peasants, the winning one marked, a fallen winner kept in its column', () => {
    const seats = [role(0, 'peasant', true), role(1, 'landlord'), role(2, 'peasant', true)];
    const landlord = victoryColumns(seats, result({ winningSide: 'landlord', winningSeatIds: ['seat-1'], losingSeatIds: ['seat-0', 'seat-2'] }), 'seat-0');
    expect(groups(landlord)).toEqual(['LandlordSide', 'Peasants']);
    expect(landlord.winningGroup).toBe('LandlordSide');
    expect(landlord.headlineKind).toBe('side');
    expect(landlord.winningSide).toBe('landlord');
    expect(landlord.columns[1].members.map((m) => [m.seatId, m.role, m.you])).toEqual([['seat-0', 'peasant', true], ['seat-2', 'peasant', false]]);

    const peasants = victoryColumns([role(0, 'peasant'), role(1, 'landlord', true), role(2, 'peasant', true)], result({ winningSide: 'peasant', winningSeatIds: ['seat-0', 'seat-2'], losingSeatIds: ['seat-1'] }), null);
    expect(groups(peasants)).toEqual(['LandlordSide', 'Peasants']);
    expect(peasants.columns.filter((c) => c.winning).map((c) => c.group)).toEqual(['Peasants']);
  });
});

describe('victoryColumns for Identity', () => {
  const role = (n: number, r: string, eliminated = false): FinalSeatView => ({
    seatId: `seat-${n}`, kingdom: 'Wei', allegiance: null, mainGeneralId: `main-${n}`, deputyGeneralId: null, eliminated, role: r,
  });

  it('victoryColumns for an Identity result: sides in order Lord side, Rebels, Traitor, empty columns omitted, the winning side marked, dead winners included', () => {
    // A Lord-side win at five seats: the Loyalist fell but still wins; seats listed out of side order.
    const seats = [role(0, 'rebel', true), role(1, 'loyalist', true), role(2, 'traitor', true), role(3, 'lord'), role(4, 'rebel', true)];
    const v = victoryColumns(seats, result({ winningSide: 'lord', winningSeatIds: ['seat-1', 'seat-3'], losingSeatIds: ['seat-0', 'seat-2', 'seat-4'] }), 'seat-1');
    expect(groups(v)).toEqual(['LordSide', 'Rebels', 'Traitor']);
    expect(v.columns[0].members.map((m) => [m.seatId, m.role, m.survived, m.you])).toEqual([['seat-1', 'loyalist', false, true], ['seat-3', 'lord', true, false]]);
    expect(v.columns[1].members.map((m) => m.seatId)).toEqual(['seat-0', 'seat-4']);
    expect(v.columns.filter((c) => c.winning).map((c) => c.group)).toEqual(['LordSide']);
    expect(v.winningGroup).toBe('LordSide');
    expect(v.headlineKind).toBe('side');
    expect(v.winningKingdom).toBeNull();

    // A Traitor win at four seats with no Loyalist: every side still has a member; a Rebels win with no Traitor seat leaves it out.
    const traitor = victoryColumns([role(0, 'lord', true), role(1, 'rebel', true), role(2, 'traitor')], result({ winningSide: 'traitor', winningSeatIds: ['seat-2'] }), null);
    expect(groups(traitor)).toEqual(['LordSide', 'Rebels', 'Traitor']);
    expect(traitor.winningGroup).toBe('Traitor');
    const rebels = victoryColumns([role(0, 'lord', true), role(1, 'rebel', true), role(2, 'rebel')], result({ winningSide: 'rebel', winningSeatIds: ['seat-1', 'seat-2'] }), null);
    expect(groups(rebels)).toEqual(['LordSide', 'Rebels']);
    expect(rebels.winningGroup).toBe('Rebels');
    expect(rebels.columns[1].members.map((m) => [m.seatId, m.survived])).toEqual([['seat-1', false], ['seat-2', true]]);
  });

  it('a seat whose role is unknown in both the view and the result is shown in a last column, not dropped', () => {
    const seats = [role(0, 'lord'), role(1, 'rebel', true), view(2, 'Wu', null, true)];
    const v = victoryColumns(seats, result({ winningSide: 'lord', winningSeatIds: ['seat-0'] }), null);
    expect(groups(v)).toEqual(['LordSide', 'Rebels', 'UnknownRole']);
    expect(v.columns[2]).toMatchObject({ group: 'UnknownRole', winning: false });
    expect(v.columns[2].members.map((m) => [m.seatId, m.role])).toEqual([['seat-2', null]]);
    expect(v.winningGroup).toBe('LordSide');
  });

  it("falls back to the result's seatRoles when a seat view carries no role", () => {
    const seats = [view(0, 'Wei', null), view(1, 'Shu', null, true)];
    const v = victoryColumns(seats, result({ winningSide: 'lord', winningSeatIds: ['seat-0'], seatRoles: { 'seat-0': 'lord', 'seat-1': 'rebel' } }), null);
    expect(groups(v)).toEqual(['LordSide', 'Rebels']);
    expect(v.columns.map((c) => c.members[0].role)).toEqual(['lord', 'rebel']);
  });
});

describe('cardsPerRow', () => {
  it('keeps one or two columns on one row and puts the extra card of an odd count on the top row', () => {
    // 1, 2 stay on one row; 3 is 2 + 1, 4 is 2 + 2, 5 is 3 + 2, 6 is 3 + 3.
    expect([1, 2, 3, 4, 5, 6].map(cardsPerRow)).toEqual([1, 2, 2, 2, 3, 3]);
  });
});

describe('victoryColumns for Hulao Gate', () => {
  const role = (n: number, r: string, eliminated = false): FinalSeatView => ({
    seatId: `seat-${n}`, kingdom: 'Wei', allegiance: null, mainGeneralId: `main-${n}`, deputyGeneralId: null, eliminated, role: r,
  });
  const table = (lubuFallen: boolean) => [role(0, 'lubu', lubuFallen), role(1, 'vanguard'), role(2, 'center'), role(3, 'marshal')];

  it('a Lü Bu win with the three Allies in Retreat: none of them survived, each is retreating', () => {
    const seats = [role(0, 'lubu'), { ...role(1, 'vanguard'), retreating: true }, { ...role(2, 'center'), retreating: true }, { ...role(3, 'marshal'), retreating: true }];
    const v = victoryColumns(seats, result({ winningSide: 'lubu', winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1', 'seat-2', 'seat-3'] }), null);
    expect(v.columns[0].members.map((m) => [m.survived, m.retreating])).toEqual([[true, false]]);
    expect(v.columns[1].members.map((m) => [m.survived, m.retreating])).toEqual([[false, true], [false, true], [false, true]]);
  });

  it('groups Lü Bu and the three Allies, the winning side marked', () => {
    const allies = victoryColumns(table(true), result({ winningSide: 'ally', winningSeatIds: ['seat-1', 'seat-2', 'seat-3'], losingSeatIds: ['seat-0'] }), 'seat-1');
    expect(groups(allies)).toEqual(['LubuSide', 'Allies']);
    expect(allies.winningGroup).toBe('Allies');
    expect(allies.headlineKind).toBe('side');
    expect(allies.winningSide).toBe('ally');
    expect(allies.columns[1].members.map((m) => [m.seatId, m.role, m.you])).toEqual([['seat-1', 'vanguard', true], ['seat-2', 'center', false], ['seat-3', 'marshal', false]]);

    const lubu = victoryColumns(table(false), result({ winningSide: 'lubu', winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1', 'seat-2', 'seat-3'] }), null);
    expect(lubu.columns.filter((c) => c.winning).map((c) => c.group)).toEqual(['LubuSide']);
    expect(lubu.winningSide).toBe('lubu');
  });
});
