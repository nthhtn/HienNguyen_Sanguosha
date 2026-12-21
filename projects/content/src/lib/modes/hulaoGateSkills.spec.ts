import type { CardInstance, GameState } from 'engine';
import { handLimit } from 'engine';
import { abilityLog, askedAbout, card, handIds, harness, hp, ids, registry, table } from '../generals/skills.testing';
import { allyReforge, asura, divineHalberd, divineWrath, HULAO_GATE_SKILLS } from './hulaoGateSkills';
import { identityMode } from './identity';
import { buildContentRegistry } from '../registry';
import { abilityHint, abilityName, choicePromptText, modeSkillText, selectionText } from '../display';

// A mode's own turn triggers (Draw Phase, Judgment Phase), never ending the game.
const h = harness({ ...identityMode, checkWinCondition: () => null });
// `seatId` holds the given mode skills on its Main General, as the mode grants them.
const holding = (s: GameState, skillIds: string[], seatId = 'seat-a'): GameState => ({
  ...s,
  seats: s.seats.map((x) => (x.id === seatId ? { ...x, gainedSkills: skillIds.map((skillId) => ({ slot: 'main' as const, skillId })) } : x)),
});
// Spades: a judged Capture skips the Play Phase.
const pile = Array.from({ length: 20 }, (_, i) => card(`d${i}`, 'shan', 'spade', (i % 13) + 1));
const judged = (s: GameState) => s.log.some((e) => e.kind === 'JudgmentEvent');
const playSkipped = (s: GameState) => s.log.some((e) => e.kind === 'PhaseSkippedEvent' && e.seatId === 'seat-a' && e.phase === 'Play');
const used = (s: GameState, id: string) => abilityLog(s).filter((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === id);

// Seat-a's turn about to start (seat-d ends its own), seat-a holding `skillIds`.
function startOfTurn(hand: CardInstance[], judgment: CardInstance[], skillIds = ['asura']): GameState {
  return h.settle(holding(table({ drawPile: pile, 'seat-a:hand': hand, 'seat-a:judgment': judgment }, { phase: 'End', owner: 'seat-d' }), skillIds));
}

describe('Hulao Gate skills', () => {
  it('are in the registry under their ids, Divine Wrath compulsory', () => {
    const built = buildContentRegistry();
    expect(HULAO_GATE_SKILLS.map((s) => s.id)).toEqual(['asura', 'divine-wrath', 'divine-halberd', 'ally-reforge']);
    expect(built.skills?.get('asura')).toBe(asura);
    expect(built.skills?.get('divine-wrath')).toBe(divineWrath);
    expect(built.skills?.get('divine-halberd')).toBe(divineHalberd);
    expect(built.skills?.get('ally-reforge')).toBe(allyReforge);
    expect(divineWrath.compulsory).toBe(true);
    expect(asura.compulsory).toBeFalsy();
    expect(allyReforge.compulsory).toBeFalsy();
  });

  it('are dealt with no General', () => {
    const built = buildContentRegistry();
    const printed = [...built.generals.values()].flatMap((g) => g.skills.map((s) => s.id));
    for (const id of ['asura', 'divine-wrath', 'divine-halberd', 'ally-reforge']) expect(printed).not.toContain(id);
  });

  it('Lü Bu’s Matchless and Horsemanship are reachable by id for the mode to grant', () => {
    // Horsemanship: seat-a reaches seat-c (2 seats away) at distance 1; Matchless: the Sha needs two Shan.
    const sha = h.play(holding(table({ 'seat-a:hand': [card('s1', 'sha')], 'seat-c:hand': [card('x1', 'shan')] }), ['matchless', 'horsemanship']), 's1', 'seat-c');
    expect(hp(h.pass(h.respond(sha, 'x1')), 'seat-c')).toBe(3);
  });

  it('have their names, effect texts, hints and prompts in English and Vietnamese', () => {
    expect(['asura', 'divine-wrath', 'divine-halberd', 'ally-reforge'].map((id) => abilityName(id))).toEqual(['Asura', 'Divine Wrath', 'Divine Halberd', 'Reforge']);
    expect(['asura', 'divine-wrath', 'divine-halberd', 'ally-reforge'].map((id) => abilityName(id, 'vi'))).toEqual(['Tu la', 'Thần uy', 'Thần kích', 'Đúc lại']);
    expect(modeSkillText('asura')).toBe('During your Prepare Phase, you may discard a hand card to discard a delayed Tool card of the same suit from your judgment area.');
    expect(modeSkillText('divine-wrath')).toBe('Compulsory. In your Draw Phase, you draw 2 extra cards. Your hand limit is raised by 2.');
    expect(modeSkillText('divine-halberd')).toBe('While you have no Weapon equipped, your Sha can target up to 3 players.');
    expect(modeSkillText('ally-reforge')).toBe('In your Play Phase, you may put a Weapon card from your hand into the discard pile to draw 1 card, any number of times.');
    for (const id of ['asura', 'divine-wrath', 'divine-halberd', 'ally-reforge']) expect(modeSkillText(id, 'vi')).toBeTruthy();
    expect(abilityHint('asura')).toBe('Discard a hand card to discard a judgment card of the same suit');
    expect(abilityHint('ally-reforge')).toBe('Discard a Weapon from your hand to draw 1 card');
    expect(selectionText('asura')).toEqual({ prompt: 'Choose a hand card to discard', confirm: 'Discard' });
    expect(selectionText('ally-reforge')).toEqual({ prompt: 'Choose a Weapon to discard, then draw 1', confirm: 'Reforge' });
    expect(choicePromptText('asura')).toBe('Choose a card of the same suit in your judgment area to discard');
    expect(abilityHint('asura', 'vi')).toBeTruthy();
    expect(selectionText('ally-reforge', 'vi')).toBeTruthy();
  });
});

describe('Asura', () => {
  it('asks at the end of the Prepare Phase and discards a hand card and a judgment card of the same suit', () => {
    let s = startOfTurn([card('k0', 'shan', 'spade'), card('k1', 'shan', 'heart')], [card('cap', 'capture', 'spade')]);
    expect(askedAbout(s)).toBe('asura');
    expect(s.phase).toBe('Start');
    expect(judged(s)).toBe(false);
    s = h.use(s);
    // Only the hand card whose suit matches a judgment card is offered.
    expect(s.pendingSelection).toMatchObject({ seatId: 'seat-a', of: 'cards', min: 1, max: 1, eligibleIds: ['k0'] });
    s = h.select(s, 'k0');
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['cap']);
    s = h.choose(s, 'cap');
    expect(ids(s, 'discardPile')).toEqual(expect.arrayContaining(['k0', 'cap']));
    expect(ids(s, 'seat-a:judgment')).toEqual([]);
    expect(handIds(s, 'seat-a')).toContain('k1');
    expect(judged(s)).toBe(false);
    expect(playSkipped(s)).toBe(false);
    expect(s.phase).toBe('Play');
    expect(used(s, 'asura')).toHaveLength(1);
  });

  it('offers only the judgment cards of the picked card’s suit', () => {
    let s = h.use(startOfTurn([card('k0', 'shan', 'club')], [card('cap', 'capture', 'spade'), card('st', 'starvation', 'club'), card('lt', 'lightning', 'club')]));
    s = h.select(s, 'k0');
    expect(s.pendingChoice?.options.map((o) => o.id).sort()).toEqual(['lt', 'st']);
    s = h.choose(s, 'st');
    // The two Asura discards come first; the Capture and Lightning stay to be judged afterwards.
    expect(ids(s, 'discardPile').slice(0, 2)).toEqual(['k0', 'st']);
    expect(judged(s)).toBe(true);
  });

  it('is not asked when no hand card shares a suit with a judgment card', () => {
    const s = startOfTurn([card('k0', 'shan', 'heart'), card('k1', 'shan', 'diamond')], [card('cap', 'capture', 'spade')]);
    expect(askedAbout(s)).not.toBe('asura');
    expect(used(s, 'asura')).toHaveLength(0);
    expect(judged(s)).toBe(true);
    // Not with an empty judgment area, nor with an empty hand.
    expect(askedAbout(startOfTurn([card('k0', 'shan', 'spade')], []))).not.toBe('asura');
    expect(askedAbout(startOfTurn([], [card('cap', 'capture', 'spade')]))).not.toBe('asura');
  });

  it('is not asked in another seat’s turn', () => {
    const s = h.settle(holding(table({ drawPile: pile, 'seat-b:hand': [card('b0', 'shan', 'spade')], 'seat-b:judgment': [card('cap', 'capture', 'spade')] }, { phase: 'End', owner: 'seat-d' }), ['asura'], 'seat-b'));
    expect(askedAbout(s)).not.toBe('asura');
  });

  it('is used at most once per Prepare Phase', () => {
    let s = startOfTurn([card('k0', 'shan', 'spade'), card('k1', 'shan', 'club')], [card('cap', 'capture', 'spade'), card('st', 'starvation', 'club')]);
    s = h.choose(h.select(h.use(s), 'k0'), 'cap');
    // A matching pair (k1 and the Supply Shortage) is left, but no second ask: the Supply Shortage is judged.
    expect(askedAbout(s)).not.toBe('asura');
    expect(used(s, 'asura')).toHaveLength(1);
    expect(ids(s, 'seat-a:judgment')).toEqual([]);
    expect(ids(s, 'discardPile')).toContain('st');
    expect(judged(s)).toBe(true);
  });

  it('declined or cancelled: nothing is discarded and the judgment resolves', () => {
    const declined = h.decline(startOfTurn([card('k0', 'shan', 'spade')], [card('cap', 'capture', 'spade')]));
    expect(handIds(declined, 'seat-a')).toContain('k0');
    expect(judged(declined)).toBe(true);
    const cancelled = h.cancel(h.use(startOfTurn([card('k0', 'shan', 'spade')], [card('cap', 'capture', 'spade')])));
    expect(handIds(cancelled, 'seat-a')).toContain('k0');
    expect(judged(cancelled)).toBe(true);
  });
});

