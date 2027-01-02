import { findSkill, type ContentRegistry, type GameState, type Seat, type SkillDefinition } from 'engine';
import { strengthenedSkillText, strengthenedTextAdds, type SkillLine } from './display';
import { gainedSkillDisplayData } from './generalDisplay';
import { strengthenedSkillIds } from './shared/strengthened';

// What the game has done to one skill of a seat: strengthened (the Five Tigers Banner reaches it), used (its one use of the
// game is spent) or lost for the rest of the game. `slot` is absent when it holds for the skill on either General.
export type SkillState = 'strengthened' | 'used' | 'lost';
export interface SkillNote {
  skillId: string;
  state: SkillState;
  slot?: 'main' | 'deputy';
}

// The skills of the seat's Generals, printed and gained, whether or not the seat may use them now.
const skillsOf = (seat: Seat, registry: ContentRegistry): SkillDefinition[] => [
  ...[seat.generals?.main, seat.generals?.deputy].flatMap((g) => (g ? registry.generals.get(g.generalDefinitionId)?.skills ?? [] : [])),
  ...(seat.gainedSkills ?? []).flatMap((g) => findSkill(registry, g.skillId) ?? []),
];

// Every note on the seat's skills in `state`. Pass the viewer's own view: it says nothing about a General the viewer cannot see.
export function skillNotes(state: GameState, seatId: string, registry: ContentRegistry): SkillNote[] {
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat) return [];
  return [
    ...strengthenedSkillIds(state, seatId, registry).map((skillId): SkillNote => ({ skillId, state: 'strengthened' })),
    ...skillsOf(seat, registry).flatMap(({ id, usedMark }): SkillNote[] => (usedMark && seat.marks?.[usedMark] ? [{ skillId: id, state: 'used' }] : [])),
    ...(seat.lostSkills ?? []).filter((l) => l.skillId !== 'hidden').map(({ skillId, slot }): SkillNote => ({ skillId, slot, state: 'lost' })),
  ];
}

// The skills the seat gained, by whose they are: those of the General in `slot`, and those the player holds whatever becomes of
// the Generals (Bold Resolve). Every list of gained skills goes through these, so that none puts a player's skill under a General.
type Gained = Pick<Seat, 'gainedSkills'>;
export const gainedByGeneral = (seat: Gained | null | undefined, slot: 'main' | 'deputy'): string[] => (seat?.gainedSkills ?? []).filter((g) => g.slot === slot && !g.ofPlayer).map((g) => g.skillId);
export const playerSkillLines = (seat: Gained | null | undefined, locale = 'en'): SkillLine[] => (seat?.gainedSkills ?? []).filter((g) => g.ofPlayer).flatMap((g) => gainedSkillDisplayData(g.skillId, locale) ?? []);

// A skill line as it stands in the game: `text` is the text that holds now, `addedText` what a stronger version adds to it.
export interface NotedSkillLine extends SkillLine {
  states: SkillState[];
  addedText?: string;
}

// The notes that hold for the General in `slot`.
export const skillNotesOn = (notes: readonly SkillNote[], slot: 'main' | 'deputy'): SkillNote[] => notes.filter((n) => n.slot === undefined || n.slot === slot);

// `lines` (one General's skills, printed and gained) with the notes that hold for that General. A lost skill that is on no
// line any more, as a gained one, gets its line back at the end.
export function notedSkillLines(lines: readonly SkillLine[], notes: readonly SkillNote[], locale = 'en'): NotedSkillLine[] {
  const gone = notes.filter((n) => n.state === 'lost' && !lines.some((l) => l.id === n.skillId)).flatMap((n) => gainedSkillDisplayData(n.skillId, locale) ?? []);
  return [...lines, ...gone].map((line) => {
    const states = notes.filter((n) => n.skillId === line.id).map((n) => n.state);
    // A lost skill has no stronger version, though the seat's other General may still hold the skill.
    if (states.includes('lost')) return { ...line, states: states.filter((s) => s !== 'strengthened') };
    const stronger = line.id !== undefined && states.includes('strengthened') ? strengthenedSkillText(line.id, locale) : null;
    if (stronger === null) return { ...line, states };
    return strengthenedTextAdds(line.id!) ? { ...line, states, addedText: stronger } : { ...line, states, text: stronger };
  });
}
