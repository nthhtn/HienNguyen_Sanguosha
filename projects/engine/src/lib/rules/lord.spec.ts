import type { Action } from '../pipeline/actions';
import type { EngineEvent } from '../pipeline/events';
import { applyEffect } from '../pipeline/effects';
import { resolve } from '../pipeline/resolve';
import { redactStateForSeat } from '../domain/redact';
import type { GameState, Player, Seat } from '../domain/types';
import type { ContentRegistry, GameModeDefinition, GeneralDefinition, SkillDefinition } from '../registry/types';
import { createRng } from '../rng/rng';
import { defaultActionsFor } from './defaultActions';
import { getLegalActions } from './legality';
import { canBecomeLord, lordVersionOf } from './lord';
import { isOfferedAction } from './offered';
import { startWindowOpens } from './phaseSequence';

// 'liege' has a Lord version, 'lord', in the pack 'p'.
const plain = (id: string, extra: Partial<GeneralDefinition> = {}): GeneralDefinition => ({ id, kingdom: 'Shu', maxHp: 4, skills: [], ...extra });
const blocker: SkillDefinition = { id: 'blocker', blocksOtherReveals: true };
// As seat b's turn begins, before anything of it, its Main General is revealed.
const dawn: SkillDefinition = {
  id: 'dawn',
  triggers: [{
    point: 'after:TurnAdvancedEvent',
    condition: (_s, subject) => (subject as { seatId: string }).seatId === 'b',
    effect: () => [{ kind: 'RevealGeneralEffect', seatId: 'b', slot: 'main' }],
  }],
};
const registry: ContentRegistry = {
  cards: new Map(),
  generals: new Map([
    plain('liege'), plain('mate'), plain('other'), plain('blocker', { skills: [blocker] }), plain('dawn', { skills: [dawn] }),
    plain('lord', { lordOf: 'liege', pack: 'p', maxHp: 6 }),
  ].map((g) => [g.id, g])),
};
const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
const ctx = { registry, mode };

interface Options {
  kind?: Player['kind'];
  main?: string;
  shown?: { main?: boolean; deputy?: boolean };
  packs?: string[];
  a?: string;
  faceDown?: boolean;
  hp?: number;
}

