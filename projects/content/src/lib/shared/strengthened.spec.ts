import type { CardInstance, GameState, JudgmentView, Kingdom, QueueItem, Seat } from 'engine';
import { bestowedCommand } from '../generals/kingdom-wars-shu';
import { ENGLISH_PROSE, abilityHint, judgmentRuleText, strengthenedSkillText } from '../display';
import { judgmentOutcome } from '../judgmentOutcome';
import { abilityLog, askedAbout, card, handIds, harness, hp, registry, table, TableOptions } from '../generals/skills.testing';
import { attackRange } from './queries';
import { cardStep } from './steps';
import { isStrengthened, strengthenedSkillIds } from './strengthened';

// A stand-in Lord of Shu, and one of Wei: the shared code names no Kingdom.
registry.generals.set('t-lord', { id: 't-lord', kingdom: 'Shu', maxHp: 4, skills: [bestowedCommand] });
registry.generals.set('t-lord-wei', { id: 't-lord-wei', kingdom: 'Wei', maxHp: 4, skills: [bestowedCommand] });

const h = harness();
type Cards = Record<string, CardInstance[]>;
interface Options { banner?: boolean; main?: string; deputy?: string; owner?: string; kingdoms?: Record<string, Kingdom>; generals?: TableOptions['generals'] }

// seat-a plays the General under test for Shu, seat-c is the stand-in Lord (`banner` false: a General with no skill).
const at = (cards: Cards, { banner = true, main = 'filler-meng-huo', deputy = 'filler-meng-huo', owner, kingdoms, generals }: Options): GameState =>
  table(cards, {
    ...(owner ? { owner } : {}),
    kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Wu', 'seat-c': 'Shu', 'seat-d': 'Qun', ...kingdoms },
    generals: { 'seat-a': [main, deputy], 'seat-c': [banner ? 't-lord' : 'filler-meng-huo', 'filler-meng-huo'], ...generals },
  });
const withSeat = (s: GameState, seatId: string, over: Partial<Seat>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });
const strong = (s: GameState, seatId = 'seat-a') => isStrengthened(s, seatId, registry);
const drawn = (s: GameState) => s.log.flatMap((e) => (e.kind === 'CardsDrawnEvent' ? [[e.seatId, e.cardInstanceIds.length]] : []));
const endBanner = (s: GameState) => withSeat(s, 'seat-c', { lostSkills: [{ slot: 'main', skillId: bestowedCommand.id }] });
const pile = (n = 4) => Array.from({ length: n }, (_, i) => card(`p${i + 1}`, 'peach', 'heart', i + 1));

describe('who the Banner strengthens', () => {
  const s = at({}, {});

  it('every living player showing its holder’s Kingdom, the holder included', () => {
    expect(['seat-a', 'seat-b', 'seat-c', 'seat-d'].map((id) => strong(s, id))).toEqual([true, false, true, false]);
  });

  it('nobody without it', () => {
    expect(strong(at({}, { banner: false }))).toBe(false);
  });

  it('the Kingdom is the holder’s own', () => {
    const wei = at({}, { kingdoms: { 'seat-c': 'Wei', 'seat-d': 'Wei' }, generals: { 'seat-c': ['t-lord-wei', 'filler-xu-huang'] } });
    expect(['seat-a', 'seat-c', 'seat-d'].map((id) => strong(wei, id))).toEqual([false, true, true]);
  });

  it('no Ambitionist, no player showing nothing, no eliminated one', () => {
    expect(strong(withSeat(s, 'seat-a', { allegiance: 'ambitionist' }))).toBe(false);
    expect(strong(at({}, { generals: { 'seat-a': ['filler-meng-huo', 'filler-meng-huo', false] } }))).toBe(false);
    expect(strong(withSeat(s, 'seat-a', { eliminated: true }))).toBe(false);
  });

  it.each<[string, Partial<Seat>]>([
    ['is dead', { eliminated: true }],
    ['is silenced', { silenced: true }],
    ['has lost the skills of that General', { silencedSlots: ['main'] }],
    ['has lost this one skill', { lostSkills: [{ slot: 'main', skillId: bestowedCommand.id }] }],
    ['is an Ambitionist', { allegiance: 'ambitionist' }],
    ['has that General face down', { generals: { main: { generalDefinitionId: 't-lord', revealed: false }, deputy: { generalDefinitionId: 'filler-meng-huo', revealed: true } } }],
  ])('nobody once its holder %s', (_why, over) => {
    const off = withSeat(s, 'seat-c', over);
    expect([strong(off), strong(off, 'seat-c')]).toEqual([false, false]);
  });

  it('works for a holder who gained it', () => {
    expect(strong(withSeat(at({}, { banner: false }), 'seat-c', { gainedSkills: [{ slot: 'main', skillId: bestowedCommand.id }] }))).toBe(true);
  });

  it('ends in the game the moment the holder loses the skill', () => {
    const lost = h.run(s, [{ kind: 'LoseSkillEffect', seatId: 'seat-c', slot: 'main', skillId: bestowedCommand.id }]);
    expect([strong(s), strong(lost)]).toEqual([true, false]);
  });
});

