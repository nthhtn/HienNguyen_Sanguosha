import { GameResult, Kingdom } from 'engine';
import { FinalSeatView } from 'protocol';
import { Force } from '../labels';

// `UnknownRole` holds a seat whose role is in neither its view nor the result (it should not happen: it is a last column
// so the seat is shown rather than dropped).
export type SideGroup = 'LordSide' | 'Rebels' | 'Traitor' | 'LandlordSide' | 'Peasants' | 'LubuSide' | 'Allies' | 'UnknownRole';
export type VictoryGroup = 'Wei' | 'Shu' | 'Wu' | 'Qun' | 'WinningAmbitionist' | 'LosingAmbitionist' | SideGroup;

export interface VictoryMember {
  seatId: string;
  mainGeneralId: string | null;
  deputyGeneralId: string | null;
  survived: boolean;
  // In Retreat at the end (Hulao Gate): neither a survivor nor fallen.
  retreating: boolean;
  you: boolean;
  // The seat's mode role (Identity), else null.
  role: string | null;
  // The seat's marks at the end, for Lü Bu's form (Hulao Gate).
  marks?: Readonly<Record<string, number>>;
}

export interface VictoryColumn {
  group: VictoryGroup;
  force: Force;
  winning: boolean;
  members: VictoryMember[];
}

export type HeadlineKind = 'kingdom' | 'ambitionist' | 'lone-survivor' | 'draw' | 'side';

export interface VictoryView {
  // In the fixed order; a group nobody belongs to is left out.
  columns: VictoryColumn[];
  winningGroup: VictoryGroup | null;
  headlineKind: HeadlineKind;
  // The sole survivor, else null.
  winnerSeatId: string | null;
  // For the headline, when headlineKind is 'kingdom'.
  winningKingdom: Kingdom | null;
  // For the headline, when headlineKind is 'side' (Identity): The winning side as the result names it.
  winningSide: string | null;
}

// The groups of a Kingdom-based result (Guozhan).
type KingdomResultGroup = Exclude<VictoryGroup, SideGroup>;

const ORDER: readonly KingdomResultGroup[] = ['Wei', 'Shu', 'Wu', 'Qun', 'WinningAmbitionist', 'LosingAmbitionist'];

type KingdomGroup = 'Wei' | 'Shu' | 'Wu' | 'Qun';

// A God General is in Identity only, whose result groups by side, so God has no Guozhan column.
const kingdomGroup = (kingdom: Kingdom): KingdomGroup | null => (kingdom === 'hidden' || kingdom === 'God' ? null : kingdom);

// The group a seat belongs to once Ambitionists are split: an Ambitionist by
// allegiance, else its Kingdom (a seat with no decided allegiance keeps its
// printed one). null when it has neither.
function groupOf(seat: FinalSeatView, winners: ReadonlySet<string>, ambitionistWins: boolean): KingdomResultGroup | null {
  if (seat.allegiance === 'ambitionist') return ambitionistWins && winners.has(seat.seatId) ? 'WinningAmbitionist' : 'LosingAmbitionist';
  return kingdomGroup(seat.kingdom);
}

const SIDE_ORDER: readonly SideGroup[] = ['LordSide', 'Rebels', 'Traitor', 'LandlordSide', 'Peasants', 'LubuSide', 'Allies', 'UnknownRole'];

// The side column of an Identity role: The Lord and Loyalists share one. A role the mode does not have, or none, is Unknown.
const SIDE_OF_ROLE: Readonly<Record<string, SideGroup>> = { lord: 'LordSide', loyalist: 'LordSide', rebel: 'Rebels', traitor: 'Traitor', landlord: 'LandlordSide', peasant: 'Peasants', lubu: 'LubuSide', vanguard: 'Allies', center: 'Allies', marshal: 'Allies' };
// The column of each winningSide the Identity result names.
const SIDE_OF_WINNER: Readonly<Record<string, SideGroup>> = { lord: 'LordSide', rebel: 'Rebels', traitor: 'Traitor', landlord: 'LandlordSide', peasant: 'Peasants', lubu: 'LubuSide', ally: 'Allies' };

const sideOf = (role: string | null): SideGroup => (role !== null && Object.hasOwn(SIDE_OF_ROLE, role) ? SIDE_OF_ROLE[role] : 'UnknownRole');

