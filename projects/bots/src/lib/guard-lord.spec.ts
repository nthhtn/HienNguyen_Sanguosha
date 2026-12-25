import { createGame, getActiveSeatId, getLegalActions, resolve } from 'engine';
import type { CardInstance, GameState, UsedCard } from 'engine';
import { identityMode } from 'content';
import { botViewOf } from './bot-view';
import { guardsLord, massAttackRisksLord, wuxieForLord } from './guard-lord';
import { markDealsReading } from './identity';
import type { BotPolicy } from './policy';
import { ruleBasedPolicy, ruleBasedV7Policy } from './rule-based';
import { card, decideWith, identityTable, registry, seatOf } from './testing';

const hands = (s: GameState, held: Record<string, CardInstance[]>): GameState =>
  ({ ...s, zones: s.zones.map((z) => (z.kind === 'hand' && held[z.ownerSeatId!] ? { ...z, cards: held[z.ownerSeatId!] } : z)) });
const wuxies = (n: number) => Array.from({ length: n }, (_, i) => card(`w${i}`, 'wuxie'));

interface Ask {
  role: string;
  tool: string;
  user: string;
  target?: string;
  wuxies?: number;
  lordHp?: number;
  // The other roles, by letter, and which of those seats are dead.
  roles?: Record<string, string>;
  dead?: string[];
}
// seat-b, holding Wuxie, is asked to cancel `tool` used by `user` on `target` (the Lord, seat-a, by default).
function ask(o: Ask): GameState {
  const s = hands(identityTable(5, { ...o.roles, a: 'lord', b: o.role }, [], o.dead ?? [], { hp: { 'seat-a': o.lordHp ?? 4 } }), { 'seat-b': wuxies(o.wuxies ?? 1) });
  const tool: UsedCard = { as: o.tool, colour: 'black', physical: [] };
  const target = { kind: 'seat' as const, seatId: `seat-${o.target ?? 'a'}` };
  return {
    ...s,
    pendingResponse: {
      id: 'r1', respondingSeatId: 'seat-b', allowedActionKinds: ['RespondAction', 'PassAction'], allowedCardIds: ['wuxie'],
      context: { effect: { kind: 'HealEffect', target, amount: 0 } },
      reason: { kind: 'wuxie', tool, toolUserSeatId: `seat-${o.user}`, target },
    },
  };
}
const cancels = (o: Ask): boolean => {
  const s = ask(o);
  markDealsReading(s);
  const reason = s.pendingResponse!.reason!;
  if (reason.kind !== 'wuxie') throw new Error('not a Wuxie window');
  return wuxieForLord(s, seatOf(s, 'b'), reason);
};

describe('wuxieForLord', () => {
  it.each(['duel', 'blaze', 'capture', 'starvation', 'lightning', 'barbarians', 'hail-of-arrows'])('a Loyalist cancels %s on the Lord', (tool) => {
    expect(cancels({ role: 'loyalist', tool, user: 'c' })).toBe(true);
  });

  it.each(['steal', 'break'])('a Loyalist cancels %s only with a second Wuxie', (tool) => {
    expect(cancels({ role: 'loyalist', tool, user: 'c' })).toBe(false);
    expect(cancels({ role: 'loyalist', tool, user: 'c', wuxies: 2 })).toBe(true);
  });

  it.each(['draw-two', 'peach-garden', 'harvest'])('never cancels %s, which helps him', (tool) => {
    expect(cancels({ role: 'loyalist', tool, user: 'c', wuxies: 2 })).toBe(false);
  });

  it('the Traitor protects the Lord while he needs him, not in the final duel', () => {
    expect(cancels({ role: 'traitor', tool: 'duel', user: 'c' })).toBe(true);
    expect(cancels({ role: 'traitor', tool: 'duel', user: 'c', roles: { c: 'rebel', d: 'rebel', e: 'loyalist' }, dead: ['c', 'd', 'e'] })).toBe(false);
  });

  it('a Rebel never does', () => {
    expect(cancels({ role: 'rebel', tool: 'duel', user: 'c' })).toBe(false);
  });

  // The engine names the judged seat as the user of its own delayed Tools.
  it.each(['capture', 'starvation', 'lightning'])('cancels %s when it is judged on the Lord', (tool) => {
    expect(cancels({ role: 'loyalist', tool, user: 'a' })).toBe(true);
  });

  it("cancels an ally's mass attack only when the Lord is at 1 HP", () => {
    // The Traitor's only ally is the Lord, so the ally who plays it here is the bot itself.
    expect(cancels({ role: 'loyalist', tool: 'barbarians', user: 'b', lordHp: 2 })).toBe(false);
    expect(cancels({ role: 'loyalist', tool: 'barbarians', user: 'b', lordHp: 1 })).toBe(true);
    expect(cancels({ role: 'loyalist', tool: 'duel', user: 'b', lordHp: 1 })).toBe(false);
  });

  it('leaves a Tool on any other seat alone', () => {
    expect(cancels({ role: 'loyalist', tool: 'duel', user: 'c', target: 'd' })).toBe(false);
  });
});