describe('strengthenedSkillIds', () => {
  it('names the skills in play that are stronger now', () => {
    const s = at({}, { main: 'kingdomWars:ma-chao', deputy: 'kingdomWars:guan-yu' });
    expect(strengthenedSkillIds(s, 'seat-a', registry)).toEqual(['iron-cavalry', 'fighting-saint']);
    expect(strengthenedSkillIds(s, 'seat-c', registry)).toEqual([]);
    expect(strengthenedSkillIds(withSeat(s, 'seat-a', { allegiance: 'ambitionist' }), 'seat-a', registry)).toEqual([]);
    expect(strengthenedSkillIds(withSeat(s, 'seat-a', { silencedSlots: ['main'] }), 'seat-a', registry)).toEqual(['fighting-saint']);
    expect(strengthenedSkillIds(at({}, { banner: false, main: 'kingdomWars:ma-chao' }), 'seat-a', registry)).toEqual([]);
  });

  it('names a gained one', () => {
    const s = withSeat(at({}, {}), 'seat-a', { gainedSkills: [{ slot: 'main', skillId: 'roar' }] });
    expect(strengthenedSkillIds(s, 'seat-a', registry)).toEqual(['roar']);
  });

  it('every skill with a stronger version has its text in both languages, and no other', () => {
    const flagged = new Set([...registry.generals.values()].flatMap((g) => g.skills).filter((x) => x.strongerVersion).map((x) => x.id));
    expect(Object.keys(ENGLISH_PROSE.strengthenedSkills).sort()).toEqual([...flagged].sort());
    expect([...flagged].sort()).toEqual(['dragon-courage', 'fighting-saint', 'iron-cavalry', 'roar', 'strong-bow']);
    expect(strengthenedSkillText('fighting-saint')).toBe('You may use or play any hand card as a Sha.');
    expect(strengthenedSkillText('fighting-saint', 'vi')).toBe('Bạn có thể dùng hoặc đánh một lá bài bất kỳ trên tay làm Sát.');
    expect(strengthenedSkillText('evil-hero')).toBeNull();
    expect(strengthenedSkillText('constructor', 'vi')).toBeNull();
  });
});

