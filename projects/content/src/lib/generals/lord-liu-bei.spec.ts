import { createGame, resolve, skillsInPlay } from 'engine';
import type { Action, GameState } from 'engine';
import { generalDisplayData } from '../generalDisplay';
import { kingdomWarsGeneralRecords } from '../kingdomWarsGenerals';
import { generalPool, guozhanMaxSeats, guozhanMode } from '../modes/guozhan';
import { identityPool } from '../modes/identity';
import { buildContentRegistry } from '../registry';
import { exposedKingdom, kingdomHasRoom, livingLordOf } from '../shared/kingdom';
import { strengthenedSkillIds } from '../shared/strengthened';
import { skillTraits } from '../skillTraits';
import { synergisticPairs } from '../synergisticPartners';
import { askedAbout, card, handIds, harness, hp, kwMode, table } from './skills.testing';

const LORD = 'kingdomWars:lord-liu-bei';
const LIU_BEI = 'kingdomWars:liu-bei';
const SKILLS = ['kingdomWars:reign-of-zhangwu', 'kingdomWars:bestowed-command', 'kingdomWars:stirring-edict'];
const registry = buildContentRegistry();

describe('Lord Liu Bei: the record', () => {
  it('is a Shu General of the Formation pack, the Lord version of Liu Bei', () => {
    expect(kingdomWarsGeneralRecords().find((r) => r.id === 'lord-liu-bei')).toMatchObject({ force: 'shu', maxHp: 4, gender: 'male', hpFrom: 'manual', pack: 'formation', lordOf: 'liu-bei' });
    expect(registry.generals.get(LORD)).toMatchObject({ kingdom: 'Shu', maxHp: 4, gender: 'male', pack: 'formation', lordOf: LIU_BEI });
  });

  it('is the only Lord General, and no other definition has the field', () => {
    expect([...registry.generals.values()].filter((g) => 'lordOf' in g).map((g) => g.id)).toEqual([LORD]);
  });

  it('replaces a General who is dealt, of his own Kingdom', () => {
    for (const lord of [...registry.generals.values()].filter((g) => g.lordOf)) {
      expect(generalPool(registry, 'kingdomWars', ['formation'])).toContain(lord.lordOf);
      expect(registry.generals.get(lord.lordOf!)!.kingdom).toBe(lord.kingdom);
    }
  });

  it('has his three skills in order, with their tags and without Identity’s Lord flag', () => {
    const { skills } = registry.generals.get(LORD)!;
    expect(skills.map((s) => s.id)).toEqual(SKILLS);
    expect(skills.map(skillTraits)).toEqual([['locked'], ['lordSkill', 'locked'], ['limited']]);
    expect(skills.some((s) => s.lord)).toBe(false);
  });

  it('is in no pair of Synergistic Partners: every Shu General is his partner by rule', () => {
    expect(synergisticPairs().flat()).not.toContain('lord-liu-bei');
  });

  it('shows his name, title and skills in both languages', () => {
    expect(generalDisplayData(LORD)).toMatchObject({ name: 'Lord Liu Bei', title: 'Dragon over Shu Han', skills: [{ name: 'Reign of Zhangwu', inGame: true }, { name: 'Bestowed Command', inGame: true }, { name: 'Stirring Edict', inGame: true }] });
    expect(generalDisplayData(LORD, 'vi')).toMatchObject({ name: 'Quân chủ Lưu Bị', title: 'Rồng ngự Thục Hán', skills: [{ name: 'Chương Võ' }, { name: 'Thụ việt' }, { name: 'Kích chiếu' }] });
  });
});

describe('Lord Liu Bei: never dealt', () => {
  it('is in no pool and not counted for the seat limit', () => {
    const without = { ...registry, generals: new Map([...registry.generals].filter(([id]) => id !== LORD)) };
    for (const packs of [[], ['formation'], ['formation', 'strategicAdvantage']]) {
      expect(generalPool(registry, 'kingdomWars', packs)).not.toContain(LORD);
      expect(guozhanMaxSeats(registry, 'kingdomWars', packs)).toBe(guozhanMaxSeats(without, 'kingdomWars', packs));
    }
    expect([...generalPool(registry, 'identity', ['formation']), ...identityPool(registry, ['formation'])]).not.toContain(LORD);
  });

  it('is nowhere in a new game: not a candidate, not a spare General', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const seatIds = Array.from({ length: [2, 6, 12][seed % 3] }, (_, i) => `seat-${i}`);
      const game = createGame(guozhanMode, registry, seatIds, seed, { deck: 'kingdomWars', addOnPackIds: ['formation'] });
      expect(JSON.stringify(game)).not.toContain(LORD);
    }
  });
});