describe('guardsLord', () => {
  it('is nobody on a view read the old way', () => {
    const s = identityTable(5, { a: 'lord', b: 'loyalist' });
    expect(guardsLord(s, seatOf(s, 'b'))).toBeUndefined();
    markDealsReading(s);
    expect(guardsLord(s, seatOf(s, 'b'))?.id).toBe('seat-a');
    expect(guardsLord(s, seatOf(s, 'a'))).toBeUndefined();
  });
});

describe('massAttackRisksLord', () => {
  const risks = (role: string, hp: number) => {
    const s = identityTable(5, { a: 'lord', b: role }, [], [], { hp: { 'seat-a': hp } });
    markDealsReading(s);
    return massAttackRisksLord(s, seatOf(s, 'b'));
  };
  it('is true for a guard of a Lord at 1 HP only', () => {
    expect([risks('loyalist', 1), risks('traitor', 1), risks('loyalist', 2), risks('rebel', 1)]).toEqual([true, true, false, false]);
  });
});

describe('the rule-based bot protects the Lord', () => {
  it("a Loyalist cancels Capture in the Lord's real Judgment Phase", () => {
    const ctx = { registry, mode: identityMode };
    const move = (s: GameState, policy: BotPolicy): GameState => {
      const seatId = getActiveSeatId(s)!;
      return resolve(s, policy.decide(botViewOf(s, seatId), seatId, getLegalActions(s, seatId, registry), registry, null).action, ctx).state;
    };
    let s = createGame(identityMode, registry, ['seat-0', 'seat-1', 'seat-2', 'seat-3', 'seat-4'], 1);
    while (s.phase === 'GeneralSelection') s = move(s, ruleBasedV7Policy);
    const lord = s.seats.find((x) => x.role === 'lord')!;
    const loyalist = s.seats.find((x) => x.role === 'loyalist')!;
    const before = s.seats[(lord.index + 4) % 5];
    // The seat before the Lord ends its turn: nobody holds a card but the Loyalist's Wuxie, and the Lord holds a Capture.
    s = {
      ...s,
      turn: { ...s.turn, ownerSeatId: before.id },
      phase: 'Play',
      pendingChoice: undefined, pendingSelection: undefined, pendingResponse: null,
      zones: s.zones.map((z) => (z.kind === 'hand' ? { ...z, cards: z.ownerSeatId === loyalist.id ? [card('w0', 'wuxie')] : [] } : z.id === lord.judgment.zoneId ? { ...z, cards: [card('c1', 'capture')] } : z)),
    };
    const asked = () => s.pendingResponse?.reason?.kind === 'wuxie' && s.pendingResponse.respondingSeatId === loyalist.id;
    for (let n = 0; n < 40 && !asked(); n++) s = move(s, ruleBasedV7Policy);
    expect(asked()).toBe(true);
    expect(s.pendingResponse!.reason).toMatchObject({ tool: { as: 'capture' }, toolUserSeatId: lord.id });
    expect(ruleBasedPolicy.decide(botViewOf(s, loyalist.id), loyalist.id, getLegalActions(s, loyalist.id, registry), registry, null).action).toMatchObject({ kind: 'RespondAction', cardInstanceId: 'w0' });
  });

  it('a Loyalist answers a Duel on the Lord with its Wuxie, where v7 passed', () => {
    expect(decideWith(ruleBasedPolicy, ask({ role: 'loyalist', tool: 'duel', user: 'c' }))).toMatchObject({ kind: 'RespondAction', cardInstanceId: 'w0' });
    expect(decideWith(ruleBasedV7Policy, ask({ role: 'loyalist', tool: 'duel', user: 'c' })).kind).toBe('PassAction');
  });

  it('it still answers a Duel on itself', () => {
    expect(decideWith(ruleBasedPolicy, ask({ role: 'loyalist', tool: 'duel', user: 'c', target: 'b' })).kind).toBe('RespondAction');
  });

  it.each(['loyalist', 'traitor'])('a %s keeps Barbarians while the Lord is at 1 HP', (role) => {
    const at = (hp: number) =>
      hands(identityTable(5, { a: 'lord', b: role }, [], [], { owner: 'seat-b', hp: { 'seat-a': hp } }), { 'seat-b': [card('m1', 'barbarians')] });
    expect(decideWith(ruleBasedPolicy, at(2))).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 'm1' });
    expect(decideWith(ruleBasedPolicy, at(1)).kind).toBe('EndPhaseAction');
  });
});
