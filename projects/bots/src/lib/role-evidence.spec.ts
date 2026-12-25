import { roleActs } from './role-evidence';
import type { ActKind } from './role-evidence';
import { getLegalActions } from 'engine';
import type { CardPlayedEvent, EngineEvent, GameState } from 'engine';
import { act as resolveAct, card, damage, play, registry, table } from './testing';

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

  it("Sow Discord's forced Duel is no evidence: its player did not choose it", () => {
    const duel = play('c', 'duel', ['a']) as CardPlayedEvent;
    expect(roleActs([{ ...duel, card: { ...duel.card, noWuxie: true } } as CardPlayedEvent])).toEqual([]);
  });

  describe('Steal and Break on a seat with a delayed Tool, through the engine', () => {
    // seat-a uses `tool` on seat-b, which holds a Capture and one hand card, and takes the card in `zone`.
    const taking = (tool: string, zone: 'judgment' | 'hand') => {
      const base = table({ 'seat-a:hand': [card('t1', tool)], 'seat-b:hand': [card('h1', 'sha')] });
      let s: GameState = { ...base, zones: base.zones.map((z) => (z.id === 'seat-b:judgment' ? { ...z, cards: [card('c1', 'capture')] } : z)) };
      const pick = (match: (a: ReturnType<typeof getLegalActions>[number]) => boolean) => {
        s = resolveAct(s, getLegalActions(s, 'seat-a', registry).find(match)!);
      };
      pick((a) => a.kind === 'PlayCardAction' && a.targets.some((t) => t.kind === 'seat' && t.seatId === 'seat-b'));
      const option = s.pendingChoice!.options.find((o) => (zone === 'judgment' ? o.shows.kind === 'card' && o.shows.card.instanceId === 'c1' : o.shows.kind === 'hidden-hand'))!;
      pick((a) => a.kind === 'ChooseOptionAction' && a.optionId === option.id);
      return roleActs(s.log!, new Set(s.seats.map((x) => x.judgment.zoneId)));
    };
    it.each(['steal', 'break'])('%s that takes the delayed Tool frees its target: help', (tool) => {
      expect(taking(tool, 'judgment')).toEqual([act('a', 'b', 'help')]);
    });
    it.each(['steal', 'break'])('%s that takes a hand card is hostile', (tool) => {
      expect(taking(tool, 'hand')).toEqual([act('a', 'b', 'hostile')]);
    });
  });

  it('a delayed Tool leaving after its judgment does not turn an earlier Break into help', () => {
    const log = [play('c', 'break', ['a']), { kind: 'PhaseChangedEvent', seatId: 'seat-a', phase: 'Judgment' } as EngineEvent, { kind: 'CardMovedEvent', cardInstanceId: 'c1', fromZoneId: 'seat-a:judgment', toZoneId: 'discardPile' } as EngineEvent];
    expect(roleActs(log, new Set(['seat-a:judgment']))).toEqual([act('c', 'a', 'hostile')]);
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
