import type { GameState, PendingChoice, PendingSelection, Seat } from 'engine';
import { isAlly } from './helpers';
import { HOLD_FIRE } from './helpers';
import { isLandlordView, landlordAlly } from './landlord';
import { tableRankFor } from './table-rank';
import { act, asking, card, decide, general, picked, registry, table } from './testing';

const rank = tableRankFor(registry);

// seat-a is the Landlord, seat-b to seat-d the Peasants (seat-d dead when `deadD`).
function game(o: { hp?: Record<string, number>; hand?: ReturnType<typeof card>[]; judgment?: ReturnType<typeof card>[]; deadD?: boolean } = {}): GameState {
  const s = table({ 'seat-a:hand': o.hand ?? [] }, { hp: o.hp, seats: 4 });
  const roles: Record<string, string> = { 'seat-a': 'landlord', 'seat-b': 'peasant', 'seat-c': 'peasant', 'seat-d': 'peasant' };
  const seats = s.seats.map((x): Seat => ({ ...x, role: roles[x.id], roleRevealed: true as const, ...(o.deadD && x.id === 'seat-d' ? { eliminated: true } : {}) }));
  const zones = s.zones.map((z) => (z.id === 'seat-a:judgment' ? { ...z, cards: o.judgment ?? [] } : z));
  return { ...s, seats, zones };
}
const at = (s: GameState, id: string): Seat => s.seats.find((x) => x.id === id)!;

describe('Landlord allies', () => {
  it('knows the two roles', () => {
    const s = game();
    expect(isLandlordView(s, at(s, 'seat-a'))).toBe(true);
    expect(isLandlordView(s, { ...at(s, 'seat-a'), role: 'rebel' })).toBe(false);
  });

  it('a Peasant is allied to the other living Peasant, not the Landlord', () => {
    const s = game({ deadD: true });
    expect(isAlly(at(s, 'seat-b'), at(s, 'seat-c'), s)).toBe(true);
    expect(isAlly(at(s, 'seat-b'), at(s, 'seat-a'), s)).toBe(false);
    expect(isAlly(at(s, 'seat-b'), at(s, 'seat-d'), s)).toBe(false);
    expect(landlordAlly(at(s, 'seat-b'), at(s, 'seat-b'))).toBe(false);
  });

  it('the Landlord has no allies', () => {
    const s = game();
    for (const id of ['seat-b', 'seat-c']) expect(isAlly(at(s, 'seat-a'), at(s, id), s)).toBe(false);
  });
});

describe('Landlord target ranking', () => {
  it('a Peasant never scores an ally above the Landlord', () => {
    const s = game();
    expect(rank(s, at(s, 'seat-b'), at(s, 'seat-c'))).toBe(HOLD_FIRE);
    expect(rank(s, at(s, 'seat-b'), at(s, 'seat-a'))).toBeGreaterThan(rank(s, at(s, 'seat-b'), at(s, 'seat-c')));
  });

  it('the Landlord ranks a Peasant above holding fire', () => {
    const s = game();
    expect(rank(s, at(s, 'seat-a'), at(s, 'seat-b'))).toBeGreaterThan(HOLD_FIRE);
  });
});

describe('the Peasant reward', () => {
  const reward = (s: GameState): GameState => {
    const choice: PendingChoice = {
      id: 'r', seatId: 'seat-a', verb: 'pick', reason: { kind: 'peasant-reward' },
      options: [
        { id: 'draw', shows: { kind: 'label', text: 'Draw 2 Cards' }, effects: [] },
        { id: 'recover', shows: { kind: 'label', text: 'Recover 1 HP' }, effects: [] },
      ],
    };
    return { ...s, pendingChoice: choice };
  };
  it.each([[1, 'recover'], [2, 'recover'], [3, 'draw'], [4, 'draw']])('at %i HP picks %s', (hp, want) => {
    expect(picked(decide(reward(game({ hp: { 'seat-a': hp } }))))).toBe(want);
  });
});

describe('Soar', () => {
  const junk = [card('h1', 'sha'), card('h2', 'sha', 'heart'), card('h3', 'shan')];
  const soarAsk = (s: GameState) => asking(s, 'soar');
  it('is used holding Indulgence with 3 hand cards', () => {
    expect(picked(decide(soarAsk(game({ hand: junk, judgment: [card('j1', 'capture')] }))))).toBe('use');
  });
  it('is used holding Lightning', () => {
    expect(picked(decide(soarAsk(game({ hand: junk, judgment: [card('j1', 'lightning')] }))))).toBe('use');
  });
  it('is declined with only Peach and Shan to pay', () => {
    const hand = [card('h1', 'peach'), card('h2', 'shan'), card('h3', 'peach')];
    expect(picked(decide(soarAsk(game({ hand, judgment: [card('j1', 'capture')] }))))).toBe('decline');
  });
  it('is declined with fewer than 3 hand cards', () => {
    expect(picked(decide(soarAsk(game({ hand: junk.slice(0, 2), judgment: [card('j1', 'lightning')] }))))).toBe('decline');
  });
  it('is declined with an empty judgment area', () => {
    expect(picked(decide(soarAsk(game({ hand: junk }))))).toBe('decline');
  });

  it('pays its two least useful cards', () => {
    const hand = [card('h1', 'peach'), card('h2', 'sha'), card('h3', 'shan'), card('h4', 'wuxie')];
    const sel: PendingSelection = {
      id: 'sel', seatId: 'seat-a', reason: { kind: 'ability', owner: general('seat-a', 'soar'), abilityId: 'soar' }, of: 'cards',
      eligibleIds: hand.map((c) => c.instanceId), min: 2, max: 2, then: { kind: 'skill-step', step: { kind: 'SkillStepEffect', owner: general('seat-a', 'soar'), step: 'paid', data: {} } }, onCancel: [],
    };
    const s = { ...game({ hand }), pendingSelection: sel };
    const ids = picked(decide(s)) as string[];
    expect([...ids].sort()).toEqual(['h2', 'h4']);
    expect(() => act(s, decide(s))).not.toThrow();
  });

  it('discards Lightning before Indulgence before other delayed Tools', () => {
    const cards = [card('j1', 'starvation'), card('j2', 'capture'), card('j3', 'lightning')];
    const choice: PendingChoice = {
      id: 'c', seatId: 'seat-a', verb: 'discard', reason: { kind: 'ability', owner: general('seat-a', 'soar'), abilityId: 'soar' },
      options: cards.map((c) => ({ id: c.instanceId, shows: { kind: 'card' as const, card: c }, effects: [] })),
    };
    const s = { ...game(), pendingChoice: choice };
    expect(picked(decide(s))).toBe('j3');
    const without = { ...s, pendingChoice: { ...choice, options: choice.options.slice(0, 2) } };
    expect(picked(decide(without))).toBe('j2');
  });

  it('is used holding Starvation, and discards it before an unknown card', () => {
    expect(picked(decide(soarAsk(game({ hand: junk, judgment: [card('j1', 'starvation')] }))))).toBe('use');
    const cards = [card('j1', 'wuxie'), card('j2', 'starvation')];
    const choice: PendingChoice = {
      id: 'c', seatId: 'seat-a', verb: 'discard', reason: { kind: 'ability', owner: general('seat-a', 'soar'), abilityId: 'soar' },
      options: cards.map((c) => ({ id: c.instanceId, shows: { kind: 'card' as const, card: c }, effects: [] })),
    };
    expect(picked(decide({ ...game(), pendingChoice: choice }))).toBe('j2');
  });
});
