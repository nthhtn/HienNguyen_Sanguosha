import { roleActs } from './role-evidence';
import type { ActKind } from './role-evidence';
import { card, damage, play } from './testing';

const act = (actor: string, target: string, kind: ActKind) => ({ actorId: `seat-${actor}`, targetId: `seat-${target}`, kind });

describe('roleActs', () => {
  it.each(['sha', 'fire-attack', 'lightning-attack', 'duel', 'blaze', 'steal', 'break', 'capture', 'starvation'])('%s at a chosen seat is hostile', (as) => {
    expect(roleActs([play('c', as, ['a'])])).toEqual([act('c', 'a', 'hostile')]);
  });

  it('a Sha at two seats is two acts', () => {
    expect(roleActs([play('c', 'sha', ['a', 'b'])])).toEqual([act('c', 'a', 'hostile'), act('c', 'b', 'hostile')]);
  });

  it('Coerce counts against the victim, its second target', () => {
    expect(roleActs([play('c', 'coerce', ['b', 'a'])])).toEqual([act('c', 'a', 'hostile')]);
  });

  it.each(['barbarians', 'hail-of-arrows', 'lightning'])('%s is no evidence', (as) => {
    expect(roleActs([play('c', as, ['a'])])).toEqual([]);
  });

  it('a card played in a response is not an attack', () => {
    expect(roleActs([play('c', 'sha', ['a'], { inResponseTo: { seatId: 'seat-b' } })])).toEqual([]);
  });

  it('damage from a skill is hostile; from a card, to oneself or of 0 it is nothing', () => {
    expect(roleActs([damage('c', 'a')])).toEqual([act('c', 'a', 'hostile')]);
    expect(roleActs([damage('c', 'a', { card: { as: 'duel', colour: 'red', physical: [] } })])).toEqual([]);
    expect(roleActs([damage('c', 'c')])).toEqual([]);
    expect(roleActs([damage('c', 'a', undefined, 0)])).toEqual([]);
  });

  it('a Peach on another seat, or for a dying one, is help; for oneself it is nothing', () => {
    expect(roleActs([play('c', 'peach', ['a'])])).toEqual([act('c', 'a', 'help')]);
    expect(roleActs([play('c', 'peach', [], { inResponseTo: { dyingSeatId: 'seat-a' } })])).toEqual([act('c', 'a', 'help')]);
    expect(roleActs([play('c', 'peach', [], { inResponseTo: { dyingSeatId: 'seat-c' } })])).toEqual([]);
  });

  it('a dying Peach that also names its target counts once', () => {
    expect(roleActs([play('c', 'peach', ['a'], { inResponseTo: { dyingSeatId: 'seat-a' } })])).toEqual([act('c', 'a', 'help')]);
  });

  describe('a Wuxie', () => {
    const tool = (as: string) => play('d', as, ['a'], { physical: [card('t1', as)] });
    const wuxie = play('c', 'wuxie', [], { inResponseTo: { seatId: 'seat-d', cardInstanceId: 't1', targetSeatId: 'seat-a' } });

    it('on a harmful Tool helps its target', () => {
      expect(roleActs([tool('barbarians'), wuxie])).toEqual([act('c', 'a', 'help')]);
    });

    it('on a helpful Tool is hostile to its target', () => {
      expect(roleActs([tool('draw-two'), wuxie]).at(-1)).toEqual(act('c', 'a', 'hostile'));
    });

    it('is no evidence when its Tool is unknown, has no card, or is another Wuxie', () => {
      expect(roleActs([play('c', 'wuxie', [], { inResponseTo: { cardInstanceId: 'gone', targetSeatId: 'seat-a' } })])).toEqual([]);
      expect(roleActs([play('c', 'wuxie', [], { inResponseTo: { targetSeatId: 'seat-a' } })])).toEqual([]);
      expect(roleActs([play('c', 'wuxie', [], { inResponseTo: { seatId: 'seat-d', counters: true } })])).toEqual([]);
    });

    it('reads a reused card from its latest play', () => {
      expect(roleActs([tool('duel'), tool('draw-two'), wuxie]).at(-1)).toEqual(act('c', 'a', 'hostile'));
    });
  });
});