// Seat a (all shown) plays; seat b, a bot with both Generals hidden unless told otherwise, is next.
function table({ kind = 'bot', main = 'liege', shown = {}, packs = ['p'], a = 'other', faceDown, hp = 4 }: Options = {}): GameState {
  const seat = (id: string, index: number, generals: Seat['generals']): Seat => ({
    id, index, kingdom: 'Shu', combinedHp: 4, maxCombinedHp: 4, eliminated: false, generals,
    hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` },
  });
  return {
    seats: [
      seat('a', 0, { main: { generalDefinitionId: a, revealed: true }, deputy: { generalDefinitionId: 'other', revealed: true } }),
      { ...seat('b', 1, { main: { generalDefinitionId: main, revealed: !!shown.main }, deputy: { generalDefinitionId: 'mate', revealed: !!shown.deputy } }), combinedHp: hp, ...(faceDown ? { faceDown: true as const } : {}) },
    ],
    players: [{ id: 'pa', seatId: 'a', kind: 'bot', name: 'A' }, { id: 'pb', seatId: 'b', kind, name: 'B' }],
    turn: { turnNumber: 1, ownerSeatId: 'a', extraTurnStack: [] }, phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: [] }, { id: 'discardPile', kind: 'discardPile', cards: [] },
      ...['a', 'b'].flatMap((id) => [{ id: `${id}:hand`, kind: 'hand' as const, ownerSeatId: id, cards: [] }, { id: `${id}:equip`, kind: 'equip' as const, ownerSeatId: id, cards: [] }]),
    ],
    pendingResponse: null, log: [], rng: createRng(1), result: null, generalSelection: null, rules: { addOnPackIds: packs },
  };
}
const act = (s: GameState, action: Action) => resolve(s, action, ctx).state;
const endOf = (s: GameState, seatId = 'a') => act(s, { kind: 'EndPhaseAction', seatId });
const atB = (o?: Options) => endOf(table(o));
const AS_LORD: Action = { kind: 'ConfirmRevealsAction', seatId: 'b', slots: ['main'], asLord: true };
const PLAIN: Action = { kind: 'ConfirmRevealsAction', seatId: 'b', slots: [] };
const b = (s: GameState) => s.seats[1];

describe('lordVersionOf', () => {
  it('finds the General that replaces another, only when its pack is ticked', () => {
    expect(lordVersionOf('liege', registry, ['p'])).toBe('lord');
    expect(lordVersionOf('liege', registry, ['q'])).toBeNull();
    expect(lordVersionOf('liege', registry)).toBeNull();
    expect(lordVersionOf('mate', registry, ['p'])).toBeNull();
    expect(lordVersionOf('lord', registry, ['p'])).toBeNull();
  });
});

describe('the window that offers the Lord', () => {
  it('opens for a bot on its first turn, and offers the plain reveal first', () => {
    const s = atB();
    expect(s.turn).toMatchObject({ ownerSeatId: 'b', startWindow: true });
    expect(getLegalActions(s, 'b', registry)).toEqual([PLAIN, AS_LORD]);
    expect(getLegalActions(s, 'a', registry)).toEqual([]);
    expect(defaultActionsFor(s, getLegalActions(s, 'b', registry), registry)).toEqual([PLAIN]);
  });

  it.each([['liege', 'mate', [PLAIN, AS_LORD]], ['mate', 'liege', [PLAIN]]])('opens for the first seat of the game too, with %s as its Main General', (mainId, deputyId, offered) => {
    const chosen = table();
    const choosing: GameState = {
      ...chosen, phase: 'GeneralSelection', turn: { ...chosen.turn, ownerSeatId: 'b' },
      seats: chosen.seats.map((x) => (x.id === 'b' ? { ...x, generals: null } : x)), generalSelection: { candidates: { b: ['liege', 'mate'] } },
    };
    const s = act(choosing, { kind: 'ChooseGeneralsAction', seatId: 'b', mainId, deputyId });
    expect(s.turn.startWindow).toBe(true);
    expect(getLegalActions(s, 'b', registry)).toEqual(offered);
    expect(act(s, PLAIN).phase).toBe('Play');
  });

  it.each<[string, Options]>([
    ['the pack is not ticked', { packs: [] }],
    ['the Main General is already shown', { shown: { main: true } }],
  ])('stays shut for a bot when %s', (_why, o) => {
    const s = atB(o);
    expect(s.turn.startWindow).toBeUndefined();
    expect(s.phase).toBe('Play');
  });

  it('opens for a bot whose Main General has no Lord version, or whose reveals are blocked, offering the plain reveal alone', () => {
    const s = atB({ main: 'mate' });
    expect(s.turn.startWindow).toBe(true);
    expect(getLegalActions(s, 'b', registry)).toEqual([PLAIN]);
    expect(act(s, PLAIN)).toMatchObject({ phase: 'Play', turn: { ownerSeatId: 'b' } });
    const blocked: GameState = { ...atB(), turn: { ...atB().turn, revealBlocks: [{ key: 'k', seatIds: ['b'] }] } };
    expect(startWindowOpens(blocked, 'b', registry)).toBe(true);
    expect(getLegalActions(blocked, 'b', registry)).toEqual([PLAIN]);
  });

  it('opens for a human as ever, with the plain reveal alone when there is no Lord version', () => {
    expect(getLegalActions(atB({ kind: 'human', main: 'mate' }), 'b', registry)).toEqual([PLAIN]);
    expect(getLegalActions(atB({ kind: 'human', packs: [] }), 'b', registry)).toEqual([PLAIN]);
    expect(getLegalActions(atB({ kind: 'human' }), 'b', registry)).toEqual([PLAIN, AS_LORD]);
  });

  it('gives no second chance: the next turn has no window for a bot, and offers a human the plain reveal alone', () => {
    const bot = endOf(endOf(act(atB(), PLAIN), 'b'));
    expect(bot.turn).toMatchObject({ ownerSeatId: 'b', turnNumber: 4 });
    expect(bot.turn.startWindow).toBeUndefined();
    const human = endOf(endOf(act(atB({ kind: 'human' }), PLAIN), 'b'));
    expect(getLegalActions(human, 'b', registry)).toEqual([PLAIN]);
    expect(() => act(human, AS_LORD)).toThrow(/Lord/);
  });

  it('keeps the chance through a turn lost to turning face up', () => {
    let s = atB({ faceDown: true });
    expect(s.turn.ownerSeatId).toBe('a');
    s = endOf(s);
    expect(s.turn).toMatchObject({ ownerSeatId: 'b', startWindow: true });
    expect(getLegalActions(s, 'b', registry)).toEqual([PLAIN, AS_LORD]);
  });

  it('is gone when a skill shows the Main General as the turn begins', () => {
    const s = atB({ a: 'dawn' });
    expect(b(s).generals!.main).toEqual({ generalDefinitionId: 'liege', revealed: true });
    expect(getLegalActions(s, 'b', registry)).toEqual([PLAIN]);
  });

  it('needs his own turn, and nothing blocking his reveals', () => {
    const s = atB();
    expect(canBecomeLord(s, 'b', registry)).toBe(true);
    expect(canBecomeLord({ ...s, turn: { ...s.turn, ownerSeatId: 'a' } }, 'b', registry)).toBe(false);
    expect(canBecomeLord({ ...s, turn: { ...s.turn, revealBlocks: [{ key: 'k', seatIds: ['b'] }] } }, 'b', registry)).toBe(false);
    // A block that ends with the previous turn does not reach this one.
    expect(atB({ a: 'blocker' }).turn.startWindow).toBe(true);
    expect(startWindowOpens(table(), 'b', registry)).toBe(false);
  });

  it('looks the same to the other seats with and without a Lord version', () => {
    const [withLord, without] = [atB({ kind: 'human' }), atB({ kind: 'human', main: 'mate' })].map((s) => redactStateForSeat(s, 'a'));
    expect(withLord).toEqual(without);
  });
});

describe('asLord', () => {
  it('is not a field a player may fill in', () => {
    const offered = getLegalActions(atB({ kind: 'human', main: 'mate' }), 'b', registry);
    expect(isOfferedAction(AS_LORD, offered)).toBe(false);
    const withLord = getLegalActions(atB(), 'b', registry);
    expect(isOfferedAction(AS_LORD, withLord)).toBe(true);
    expect(isOfferedAction({ ...PLAIN, slots: ['main', 'deputy'], asLord: true } as Action, withLord)).toBe(true);
  });

  it('is refused without the Main General, or when he cannot become the Lord', () => {
    expect(() => act(atB(), { ...PLAIN, asLord: true } as Action)).toThrow(/Lord/);
    expect(() => act(atB(), { ...PLAIN, slots: ['deputy'], asLord: true } as Action)).toThrow(/Lord/);
    expect(() => act(atB({ kind: 'human', main: 'mate' }), AS_LORD)).toThrow(/Lord/);
  });

  it('reveals and replaces in one event, and adds the difference of the two pairs to max HP and HP', () => {
    const s = act(atB({ hp: 2 }), AS_LORD);
    expect(b(s).generals).toEqual({ main: { generalDefinitionId: 'lord', revealed: true, lord: true }, deputy: { generalDefinitionId: 'mate', revealed: false } });
    // 4 + 4 gives 4, 6 + 4 gives 5; the 2 damage stays.
    expect(b(s)).toMatchObject({ maxCombinedHp: 5, combinedHp: 3 });
    expect((s.log as EngineEvent[]).filter((e) => e.kind === 'GeneralRevealedEvent')).toEqual([{ kind: 'GeneralRevealedEvent', seatId: 'b', slot: 'main', lord: true, hpChange: 1 }]);
    expect(s.phase).toBe('Play');
  });

  it('reveals the Main General first when both are ticked', () => {
    const s = act(atB(), { ...PLAIN, slots: ['deputy', 'main'], asLord: true } as Action);
    expect((s.log as EngineEvent[]).flatMap((e) => (e.kind === 'GeneralRevealedEvent' ? [e.slot] : []))).toEqual(['main', 'deputy']);
  });

  it('gives the ordinary General on a plain reveal', () => {
    const s = act(atB(), { ...PLAIN, slots: ['main'] } as Action);
    expect(b(s).generals!.main).toEqual({ generalDefinitionId: 'liege', revealed: true });
  });
});

describe('a Lord on the table', () => {
  const lordly = () => act(atB(), AS_LORD);

  it('cannot be turned face down, while his Deputy General can', () => {
    const s = act(atB(), { ...PLAIN, slots: ['main', 'deputy'], asLord: true } as Action);
    const same = applyEffect(s, { kind: 'HideGeneralEffect', seatId: 'b', slot: 'main' });
    expect(same.state).toBe(s);
    expect(same.events).toEqual([]);
    expect(b(applyEffect(s, { kind: 'HideGeneralEffect', seatId: 'b', slot: 'deputy' }).state).generals!.deputy!.revealed).toBe(false);
  });

  it('is still marked once eliminated', () => {
    const s = applyEffect(lordly(), { kind: 'EliminateSeatEffect', seatId: 'b' }).state;
    expect(b(s).generals!.main).toEqual({ generalDefinitionId: 'lord', revealed: true, lord: true });
  });
});

describe('SetAllegianceEffect', () => {
  const as = (patch: Partial<Seat>) => ({ ...table(), seats: table().seats.map((x) => (x.id === 'b' ? { ...x, ...patch } : x)) });
  const change = (s: GameState, allegiance: 'kingdom' | 'ambitionist') => applyEffect(s, { kind: 'SetAllegianceEffect', seatId: 'b', allegiance });

  it('changes a decided allegiance and logs it', () => {
    const { state, events } = change(as({ allegiance: 'ambitionist' }), 'kingdom');
    expect(b(state).allegiance).toBe('kingdom');
    expect(events).toEqual([{ kind: 'AllegianceChangedEvent', seatId: 'b', allegiance: 'kingdom' }]);
    expect(state.log).toEqual(events);
  });

  it('does nothing for the same allegiance, an undecided seat or one out of play', () => {
    for (const s of [as({ allegiance: 'kingdom' }), as({}), as({ allegiance: 'ambitionist', eliminated: true })]) {
      expect(change(s, 'kingdom')).toEqual({ state: s, events: [] });
    }
  });
});