const member = (seat: FinalSeatView, role: string | null, youSeatId: string | null): VictoryMember => ({
  seatId: seat.seatId,
  mainGeneralId: seat.mainGeneralId,
  deputyGeneralId: seat.deputyGeneralId,
  survived: !seat.eliminated && !seat.retreating,
  retreating: !!seat.retreating,
  marks: seat.marks,
  you: seat.seatId === youSeatId,
  role,
});

// An Identity result (one with a winningSide): one column per side, Lord side, Rebels, Traitor, membership by
// each seat's role. The whole winning side wins, its fallen members included.
function sideColumns(seats: readonly FinalSeatView[], result: GameResult, winningSide: string, youSeatId: string | null): VictoryView {
  const winningGroup = Object.hasOwn(SIDE_OF_WINNER, winningSide) ? SIDE_OF_WINNER[winningSide] : null;
  const bySide = new Map<SideGroup, VictoryMember[]>();
  for (const seat of seats) {
    const role = seat.role ?? result.seatRoles?.[seat.seatId] ?? null;
    const side = sideOf(role);
    bySide.set(side, [...(bySide.get(side) ?? []), member(seat, role, youSeatId)]);
  }
  const winners = new Set(result.winningSeatIds);
  return {
    columns: SIDE_ORDER.filter((side) => bySide.has(side)).map((side) => ({ group: side, force: 'none', winning: side === winningGroup, members: bySide.get(side) ?? [] })),
    winningGroup,
    headlineKind: 'side',
    winnerSeatId: winners.size === 1 ? [...winners][0] : null,
    winningKingdom: null,
    winningSide,
  };
}

// Turns the final seats and the result into the Victory window's columns.
// Membership follows each seat's allegiance and Kingdom, not winningSeatIds;
// an Identity result groups by side instead (sideColumns).
export function victoryColumns(seats: readonly FinalSeatView[], result: GameResult, youSeatId: string | null): VictoryView {
  if (result.winningSide !== undefined) return sideColumns(seats, result, result.winningSide, youSeatId);
  const winners = new Set(result.winningSeatIds);
  const winningKingdom = result.winningKingdom && result.winningKingdom !== 'hidden' && result.winningKingdom !== 'God' ? result.winningKingdom : null;
  const sole = winningKingdom ? undefined : seats.find((s) => winners.has(s.seatId));

  let headlineKind: HeadlineKind;
  let winningGroup: VictoryGroup | null = null;
  let headlineKingdom: Kingdom | null = null;
  if (winningKingdom) {
    headlineKind = 'kingdom';
    winningGroup = winningKingdom;
    headlineKingdom = winningKingdom;
  } else if (winners.size === 0) {
    headlineKind = 'draw';
  } else if (sole?.allegiance === 'ambitionist') {
    headlineKind = 'ambitionist';
    winningGroup = 'WinningAmbitionist';
  } else {
    headlineKind = sole?.allegiance === 'kingdom' ? 'kingdom' : 'lone-survivor';
    winningGroup = sole ? kingdomGroup(sole.kingdom) : null;
    if (headlineKind === 'kingdom' && sole) headlineKingdom = sole.kingdom;
  }

  const byGroup = new Map<KingdomResultGroup, VictoryMember[]>();
  for (const seat of seats) {
    const group = groupOf(seat, winners, winningGroup === 'WinningAmbitionist');
    if (!group) continue;
    const members = byGroup.get(group) ?? [];
    members.push(member(seat, seat.role ?? null, youSeatId));
    byGroup.set(group, members);
  }

  const columns = ORDER.filter((group) => byGroup.has(group)).map((group): VictoryColumn => ({
    group,
    force: group === 'WinningAmbitionist' || group === 'LosingAmbitionist' ? 'Ambitionist' : group,
    winning: group === winningGroup,
    members: byGroup.get(group) ?? [],
  }));

  return {
    columns,
    winningGroup,
    headlineKind,
    winnerSeatId: winners.size === 1 ? [...winners][0] : null,
    winningKingdom: headlineKingdom,
    winningSide: null,
  };
}

// How many cards sit on the top row. One or two columns stay on one row; three or more split over
// two rows, the top row taking the extra card of an odd count (3 is 2 + 1, 5 is 3 + 2).
export function cardsPerRow(columnCount: number): number {
  return columnCount <= 2 ? Math.max(columnCount, 1) : Math.ceil(columnCount / 2);
}
