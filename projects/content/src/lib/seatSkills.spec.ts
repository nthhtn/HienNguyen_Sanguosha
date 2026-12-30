import type { GameState, Seat } from 'engine';
import { strengthenedSkillText } from './display';
import { generalDisplayData } from './generalDisplay';
import { registry, table } from './generals/skills.testing';
import { notedSkillLines, skillNotes, skillNotesOn, type SkillNote } from './seatSkills';

const LORD = 'kingdomWars:lord-liu-bei';
const COMMAND = 'kingdomWars:bestowed-command';
const EDICT = 'kingdomWars:stirring-edict';

// seat-c is Lord Liu Bei; seat-a holds Fearsome Archer and Warrior Saint for Shu.
const game = (over: Partial<Seat> = {}, seatId = 'seat-c'): GameState => {
  const s = table({}, {
    kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Wu', 'seat-c': 'Shu', 'seat-d': 'Qun' },
    generals: { 'seat-a': ['kingdomWars:huang-zhong', 'kingdomWars:guan-yu'], 'seat-c': [LORD, 'kingdomWars:zhang-fei'] },
  });
  return { ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) };
};
const notes = (s: GameState, seatId: string) => skillNotes(s, seatId, registry);
const lines = (generalId: string, on: SkillNote[], locale?: string) => notedSkillLines(generalDisplayData(generalId, locale)!.skills, on, locale);

describe('skillNotes', () => {
  it('names the strengthened skills of a seat, and none for a seat of another Kingdom', () => {
    expect(notes(game(), 'seat-a').map((n) => [n.skillId, n.state]).sort()).toEqual([['fighting-saint', 'strengthened'], ['strong-bow', 'strengthened']]);
    expect(notes(game(), 'seat-b')).toEqual([]);
  });

  it('says the once per game skill is used once its mark is set', () => {
    expect(notes(game(), 'seat-c').some((n) => n.state === 'used')).toBe(false);
    expect(notes(game({ marks: { 'stirring-edict-used': 1 } }), 'seat-c')).toContainEqual({ skillId: EDICT, state: 'used' });
  });

  it('names a lost skill with its slot, and nothing of one the viewer cannot see', () => {
    expect(notes(game({ lostSkills: [{ slot: 'main', skillId: COMMAND }, { slot: 'deputy', skillId: 'hidden' }] }), 'seat-c')).toEqual([{ skillId: COMMAND, slot: 'main', state: 'lost' }]);
  });

  it('is empty for a seat that is not there', () => expect(notes(game(), 'nobody')).toEqual([]));
});

describe('notedSkillLines', () => {
  it('a stronger text stands in place of the printed one', () => {
    const [line] = lines('kingdomWars:guan-yu', [{ skillId: 'fighting-saint', state: 'strengthened' }]);
    expect(line).toMatchObject({ name: 'Warrior Saint', text: strengthenedSkillText('fighting-saint', 'en'), states: ['strengthened'] });
    expect(line.addedText).toBeUndefined();
  });

  it('one that only adds is beside the printed text', () => {
    const printed = generalDisplayData('kingdomWars:huang-zhong')!.skills[0];
    const [line] = lines('kingdomWars:huang-zhong', [{ skillId: 'strong-bow', state: 'strengthened' }]);
    expect(line).toMatchObject({ text: printed.text, addedText: strengthenedSkillText('strong-bow', 'en') });
  });

  it('is in the language asked for', () => {
    expect(lines('kingdomWars:guan-yu', [{ skillId: 'fighting-saint', state: 'strengthened' }], 'vi')[0].text).toBe(strengthenedSkillText('fighting-saint', 'vi'));
  });

  it('a lost skill keeps its line and its printed text, though it is strengthened on the other General', () => {
    const [line] = lines('kingdomWars:guan-yu', [{ skillId: 'fighting-saint', state: 'strengthened' }, { skillId: 'fighting-saint', slot: 'main', state: 'lost' }]);
    expect(line).toMatchObject({ text: generalDisplayData('kingdomWars:guan-yu')!.skills[0].text, states: ['lost'] });
  });

  it('a gained skill that was lost gets its line back', () => {
    const all = lines(LORD, [{ skillId: 'kingdomWars:benevolence', slot: 'main', state: 'lost' }]);
    expect(all.at(-1)).toMatchObject({ name: 'Benevolence', states: ['lost'] });
  });

  it('changes nothing without notes', () => {
    const printed = generalDisplayData('cao-cao')!.skills;
    expect(notedSkillLines(printed, [])).toEqual(printed.map((l) => ({ ...l, states: [] })));
  });
});

it('skillNotesOn keeps the notes of one General and those of the seat', () => {
  const all: SkillNote[] = [{ skillId: 'a', state: 'strengthened' }, { skillId: 'b', slot: 'main', state: 'lost' }];
  expect(skillNotesOn(all, 'main')).toEqual(all);
  expect(skillNotesOn(all, 'deputy')).toEqual([all[0]]);
});
