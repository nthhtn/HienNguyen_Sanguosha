import type { GameRules } from 'engine';

// A side of a mode's lobby: the id the room stores per member and how many members the side seats.
export interface ModeSide {
  id: string;
  count: number;
}

// A mode's lobby sides, in the mode's order, and how they turn into the rules a game starts with.
export interface ModeSides {
  list: readonly ModeSide[];
  rules(seatsBySide: Readonly<Record<string, readonly string[]>>): Partial<GameRules>;
}

// The side a new member joins: the first, in the mode's order, with fewer members than its count. When every side
// is full or over, the last side.
export function arrivalSide(list: readonly ModeSide[], current: readonly (string | null)[]): string {
  for (const side of list) {
    if (current.filter((id) => id === side.id).length < side.count) return side.id;
  }
  return list[list.length - 1].id;
}

// The arrival rule applied to `memberCount` members one after another.
export function dealSides(list: readonly ModeSide[], memberCount: number): string[] {
  const dealt: string[] = [];
  for (let i = 0; i < memberCount; i++) dealt.push(arrivalSide(list, dealt));
  return dealt;
}

// Whether every side has exactly its count and nobody is unsided.
export function sidesBalanced(list: readonly ModeSide[], sides: readonly (string | null)[]): boolean {
  if (sides.some((id) => id === null || !list.some((side) => side.id === id))) return false;
  return list.every((side) => sides.filter((id) => id === side.id).length === side.count);
}
