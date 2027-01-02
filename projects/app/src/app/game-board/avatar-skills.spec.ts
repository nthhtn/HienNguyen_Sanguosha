import { Action, ContentRegistry, SeatGenerals } from 'engine';
import { avatarSkills, extraSkillsOf } from './avatar-skills';
import { makeTranslator } from '../i18n/translator';
import { vi } from '../i18n/vi';

const active = { canUse: () => true, start: () => [] };
const registry: ContentRegistry = {
  cards: new Map(),
  generals: new Map([
    ['sun-quan', { id: 'sun-quan', kingdom: 'Wu', maxHp: 4, skills: [{ id: 'reconsider', active }, { id: 'rescued', lord: true, active }] }],
    ['liu-bei', { id: 'liu-bei', kingdom: 'Shu', maxHp: 4, skills: [{ id: 'kindness', active }, { id: 'passive' }] }],
  ]),
};
const generals = (mainRevealed: boolean): SeatGenerals => ({
  main: { generalDefinitionId: 'sun-quan', revealed: mainRevealed },
  deputy: { generalDefinitionId: 'liu-bei', revealed: true },
});
const kindness: Action = { kind: 'UseSkillAction', seatId: 'seat-0', owner: { kind: 'general', seatId: 'seat-0', slot: 'deputy', skillId: 'kindness' } };

describe('extra skills (gained, or borrowed through a chosen Form)', () => {
  const seat = (patch: object) => ({ generals: generals(true), ...patch }) as never;
  it('lists a gained skill and the chosen Form’s skill under the slot that holds them', () => {
    const reg: ContentRegistry = { ...registry, generals: new Map(registry.generals).set('zuo', { id: 'zuo', kingdom: 'Qun', maxHp: 3, skills: [{ id: 'instigate', active }] }) };
    const gained = extraSkillsOf(seat({ gainedSkills: [{ slot: 'main', skillId: 'kindness' }] }), reg);
    expect(gained.map((e) => [e.slot, e.skill.id])).toEqual([['main', 'kindness']]);
    const borrowed = extraSkillsOf(seat({ forms: { slot: 'deputy', held: ['zuo'], chosen: { generalId: 'zuo', skillId: 'instigate' } } }), reg);
    expect(borrowed.map((e) => [e.slot, e.skill.id])).toEqual([['deputy', 'instigate']]);
  });

  it('leaves out a skill the player holds: it is under no General', () => {
    const held = { slot: 'main', skillId: 'kindness', ofPlayer: true };
    expect(extraSkillsOf(seat({ gainedSkills: [held, { slot: 'deputy', skillId: 'reconsider' }] }), registry).map((e) => [e.slot, e.skill.id])).toEqual([['deputy', 'reconsider']]);
  });

  it('a borrowed active skill gets its own button, enabled by the engine’s action', () => {
    const instigate: Action = { kind: 'UseSkillAction', seatId: 'seat-0', owner: { kind: 'general', seatId: 'seat-0', slot: 'deputy', skillId: 'instigate' } };
    const extra = [{ slot: 'deputy' as const, skill: { id: 'instigate', active } }];
    expect(avatarSkills(generals(true), registry, [instigate], extra).map((b) => b.skillId)).toEqual(['reconsider', 'kindness', 'instigate']);
    expect(avatarSkills(generals(true), registry, [instigate], extra).at(-1)).toMatchObject({ action: instigate, label: 'Instigate' });
  });
});

const amberSky: Action = { kind: 'UseSkillAction', seatId: 'seat-0', owner: { kind: 'general', seatId: 'seat-3', slot: 'main', skillId: 'amber-sky' } };

describe('avatarSkills', () => {
  it('a Lord skill the viewer may use for the Lord gets a button on the viewer\u2019s avatar, enabled by the engine\u2019s action', () => {
    const skills = avatarSkills(generals(true), registry, [amberSky], [], undefined, 'seat-0');
    expect(skills).toContainEqual({ slot: 'main', skillId: 'amber-sky', label: 'Amber Sky', action: amberSky });
    // Without the viewer's seat, the action is not the viewer's to show.
    expect(avatarSkills(generals(true), registry, [amberSky]).map((s) => s.skillId)).not.toContain('amber-sky');
  });

  it('one button per active skill, Lord skills left out, enabled exactly when the engine offers it', () => {
    expect(avatarSkills(generals(true), registry, [kindness])).toEqual([
      { slot: 'main', skillId: 'reconsider', label: 'Reconsider', action: null },
      { slot: 'deputy', skillId: 'kindness', label: 'Kindness', action: kindness },
    ]);
  });

  it('a hidden General’s skill reads "Reveal: …"', () => {
    expect(avatarSkills(generals(false), registry, [])[0].label).toBe('Reveal: Reconsider');
  });

  it('none before the Generals are chosen', () => {
    expect(avatarSkills(null, registry, [])).toEqual([]);
  });
});

describe('a skill tied to one slot', () => {
  const tied: ContentRegistry = { ...registry, generals: new Map(registry.generals).set('pang', { id: 'pang', kingdom: 'Shu', maxHp: 3, skills: [{ id: 'kindness', slotOnly: 'main', active }] }) };
  const pang = { generalDefinitionId: 'pang', revealed: true };
  const other = { generalDefinitionId: 'none', revealed: true };

  it('has a button in its own slot only', () => {
    expect(avatarSkills({ main: pang, deputy: other }, tied, []).map((s) => [s.slot, s.skillId])).toEqual([['main', 'kindness']]);
    expect(avatarSkills({ main: other, deputy: pang }, tied, [])).toEqual([]);
  });
});

describe('avatarSkills: a formation call', () => {
  const caller: ContentRegistry = {
    cards: new Map(),
    generals: new Map([['jiang-wei', { id: 'jiang-wei', kingdom: 'Shu', maxHp: 4, skills: [{ id: 'kindness', formation: 'row', active }, { id: 'reconsider', active }] }]]),
  };
  const held = (revealed: boolean): SeatGenerals => ({ main: { generalDefinitionId: 'jiang-wei', revealed } });
  const call: Action = { kind: 'UseSkillAction', seatId: 'seat-0', owner: { kind: 'general', seatId: 'seat-0', slot: 'main', skillId: 'kindness' } };

  it('is labelled as the call and carries the engine’s action', () => {
    expect(avatarSkills(held(true), caller, [call])[0]).toEqual({ slot: 'main', skillId: 'kindness', label: 'Formation Call: Kindness', action: call });
    expect(avatarSkills(held(true), caller, [call], [], makeTranslator(vi))[0].label).toContain('Kêu gọi lập trận: ');
  });

  it('has no button while the engine does not offer it; the other skills keep theirs, disabled', () => {
    expect(avatarSkills(held(true), caller, [])).toEqual([{ slot: 'main', skillId: 'reconsider', label: 'Reconsider', action: null }]);
    expect(avatarSkills(held(false), caller, []).map((s) => s.label)).toEqual(['Reveal: Reconsider']);
  });
});
