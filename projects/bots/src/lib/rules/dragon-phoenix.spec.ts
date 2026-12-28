import type { GameState } from 'engine';
import { isEquipUpgrade } from '../card-play';
import { ruleBasedPolicy } from '../rule-based';
import { act, card, decideWith, picked, registry, table } from '../testing';

const decide = (s: GameState) => decideWith(ruleBasedPolicy, s);

describe('bots: Dragon Phoenix', () => {
  // seat-a (Wei) wears it and has used a Sha at `target`; seat-b is of its Kingdom, seat-c is a foe.
  const shaAt = (target: string) =>
    act(
      table(
        {
          'seat-a:hand': [card('s', 'sha')], 'seat-a:equip': [card('dp', 'dragon-phoenix', 'spade', 2)],
          'seat-b:hand': [card('b1', 'peach', 'heart')], 'seat-c:hand': [card('c1', 'peach', 'heart'), card('c2', 'steal'), card('c3', 'shan', 'diamond')],
        },
        { kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Wu' } },
      ),
      { kind: 'PlayCardAction', seatId: 'seat-a', cardInstanceId: 's', targets: [{ kind: 'seat', seatId: target }] },
    );

  it('makes a foe discard, never an ally', () => {
    expect(picked(decide(shaAt('seat-c')))).toEqual('use');
    expect(picked(decide(shaAt('seat-b')))).toEqual('decline');
  });

  it('the target gives up its least useful card', () => {
    const asked = shaAt('seat-c');
    const s = act(asked, decide(asked));
    expect(s.pendingSelection).toMatchObject({ seatId: 'seat-c' });
    expect(picked(decide(s))).toEqual(['c2']);
  });

  it('is worth a weapon of range 3: worn over one of range 2, not over one of 3 or Crossbow', () => {
    expect(isEquipUpgrade(registry, 'dragon-phoenix', ['gender-swords'])).toBe(true);
    expect(isEquipUpgrade(registry, 'dragon-phoenix', ['axe'])).toBe(false);
    expect(isEquipUpgrade(registry, 'dragon-phoenix', ['crossbow'])).toBe(false);
    expect(isEquipUpgrade(registry, 'gender-swords', ['dragon-phoenix'])).toBe(false);
    expect(isEquipUpgrade(registry, 'sky-scorcher', ['dragon-phoenix'])).toBe(true);
  });
});