describe('Lord Liu Bei: becoming him', () => {
  const h = harness(kwMode);
  const AS_LORD: Action = { kind: 'ConfirmRevealsAction', seatId: 'seat-b', slots: ['main'], asLord: true };
  const deck = Array.from({ length: 12 }, (_, i) => card(`d${i}`, 'shan'));
  // seat-b's first turn begins, Liu Bei its hidden Main General; the other three show Shu and leave no room in it.
  const firstTurn = (o: { rules?: GameState['rules']; hp?: number } = {}): GameState => {
    const s = table({ drawPile: deck }, {
      kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Shu', 'seat-c': 'Shu', 'seat-d': 'Shu' },
      hp: { 'seat-b': o.hp ?? 4 },
      generals: { 'seat-b': [LIU_BEI, 'filler-meng-huo', false], 'seat-a': ['kingdomWars:guan-yu', 'filler-meng-huo'], 'seat-c': ['filler-meng-huo', 'filler-meng-huo'], 'seat-d': ['filler-meng-huo', 'filler-meng-huo'] },
    });
    const shown: GameState = {
      ...s, rules: o.rules ?? { addOnPackIds: ['formation'] },
      seats: s.seats.map((x) => (x.id === 'seat-b' ? x : { ...x, allegiance: x.id === 'seat-d' ? 'ambitionist' as const : 'kingdom' as const })),
    };
    return h.act(shown, { kind: 'EndPhaseAction', seatId: 'seat-a' });
  };
  const seatB = (s: GameState) => s.seats.find((x) => x.id === 'seat-b')!;

  it('is offered to the player of the real Liu Bei, and puts all three skills in play', () => {
    const start = firstTurn();
    expect(kingdomHasRoom(start, 'Shu')).toBe(false);
    expect(h.legal(start, 'seat-b')).toContainEqual(AS_LORD);
    const s = h.act(start, AS_LORD);
    expect(seatB(s)).toMatchObject({ allegiance: 'kingdom', combinedHp: 4, maxCombinedHp: 4, generals: { main: { generalDefinitionId: LORD, revealed: true, lord: true }, deputy: { revealed: false } } });
    expect(skillsInPlay(s, 'seat-b', registry).map(({ skill }) => skill.id)).toEqual(SKILLS);
    // The full Kingdom has no limit now, and its Ambitionist is back.
    expect(livingLordOf(s, 'Shu')?.id).toBe('seat-b');
    expect(kingdomHasRoom(s, 'Shu')).toBe(true);
    expect(exposedKingdom(s, 'seat-d')).toBe('Shu');
    // The Banner reaches Guan Yu.
    expect(strengthenedSkillIds(s, 'seat-a', registry)).toEqual(['fighting-saint']);
  });

  it('has Reign of Zhangwu and Stirring Edict at work', () => {
    const lord = h.act(firstTurn({ hp: 1 }), AS_LORD);
    expect(hp(lord, 'seat-b')).toBe(1);
    const worn: GameState = { ...lord, zones: lord.zones.map((z) => (z.id === 'seat-c:equip' ? { ...z, cards: [card('dp', 'dragon-phoenix', 'spade', 2)] } : z)) };
    const taken = h.run(worn, [{ kind: 'MoveCardEffect', cardInstanceId: 'dp', toZoneId: 'discardPile' }]);
    expect(handIds(taken, 'seat-b')).toContain('dp');
    const asked = h.run(taken, [{ kind: 'LoseHpEffect', seatId: 'seat-b', amount: 1 }]);
    expect(askedAbout(asked)).toBe('kingdomWars:stirring-edict');
    const saved = h.use(asked);
    expect(hp(saved, 'seat-b')).toBe(2);
    expect(skillsInPlay(saved, 'seat-b', registry).map(({ skill }) => skill.id)).toEqual([SKILLS[0], SKILLS[2], 'kingdomWars:benevolence']);
    expect(strengthenedSkillIds(saved, 'seat-a', registry)).toEqual([]);
    // Still the Lord.
    expect(livingLordOf(saved, 'Shu')?.id).toBe('seat-b');
  });

  it('is not offered in a game without the pack', () => {
    const start = firstTurn({ rules: { addOnPackIds: ['strategicAdvantage'] } });
    expect(h.legal(start, 'seat-b').some((a) => a.kind === 'ConfirmRevealsAction' && a.asLord)).toBe(false);
    expect(() => resolve(start, AS_LORD, h.ctx)).toThrow();
  });
});
