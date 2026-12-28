import type { Action, CardInstance, GameState } from 'engine';
import { advanceToDecision } from 'engine';
import { ruleBasedPolicy } from '../rule-based';
import { act, card, ctx, decideWith, picked, table } from '../testing';
import type { Options } from '../testing';

const decide = (s: GameState): Action => decideWith(ruleBasedPolicy, s);

describe('rules/treasures: Jade Seal', () => {
  const seal = card('js', 'jade-seal', 'club', 1);

  it('jade seal: worn in an empty slot, before other equipment', () => {
    const s = table({ 'seat-a:hand': [card('cb', 'crossbow'), seal] });
    expect(decide(s)).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'js' });
  });

  it('jade seal: a second one is not played over a worn one', () => {
    const s = table({ 'seat-a:hand': [card('j2', 'jade-seal')], 'seat-a:equip': [seal] });
    expect(decide(s).kind).toBe('EndPhaseAction');
  });

  it('jade seal: played over a Wooden Ox with no cards under it, not over one with cards', () => {
    const wearing = (under: CardInstance[]) =>
      decide(table({ 'seat-a:hand': [seal], 'seat-a:equip': [card('ox', 'wooden-ox', 'diamond', 5)], 'seat-a:treasure': under }, { treasures: true }));
    expect(wearing([])).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'js' });
    expect(wearing([card('u', 'shan')]).kind).toBe('EndPhaseAction');
  });

  it('jade seal: played from under a Wooden Ox that holds nothing else', () => {
    const s = table({ 'seat-a:equip': [card('ox', 'wooden-ox', 'diamond', 5)], 'seat-a:treasure': [seal] }, { treasures: true });
    expect(decide(s)).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'js' });
  });

  // The Ascertain at the start of the bot's Play Phase; seat-b is Wei like the bot: its ally.
  const asked = (o: Options = {}) =>
    advanceToDecision({ ...table({ 'seat-a:equip': [seal] }, { kingdoms: { 'seat-b': 'Wei' }, ...o }), phase: 'Draw' }, ctx).state;

  it('jade seal: looks at a foe with a hidden General before a weaker foe', () => {
    const s = asked({ hp: { 'seat-c': 1 }, generals: { 'seat-d': ['filler-xu-huang', 'filler-dong-zhuo', false] } });
    expect(picked(decide(s))).toEqual(['seat-d']);
  });

  it('jade seal: looks at a foe before an ally, even one with a hidden General', () => {
    const s = asked();
    const oneHidden: GameState = {
      ...s,
      seats: s.seats.map((x) => (x.id === 'seat-b' ? { ...x, generals: { ...x.generals!, deputy: { ...x.generals!.deputy!, revealed: false } } } : x)),
    };
    expect(picked(decide(oneHidden))).toEqual(['seat-c']);
  });

  it('jade seal: looks at an ally when there is no foe', () => {
    expect(picked(decide(asked({ seats: 3, kingdoms: { 'seat-b': 'Wei', 'seat-c': 'Wei' } })))).toEqual(['seat-b']);
  });
});

describe('rules/treasures: Wooden Ox', () => {
  const ox = card('ox', 'wooden-ox', 'diamond', 5);
  const shans = (n: number) => Array.from({ length: n }, (_, i) => card(`s${i}`, 'shan', 'diamond'));
  // seat-a wears the Ox at 4 HP (hand limit 4); seat-c is Wei like the bot: its ally.
  const wearing = (cards: Record<string, CardInstance[]>, o: Options = {}) =>
    table({ 'seat-a:equip': [ox], ...cards }, { treasures: true, kingdoms: { 'seat-c': 'Wei' }, ...o });
  // Five hand cards; the bot has no play for a spare Wood Armor while it wears a Black Shield.
  const over = (cards: Record<string, CardInstance[]> = {}, o: Options = {}) =>
    wearing({ 'seat-a:equip': [ox, card('bs', 'black-shield')], 'seat-a:hand': [...shans(4), card('wa', 'wood-armor')], ...cards }, o);
  const isUse = (a: Action) => a.kind === 'UseSkillAction' && a.owner.kind === 'equipment' && a.owner.cardInstanceId === 'ox';
  const stored = (cards: Record<string, CardInstance[]>, o: Options = {}) => {
    const asked = act(over(cards, o), decide(over(cards, o)));
    return act(asked, decide(asked));
  };

  it('is worn in an empty slot, and not over a Jade Seal', () => {
    expect(decide(table({ 'seat-a:hand': [ox] }, { treasures: true }))).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'ox' });
    expect(decide(table({ 'seat-a:hand': [ox], 'seat-a:equip': [card('js', 'jade-seal')] }, { treasures: true })).kind).toBe('EndPhaseAction');
  });

  it('over the hand limit, puts its least useful card under it', () => {
    const s = over();
    expect(isUse(decide(s))).toBe(true);
    const asked = act(s, decide(s));
    expect(picked(decide(asked))).toEqual(['wa']);
  });

  it('within the hand limit, does not use it', () => {
    expect(decide(over({ 'seat-a:hand': [...shans(3), card('wa', 'wood-armor')] })).kind).toBe('EndPhaseAction');
  });

  it('plays a better card first', () => {
    expect(decide(over({ 'seat-a:hand': [...shans(4), card('d', 'draw-two')] }))).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'd' });
  });

  it('moves it to the ally with the fewest hand cards, if that is at most 1', () => {
    const three: Options = { seats: 5, kingdoms: { 'seat-c': 'Wei', 'seat-d': 'Wei', 'seat-e': 'Qun' } };
    const hands = { 'seat-c:hand': [card('c1', 'sha')], 'seat-b:hand': [], 'seat-d:hand': [] };
    expect(picked(decide(stored(hands, three)))).toEqual(['seat-d']);
    expect(picked(decide(stored({ 'seat-c:hand': [card('c1', 'sha')] })))).toEqual(['seat-c']);
  });

  it('keeps it when no ally is short of cards, and never moves it to a foe', () => {
    expect(decide(stored({ 'seat-c:hand': [card('c1', 'sha'), card('c2', 'sha')] })).kind).toBe('CancelSelectionAction');
    expect(decide(stored({}, { kingdoms: {} })).kind).toBe('CancelSelectionAction');
  });

  it('plays a Dodge from under it when hit', () => {
    const s = wearing({ 'seat-b:hand': [card('x', 'sha')], 'seat-a:treasure': [card('u', 'shan', 'diamond')] }, { owner: 'seat-b' });
    const hit = act(s, { kind: 'PlayCardAction', seatId: 'seat-b', cardInstanceId: 'x', targets: [{ kind: 'seat', seatId: 'seat-a' }] });
    expect(decide(hit)).toMatchObject({ kind: 'RespondAction', seatId: 'seat-a', cardInstanceId: 'u' });
  });
});