describe('Warrior Saint with the Banner', () => {
  const hand = [card('r', 'peach', 'heart'), card('b', 'shan', 'spade')];
  const cards: Cards = { 'seat-a:hand': hand, 'seat-a:equip': [card('bh', 'red-hare', 'heart', 5), card('bw', 'axe', 'spade', 5)] };
  const guanYu = { main: 'kingdomWars:guan-yu' };

  it('takes any hand card and no worn one', () => {
    expect(h.convert(at(cards, guanYu), 'seat-a', 'fighting-saint', 'seat-b').pendingSelection?.eligibleIds).toEqual(['r', 'b']);
    expect(h.convert(at(cards, { ...guanYu, banner: false }), 'seat-a', 'fighting-saint', 'seat-b').pendingSelection?.eligibleIds).toEqual(['r']);
  });

  it('plays a black card as a Sha in a Duel too', () => {
    const duel = (banner: boolean) => h.play(at({ 'seat-b:hand': [card('d', 'duel')], 'seat-a:hand': [card('b', 'shan', 'spade')] }, { ...guanYu, banner, owner: 'seat-b' }), 'd', 'seat-a');
    const s = h.pass(h.select(h.convert(duel(true), 'seat-a', 'fighting-saint'), 'b'));
    expect(hp(s, 'seat-b')).toBe(3);
    expect(h.legal(duel(false), 'seat-a').some((a) => a.kind === 'UseConversionAction')).toBe(false);
  });

  it('works for a player who gained it, and ends when they become an Ambitionist', () => {
    const s = withSeat(at(cards, {}), 'seat-a', { gainedSkills: [{ slot: 'main', skillId: 'fighting-saint' }] });
    expect(h.convert(s, 'seat-a', 'fighting-saint', 'seat-b').pendingSelection?.eligibleIds).toEqual(['r', 'b']);
    expect(h.convert(withSeat(s, 'seat-a', { allegiance: 'ambitionist' }), 'seat-a', 'fighting-saint', 'seat-b').pendingSelection?.eligibleIds).toEqual(['r']);
  });
});

describe('Berserk with the Banner', () => {
  const zhangFei = { main: 'kingdomWars:zhang-fei' };
  const sha = (o: Options, armor: string, suit: CardInstance['suit'] = 'spade') =>
    h.play(at({ 'seat-a:hand': [card('s1', 'sha', suit), card('s2', 'sha', suit)], 'seat-b:equip': [card('ar', armor)] }, { ...zhangFei, ...o }), 's1', 'seat-b');

  it('ignores the target’s armor', () => {
    expect(sha({ banner: false }, 'black-shield').pendingResponse).toBeNull();
    const s = h.pass(sha({}, 'black-shield'));
    expect(hp(s, 'seat-b')).toBe(3);
  });

  it('Eight Trigrams is not asked', () => {
    expect(askedAbout(sha({ banner: false }, 'eight-trigrams', 'heart'))).toBe('eight-trigrams');
    expect(askedAbout(sha({}, 'eight-trigrams', 'heart'))).toBeNull();
  });

  it('still has no limit on Sha', () => {
    expect(hp(h.pass(h.play(h.pass(sha({}, 'black-shield')), 's2', 'seat-b')), 'seat-b')).toBe(2);
  });

  it('ends in the middle of a Sha: a target it has not reached yet has its armor', () => {
    const shaAtBoth: QueueItem = cardStep('sha-use', { as: 'sha', colour: 'black', physical: [] }, 'seat-a', { kind: 'seat', seatId: 'seat-b' }, { picked: ['seat-d'] });
    const shield = { 'seat-b:equip': [card('b1', 'black-shield')], 'seat-d:equip': [card('d1', 'black-shield')] };
    const asked = h.run(at(shield, zhangFei), [shaAtBoth]);
    expect(asked.pendingResponse?.respondingSeatId).toBe('seat-b');
    const kept = h.pass(h.pass(asked));
    expect([hp(kept, 'seat-b'), hp(kept, 'seat-d')]).toEqual([3, 3]);
    const ended = h.pass(endBanner(asked));
    expect(ended.pendingResponse).toBeNull();
    expect([hp(ended, 'seat-b'), hp(ended, 'seat-d')]).toEqual([3, 4]);
  });

  it('moved by Da Qiao, the Sha ignores the armor of its new target', () => {
    const moved = (banner: boolean) => {
      const start = at(
        { 'seat-a:hand': [card('s1', 'sha')], 'seat-b:hand': [card('x', 'peach', 'heart')], 'seat-c:equip': [card('ar', 'black-shield')] },
        { ...zhangFei, banner, generals: { 'seat-b': ['kingdomWars:da-qiao', 'filler-meng-huo'] } }
      );
      return h.choose(h.select(h.use(h.play(start, 's1', 'seat-b')), 'x'), 'seat-c');
    };
    expect(moved(false).pendingResponse).toBeNull();
    const s = moved(true);
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-c');
    expect(hp(h.pass(s), 'seat-c')).toBe(3);
  });

  it('a hit passed along a chain is no Sha of his: the armor there counts', () => {
    const start = at({ 'seat-a:hand': [card('s1', 'fire-attack')], 'seat-b:equip': [card('b1', 'wood-armor')], 'seat-d:equip': [card('d1', 'wood-armor')] }, zhangFei);
    const asked = h.play(withSeat(withSeat(start, 'seat-b', { chained: true }), 'seat-d', { chained: true }), 's1', 'seat-b');
    const s = h.pass(asked);
    expect([hp(s, 'seat-b'), hp(s, 'seat-d')]).toEqual([3, 2]);
    // The Banner gone before the damage: the target's own armor counts too.
    const ended = h.pass(endBanner(asked));
    expect([hp(ended, 'seat-b'), hp(ended, 'seat-d')]).toEqual([2, 2]);
  });

  it('is the owner’s Sha only: the Lord’s own Sha is stopped', () => {
    const s = h.play(at({ 'seat-c:hand': [card('s1', 'sha')], 'seat-b:equip': [card('ar', 'black-shield')] }, { ...zhangFei, owner: 'seat-c' }), 's1', 'seat-b');
    expect(s.pendingResponse).toBeNull();
  });
});