describe('Divine Wrath', () => {
  it('draws 4 in its owner’s Draw Phase', () => {
    const s = startOfTurn([], [], ['divine-wrath']);
    expect(s.phase).toBe('Play');
    expect(handIds(s, 'seat-a')).toHaveLength(4);
    const other = startOfTurn([], [], []);
    expect(handIds(other, 'seat-a')).toHaveLength(2);
  });

  it('draws only for its owner', () => {
    const s = h.settle(holding(table({ drawPile: pile }, { phase: 'End', owner: 'seat-d' }), ['divine-wrath'], 'seat-b'));
    expect(handIds(s, 'seat-a')).toHaveLength(2);
  });

  it('raises the hand limit by 2 only while held', () => {
    const s = table({}, { hp: { 'seat-a': 3 } });
    expect(handLimit(s, 'seat-a', registry)).toBe(3);
    expect(handLimit(holding(s, ['divine-wrath']), 'seat-a', registry)).toBe(5);
    expect(handLimit(holding(s, ['divine-wrath'], 'seat-b'), 'seat-a', registry)).toBe(3);
  });
});

describe('Divine Halberd', () => {
  // Horsemanship lets seat-a reach every other seat, so the target count is the only limit.
  const shaPlays = (equip: CardInstance[], skills = ['divine-halberd', 'horsemanship']) =>
    h.legal(holding(table({ 'seat-a:hand': [card('s1', 'sha'), card('k', 'peach')], 'seat-a:equip': equip }), skills), 'seat-a')
      .filter((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 's1');

  it('lets an unarmed Sha take up to 3 targets', () => {
    const plays = shaPlays([]);
    expect(plays).toHaveLength(1);
    expect(plays[0].kind === 'PlayCardAction' && plays[0].pickTargets).toEqual({ eligibleIds: ['seat-b', 'seat-c', 'seat-d'], min: 1, max: 3 });
  });

  it('allows 1 target with a Weapon equipped', () => {
    const plays = shaPlays([card('w', 'crossbow')]);
    expect(plays).toHaveLength(3);
    for (const p of plays) expect(p.kind === 'PlayCardAction' && p.pickTargets).toBeFalsy();
  });

  it('allows 1 target without the skill', () => {
    for (const p of shaPlays([], ['horsemanship'])) expect(p.kind === 'PlayCardAction' && p.pickTargets).toBeFalsy();
  });

  it('resolves each target on its own, each needing two Shan with Matchless', () => {
    const shans = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => card(`${prefix}${i}`, 'shan'));
    let s = holding(
      table({ 'seat-a:hand': [card('s1', 'sha')], 'seat-b:hand': shans('b', 2), 'seat-c:hand': shans('c', 1), 'seat-d:hand': [] }),
      ['divine-halberd', 'horsemanship', 'matchless'],
    );
    s = h.play(s, 's1', 'seat-b', 'seat-c', 'seat-d');
    // Seat-b answers with two Shan and takes no damage.
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
    s = h.respond(s, 'b0');
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
    s = h.respond(s, 'b1');
    // Seat-c has only one Shan: it is hit.
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-c');
    s = h.respond(s, 'c0');
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-c');
    s = h.pass(s);
    // Seat-d has none.
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-d');
    s = h.pass(s);
    expect([hp(s, 'seat-b'), hp(s, 'seat-c'), hp(s, 'seat-d')]).toEqual([4, 3, 3]);
  });
});

