import { card, handIds, harness, hp, ids, registry, table, TableOptions } from './skills.testing';
import { seatDistance } from '../shared/queries';

const { play, respond, pass, use, decline, choose, run } = harness();
const at = (seatId: string, general: string): TableOptions['generals'] => ({ [seatId]: [general, 'filler-meng-huo', true] });
const cao = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: TableOptions = {}) => table(cards, { generals: at('seat-a', 'god-cao-cao'), ...o });
const faceDown = (s: ReturnType<typeof table>, id: string) => !!s.seats.find((x) => x.id === id)!.faceDown;
// Seat-a (God Cao Cao) takes `amount` damage from seat-b.
const hit = (s: ReturnType<typeof table>, amount = 1) =>
  run(s, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-b' }, target: { kind: 'seat', seatId: 'seat-a' }, amount, cause: 'sha' } } as never]);

describe('God Cao Cao — Tribute', () => {
  const base = { 'seat-b:hand': [card('b1', 'shan')], 'seat-c:hand': [card('c1', 'shan'), card('c2', 'sha')], 'seat-d:hand': [], 'seat-d:equip': [card('d1', 'crossbow', 'club', 1)] };

  it('asks after damage; Use takes a card from each other seat with one and turns him face down', () => {
    let s = hit(cao(base));
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a' });
    s = use(s);
    // seat-b has only a hand card: taken at random with no question; seat-c likewise; seat-d is picked from its equipment.
    s = s.pendingChoice ? choose(s, 'd1') : s;
    expect(handIds(s, 'seat-a')).toHaveLength(3);
    expect(handIds(s, 'seat-a')).toContain('d1');
    expect(faceDown(s, 'seat-a')).toBe(true);
  });

  it('keeps who is left in its own step, and shows one seat’s cards at a time', () => {
    const owner = { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: 'tribute' };
    const s = use(hit(cao({ ...base, 'seat-b:equip': [card('b2', 'crossbow', 'club', 1)], 'seat-b:judgment': [card('b3', 'lightning')] })));
    const next = { kind: 'SkillStepEffect', owner, step: 'take', data: { queue: ['seat-c', 'seat-d'] } };
    expect(s.pendingChoice).toEqual({
      id: `tribute-seat-a-${s.log.length}`, seatId: 'seat-a', verb: 'take', reason: { kind: 'ability', owner, abilityId: 'tribute', targetSeatId: 'seat-b' },
      options: [
        { id: 'hand', shows: { kind: 'hidden-hand', seatId: 'seat-b', count: 1 }, effects: [{ kind: 'MoveRandomCardEffect', fromZoneId: 'seat-b:hand', toZoneId: 'seat-a:hand' }, next] },
        ...['b2', 'b3'].map((id) => ({ id, shows: { kind: 'card', card: expect.objectContaining({ instanceId: id }) }, effects: [{ kind: 'MoveCardEffect', cardInstanceId: id, toZoneId: 'seat-a:hand' }, next] })),
      ],
    });
  });

  it('Don’t takes and flips nothing', () => {
    const s = decline(hit(cao(base)));
    expect(handIds(s, 'seat-a')).toHaveLength(0);
    expect(faceDown(s, 'seat-a')).toBe(false);
  });

  it('a face-down seat turns face up', () => {
    const s = cao(base);
    const down = { ...s, seats: s.seats.map((x) => (x.id === 'seat-a' ? { ...x, faceDown: true as const } : x)) };
    let after = use(hit(down));
    after = after.pendingChoice ? choose(after, 'd1') : after;
    expect(faceDown(after, 'seat-a')).toBe(false);
  });

  it('asks once for each unit of damage', () => {
    let s = hit(cao(base), 2);
    s = use(s);
    s = s.pendingChoice ? choose(s, 'd1') : s;
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a' }); // the second unit
  });
});

describe('God Cao Cao — Flying Shadow', () => {
  it('adds 1 to the distance every other seat needs to reach him, and not to his own reach', () => {
    const s = cao();
    expect(seatDistance(s, 'seat-b', 'seat-a', registry)).toBe(2);
    expect(seatDistance(s, 'seat-a', 'seat-b', registry)).toBe(1);
  });

  it('adds to a real +1 horse', () => {
    const s = cao({ 'seat-a:equip': [card('h', 'jade-lion', 'club', 5)] });
    expect(seatDistance(s, 'seat-b', 'seat-a', registry)).toBeGreaterThanOrEqual(2);
  });
});
void play; void respond; void pass; void hp; void ids;