describe('Dragon Heart with the Banner', () => {
  const zhaoYun = { main: 'kingdomWars:zhao-yun' };
  const attack = (o: Options) => h.convert(at({ 'seat-a:hand': [card('n', 'shan', 'heart')], drawPile: pile() }, { ...zhaoYun, ...o }), 'seat-a', 'shan-as-sha', 'seat-b');

  it('draws 1 without asking, before the Sha resolves', () => {
    const s = h.select(attack({}), 'n');
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
    expect(handIds(s, 'seat-a')).toEqual(['p1']);
    expect(abilityLog(s)).toEqual([expect.objectContaining({ abilityId: 'dragon-courage', outcome: 'used' })]);
    const done = h.pass(s);
    expect([hp(done, 'seat-b'), drawn(done)]).toEqual([3, [['seat-a', 1]]]);
  });

  it('draws nothing without the Banner', () => {
    const s = h.select(attack({ banner: false }), 'n');
    expect([handIds(s, 'seat-a'), abilityLog(s)]).toEqual([[], []]);
  });

  it('draws for a Sha as a Shan, and the Sha is dodged', () => {
    const start = at({ 'seat-b:hand': [card('s1', 'sha')], 'seat-a:hand': [card('s2', 'sha')], drawPile: pile() }, { ...zhaoYun, owner: 'seat-b', kingdoms: { 'seat-b': 'Wu' } });
    const s = h.select(h.convert(h.play(start, 's1', 'seat-a'), 'seat-a', 'sha-as-shan'), 's2');
    expect([hp(s, 'seat-a'), handIds(s, 'seat-a')]).toEqual([4, ['p1']]);
  });

  it('draws for a Shan as a Sha in a Duel, each time, before the damage', () => {
    const start = at({ 'seat-b:hand': [card('d', 'duel'), card('bs', 'sha')], 'seat-a:hand': [card('n1', 'shan'), card('n2', 'shan')], drawPile: pile() }, { ...zhaoYun, owner: 'seat-b' });
    let s = h.select(h.convert(h.play(start, 'd', 'seat-a'), 'seat-a', 'shan-as-sha'), 'n1');
    expect(handIds(s, 'seat-a')).toEqual(['n2', 'p1']);
    s = h.select(h.convert(h.respond(s, 'bs'), 'seat-a', 'shan-as-sha'), 'n2');
    expect(handIds(s, 'seat-a')).toEqual(['p1', 'p2']);
    s = h.pass(s);
    expect(hp(s, 'seat-b')).toBe(3);
    const kinds = s.log.map((e) => e.kind);
    expect(kinds.lastIndexOf('CardsDrawnEvent')).toBeLessThan(kinds.indexOf('DamageDealtEvent'));
  });

  it('draws once for the Sha Coerce asks for', () => {
    const start = at({ 'seat-c:hand': [card('co', 'coerce')], 'seat-a:hand': [card('n', 'shan')], 'seat-a:equip': [card('w', 'axe')], drawPile: pile() }, { ...zhaoYun, owner: 'seat-c' });
    const asked = h.play(start, 'co', 'seat-a', 'seat-b');
    const s = h.select(h.convert(asked, 'seat-a', 'shan-as-sha'), 'n');
    expect(drawn(s)).toEqual([['seat-a', 1]]);
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
  });

  it('draws once when both his Generals have the skill', () => {
    const s = h.select(h.convert(withSeat(at({ 'seat-a:hand': [card('n', 'shan')], drawPile: pile() }, zhaoYun), 'seat-a', { gainedSkills: [{ slot: 'deputy', skillId: 'dragon-courage' }] }), 'seat-a', 'shan-as-sha', 'seat-b'), 'n');
    expect(drawn(s)).toEqual([['seat-a', 1]]);
  });

  it('draws nothing for a Sha or a Shan as itself', () => {
    const s = h.play(at({ 'seat-a:hand': [card('s1', 'sha')], drawPile: pile() }, zhaoYun), 's1', 'seat-b');
    expect(drawn(s)).toEqual([]);
  });

  it('two players with it draw for their own cards only', () => {
    const start = at({ 'seat-a:hand': [card('n', 'shan')], 'seat-b:hand': [card('s', 'sha')], drawPile: pile() }, { ...zhaoYun, kingdoms: { 'seat-b': 'Shu' }, generals: { 'seat-b': ['kingdomWars:zhao-yun', 'filler-meng-huo'] } });
    let s = h.select(h.convert(start, 'seat-a', 'shan-as-sha', 'seat-b'), 'n');
    expect(drawn(s)).toEqual([['seat-a', 1]]);
    s = h.select(h.convert(s, 'seat-b', 'sha-as-shan'), 's');
    expect(drawn(s)).toEqual([['seat-a', 1], ['seat-b', 1]]);
  });

  it('a face-down Zhao Yun who shows Shu by using it draws; made an Ambitionist before it, he does not', () => {
    const hidden = attack({ generals: { 'seat-a': ['kingdomWars:zhao-yun', 'filler-meng-huo', false] } });
    expect(handIds(h.select(hidden, 'n'), 'seat-a')).toEqual(['p1']);
    expect(handIds(h.select(withSeat(attack({}), 'seat-a', { allegiance: 'ambitionist' }), 'n'), 'seat-a')).toEqual([]);
  });
});

