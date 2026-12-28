import { createRng, getLegalActions, resolve } from 'engine';
import type { GameState } from 'engine';
import { botViewOf } from './bot-view';
import { isAlly } from './helpers';
import { policyById, policyIds } from './policies';
import { pickRandomAction } from './random';
import { ctx, registry, table } from './testing';

const AS_LORD = { kind: 'ConfirmRevealsAction', seatId: 'seat-b', slots: ['main'], asLord: true };

beforeAll(() => {
  registry.generals.set('t-liege', { id: 't-liege', kingdom: 'Shu', maxHp: 4, skills: [] });
  registry.generals.set('t-lord', { id: 't-lord', kingdom: 'Shu', maxHp: 4, skills: [], lordOf: 't-liege', pack: 'formation' });
});

// seat-b's first turn has just begun, its Generals face down.
const window = (addOnPackIds = ['formation']): GameState => {
  const s = table({}, { generals: { 'seat-b': ['t-liege', 'filler-pang-tong', false] } });
  return resolve({ ...s, rules: { addOnPackIds } }, { kind: 'EndPhaseAction', seatId: 'seat-a' }, ctx).state;
};

describe('bots and the Lord', () => {
  it('every rule-based bot becomes the Lord when offered', () => {
    const s = window();
    for (const id of policyIds()) {
      expect(policyById(id).decide(botViewOf(s, 'seat-b'), 'seat-b', getLegalActions(s, 'seat-b', registry), registry, null).action).toEqual(AS_LORD);
    }
  });

  it('the random bot too, whatever its seed', () => {
    for (let seed = 1; seed <= 10; seed++) expect(pickRandomAction(window(), createRng(seed), registry).action).toEqual(AS_LORD);
  });

  it('waits in no window without the pack', () => {
    expect(window([]).turn.startWindow).toBeUndefined();
  });
});

describe('isAlly and a Lord', () => {
  // seat-a, not decided yet, is Shu like seats b to d, who fill the Kingdom of an 8-seat table with seat-e; seat-b is its Lord or not.
  const view = (lord: boolean, eliminated = false): GameState => {
    const ids = ['seat-a', 'seat-b', 'seat-c', 'seat-d', 'seat-e'];
    const s = table({}, { seats: 8, kingdoms: Object.fromEntries(ids.map((id) => [id, 'Shu' as const])), generals: { 'seat-a': ['t-liege', 'filler-pang-tong', false] } });
    return {
      ...s,
      seats: s.seats.map((x) =>
        x.id === 'seat-a' ? x : { ...x, allegiance: 'kingdom' as const, ...(lord && x.id === 'seat-b' ? { eliminated, generals: { ...x.generals!, main: { ...x.generals!.main, lord: true as const } } } : {}) }
      ),
    };
  };
  const ally = (s: GameState) => isAlly(s.seats[0], s.seats[2], botViewOf(s, 'seat-a'));

  it('a full Kingdom has room for the bot while its Lord lives only', () => {
    expect(ally(view(false))).toBe(false);
    expect(ally(view(true))).toBe(true);
    expect(ally(view(true, true))).toBe(false);
  });

  it('a Kingdom below its cap has none once its Lord is dead', () => {
    const small = (s: GameState): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === 'seat-d' || x.id === 'seat-e' ? { ...x, kingdom: 'Wu' as const } : x)) });
    expect(ally(small(view(false)))).toBe(true);
    expect(ally(small(view(true, true)))).toBe(false);
  });
});