describe('Reforge', () => {
  const weapon = card('w', 'crossbow');
  const start = (hand: CardInstance[]) => holding(table({ drawPile: pile, 'seat-a:hand': hand }), ['ally-reforge']);

  it('turns a Weapon from the hand into 1 card', () => {
    let s = h.useSkill(start([weapon, card('k', 'peach')]), 'seat-a', 'ally-reforge');
    // Only the Weapon is offered.
    expect(s.pendingSelection).toMatchObject({ seatId: 'seat-a', of: 'cards', min: 1, max: 1, eligibleIds: ['w'] });
    s = h.select(s, 'w');
    expect(ids(s, 'discardPile')).toEqual(['w']);
    expect(handIds(s, 'seat-a').sort()).toEqual(['d0', 'k']);
    expect(used(s, 'ally-reforge').some((e) => e.kind === 'AbilityUsedEvent' && e.outcome === 'recast')).toBe(true);
    expect(s.phase).toBe('Play');
  });

  it('may be used any number of times', () => {
    let s = h.select(h.useSkill(start([weapon, card('w2', 'axe')]), 'seat-a', 'ally-reforge'), 'w');
    s = h.select(h.useSkill(s, 'seat-a', 'ally-reforge'), 'w2');
    expect(ids(s, 'discardPile')).toEqual(['w', 'w2']);
    expect(handIds(s, 'seat-a').sort()).toEqual(['d0', 'd1']);
  });

  it('refuses a non-Weapon', () => {
    // No Weapon in hand: the skill is not offered (an Armor or a worn Weapon does not count).
    const s = holding(table({ drawPile: pile, 'seat-a:hand': [card('k', 'peach'), card('a', 'eight-trigrams')], 'seat-a:equip': [weapon] }), ['ally-reforge']);
    expect(() => h.useSkill(s, 'seat-a', 'ally-reforge')).toThrow('not offered');
    // A selection naming a non-Weapon is refused.
    const open = h.useSkill(start([weapon, card('k', 'peach')]), 'seat-a', 'ally-reforge');
    expect(() => h.select(open, 'k')).toThrow('can’t be picked');
  });

  it('is offered only to its holder, and not outside the Play Phase', () => {
    expect(() => h.useSkill(table({ 'seat-a:hand': [weapon] }), 'seat-a', 'ally-reforge')).toThrow('not offered');
    const outside = holding(table({ 'seat-a:hand': [weapon] }, { phase: 'End' }), ['ally-reforge']);
    expect(() => h.useSkill(outside, 'seat-a', 'ally-reforge')).toThrow('not offered');
    // The skill is what lets a Weapon be reforged: Weapons are not recastable as cards.
    expect(registry.cards.get('crossbow')?.recastable).toBeUndefined();
  });
});