describe('Fearsome Archer with the Banner', () => {
  const huangZhong = { main: 'kingdomWars:huang-zhong' };

  it('has 1 more attack range, for him alone', () => {
    expect(['seat-a', 'seat-c', 'seat-b'].map((id) => attackRange(at({}, huangZhong), id, registry))).toEqual([2, 1, 1]);
    expect(attackRange(at({}, { ...huangZhong, banner: false }), 'seat-a', registry)).toBe(1);
    expect(attackRange(at({ 'seat-a:equip': [card('ax', 'axe')] }, huangZhong), 'seat-a', registry)).toBe(4);
    expect(attackRange(withSeat(at({}, huangZhong), 'seat-a', { allegiance: 'ambitionist' }), 'seat-a', registry)).toBe(1);
  });

  it('a second copy of the skill adds nothing', () => {
    const twice = withSeat(at({}, huangZhong), 'seat-a', { gainedSkills: [{ slot: 'deputy', skillId: 'strong-bow' }] });
    expect(attackRange(twice, 'seat-a', registry)).toBe(2);
    expect(strengthenedSkillIds(twice, 'seat-a', registry)).toEqual(['strong-bow']);
  });

  it('its own condition reads the new range', () => {
    const cards: Cards = { 'seat-a:hand': [card('s1', 'sha')], 'seat-b:hand': [card('x', 'peach'), card('y', 'peach')] };
    expect(askedAbout(h.play(at(cards, huangZhong), 's1', 'seat-b'))).toBe('strong-bow');
    expect(askedAbout(h.play(at(cards, { ...huangZhong, banner: false }), 's1', 'seat-b'))).toBeNull();
  });
});

