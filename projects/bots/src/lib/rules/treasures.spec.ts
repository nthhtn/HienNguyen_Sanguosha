import type { Action, GameState } from 'engine';
import { advanceToDecision } from 'engine';
import { ruleBasedPolicy } from '../rule-based';
import { card, ctx, decideWith, picked, table } from '../testing';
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