describe('Iron Calvary with the Banner', () => {
  const maChao = { main: 'kingdomWars:ma-chao' };
  const judge = (suit: CardInstance['suit'], o: Options = {}) =>
    h.use(h.play(at({ 'seat-a:hand': [card('s1', 'sha')], 'seat-b:hand': [card('n1', 'shan')], drawPile: [card('j', 'peach', suit, 2)] }, { ...maChao, ...o }), 's1', 'seat-b'));
  const unblockable = (s: GameState) => abilityLog(s).some((e) => (e as { outcome?: string }).outcome === 'unblockable');

  it.each<[CardInstance['suit'], boolean, boolean]>([['heart', true, true], ['diamond', true, true], ['club', false, true], ['spade', false, false]])('a %s: %s without it, %s with it', (suit, without, withIt) => {
    expect([unblockable(judge(suit, { banner: false })), unblockable(judge(suit))]).toEqual([without, withIt]);
    expect(hp(judge(suit), 'seat-b')).toBe(withIt ? 3 : 4);
  });

  it('is judged by red again when the Banner ends before the judgment', () => {
    const asked = (suit: CardInstance['suit']) =>
      h.play(at({ 'seat-a:hand': [card('s1', 'sha')], 'seat-b:hand': [card('n1', 'shan')], drawPile: [card('j', 'peach', suit, 2)] }, maChao), 's1', 'seat-b');
    expect(askedAbout(asked('club'))).toBe('iron-cavalry');
    expect(unblockable(h.use(endBanner(asked('club'))))).toBe(false);
    expect(unblockable(h.use(endBanner(asked('heart'))))).toBe(true);
  });

  it('the popup says the same as the rule', () => {
    const view: JudgmentView = { seatId: 'seat-a', reader: { kind: 'skill', owner: { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: 'iron-cavalry' } }, card: card('j', 'peach', 'club', 2), changes: [], settled: true, rounds: 0 };
    expect(judgmentOutcome(at({}, maChao), view, registry)?.key).toBe('unblockable');
    expect(judgmentOutcome(at({}, { ...maChao, banner: false }), view, registry)?.key).toBe('none');
  });

  it('has its own rule line and question', () => {
    expect(judgmentRuleText('iron-cavalry')).toBe('A red card means the Sha cannot be dodged.');
    expect(judgmentRuleText('iron-cavalry', 'en', true)).toBe('Anything but a spade means the Sha cannot be dodged.');
    expect(judgmentRuleText('iron-cavalry', 'vi', true)).toBe('Mọi lá không phải bích nghĩa là Sát không thể bị né.');
    expect(abilityHint('iron-cavalry', 'en', true)).toBe("Judge: unless it is a spade, {target} can't play a Dodge against this Slash");
    // An ability with no text of its own for it keeps the usual one.
    expect(judgmentRuleText('capture', 'en', true)).toBe(judgmentRuleText('capture'));
    expect(abilityHint('strong-bow', 'vi', true)).toBe(abilityHint('strong-bow', 'vi'));
  });
});
