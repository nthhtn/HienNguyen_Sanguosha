import { createGame, getActingSeatIds, getLegalActions, resolve } from 'engine';
import type { Action, GameState } from 'engine';
import { identityMode } from 'content';
import { GENERAL_VALUES, KINGDOM_WARS_TABLE, pairScore } from './general-values';
import { MAX_BOT_ACTIONS_PER_TURN } from './policy';
import type { BotTurnMemory } from './policy';
import { ruleBasedPolicy } from './rule-based';
import { botViewOf } from './bot-view';
import { card, registry } from './testing';

const ctx = { registry, mode: identityMode };
const seatIds = ['seat-0', 'seat-1', 'seat-2', 'seat-3', 'seat-4'];
const lordOf = (s: GameState) => s.seats.find((x) => x.role === 'lord')!.id;

// What ruleBasedPolicy does for `seatId` in `s`, from its redacted view.
const decideFor = (s: GameState, seatId: string, memory: BotTurnMemory | null = null) =>
  ruleBasedPolicy.decide(botViewOf(s, seatId), seatId, getLegalActions(s, seatId, registry), registry, memory);
const step = (s: GameState, a: Action) => resolve(s, a, ctx).state;

// The game once every seat has chosen its General, each bot choosing by the policy.
function afterSelection(seed: number): GameState {
  let s = createGame(identityMode, registry, seatIds, seed);
  while (s.phase === 'GeneralSelection') {
    const seatId = getActingSeatIds(s)[0];
    s = step(s, decideFor(s, seatId).action);
  }
  return s;
}
// The same game with the given roles, in the Play Phase of the Lord's turn, hands emptied then given `hands`.
function withRoles(s: GameState, roles: Record<string, string>, hands: Record<string, ReturnType<typeof card>[]> = {}): GameState {
  return {
    ...s,
    seats: s.seats.map((x) => ({ ...x, role: roles[x.id] ?? x.role })),
    zones: s.zones.map((z) => (z.kind === 'hand' ? { ...z, cards: hands[z.ownerSeatId!] ?? [] } : z)),
  };
}

describe('the rule-based bot in Identity', () => {
  it("the Lord's bot chooses first and picks the highest-valued candidate", () => {
    const s = createGame(identityMode, registry, seatIds, 3);
    const lord = lordOf(s);
    expect(getActingSeatIds(s)).toEqual([lord]);
    const legal = getLegalActions(s, lord, registry);
    type Choose = Extract<Action, { kind: 'ChooseGeneralsAction' }>;
    const choices = legal.filter((a): a is Choose => a.kind === 'ChooseGeneralsAction');
    expect(choices.length).toBeGreaterThan(1);
    const action = decideFor(s, lord).action;
    expect(action.kind).toBe('ChooseGeneralsAction');
    if (action.kind !== 'ChooseGeneralsAction') return;
    expect(action.deputyId).toBeUndefined();
    // The Lord has 11 candidates, so the policy's own General values (not Max HP alone) decide the best.
    const score = (c: Choose) => pairScore({ identity: GENERAL_VALUES, kingdomWars: KINGDOM_WARS_TABLE }, registry, c);
    expect(score(action)).toBe(Math.max(...choices.map(score)));
  });

  it('the engine gives a non-Lord seat nothing to decide until the Lord has chosen', () => {
    const s = createGame(identityMode, registry, seatIds, 3);
    const lord = lordOf(s);
    const others = seatIds.filter((id) => id !== lord);
    expect(getActingSeatIds(s)).toEqual([lord]);
    for (const id of others) expect(getLegalActions(s, id, registry)).toEqual([]);
    const after = step(s, decideFor(s, lord).action);
    expect(getActingSeatIds(after).sort()).toEqual(others.slice().sort());
    for (const id of others) expect(getLegalActions(after, id, registry).length).toBeGreaterThan(0);
  });

  it('a bot whose every target is HOLD_FIRE still ends its turn', () => {
    const base = afterSelection(5);
    const lord = lordOf(base);
    // Nobody has hit the Lord or been seen helping, so every other seat reads as unknown (HOLD_FIRE), and the Lord holds Sha.
    const others = base.seats.filter((x) => x.id !== lord).map((x) => x.id);
    const roles = Object.fromEntries([[lord, 'lord'], [others[0], 'loyalist'], [others[1], 'loyalist'], [others[2], 'rebel'], [others[3], 'traitor']]);
    let s = withRoles(base, roles, { [lord]: [card('s1', 'sha'), card('s2', 'sha')] });
    s = { ...s, turn: { ...s.turn, ownerSeatId: lord }, phase: 'Play' };
    const startOwner = s.turn.ownerSeatId;
    let memory: BotTurnMemory | null = null;
    let actions = 0;
    while (s.turn.ownerSeatId === startOwner && !s.result) {
      const seatId = getActingSeatIds(s)[0];
      expect(seatId).toBeDefined();
      const legal = getLegalActions(s, seatId, registry);
      const decision = decideFor(s, seatId, seatId === lord ? memory : null);
      expect(legal).toContainEqual(decision.action);
      if (seatId === lord) memory = decision.memory;
      expect(decision.action.kind).not.toBe('PlayCardAction');
      s = step(s, decision.action);
      actions++;
      expect(actions).toBeLessThanOrEqual(MAX_BOT_ACTIONS_PER_TURN * 3);
    }
    expect(s.turn.ownerSeatId).not.toBe(startOwner);
  });

  describe('a dying Lord', () => {
    // Seat `rescuer` holds a Peach and is asked whether to save the Lord (at 0 HP), the others living.
    function dyingLord(rescuerRole: string, dead = 0): { s: GameState; rescuer: string } {
      const base = afterSelection(5);
      const lord = lordOf(base);
      const [rescuer, ...rest] = base.seats.filter((x) => x.id !== lord).map((x) => x.id);
      const roles: Record<string, string> = { [lord]: 'lord', [rescuer]: rescuerRole, [rest[0]]: 'rebel', [rest[1]]: 'rebel', [rest[2]]: 'traitor' };
      if (rescuerRole === 'traitor') roles[rest[2]] = 'loyalist';
      const s = withRoles(base, roles, { [rescuer]: [card('p1', 'peach')] });
      return {
        rescuer,
        s: {
          ...s,
          seats: s.seats.map((x) => (x.id === lord ? { ...x, combinedHp: 0 } : [...rest].reverse().slice(0, dead).includes(x.id) ? { ...x, eliminated: true, roleRevealed: true as const } : x)),
          pendingResponse: { id: `dying-${lord}-0`, respondingSeatId: rescuer, allowedActionKinds: ['RespondAction', 'PassAction'], allowedCardIds: ['peach'], reason: { kind: 'dying', seatId: lord }, context: { effect: { kind: 'DyingEffect', seatId: lord, order: [rescuer], rescueCardIds: { any: ['peach'], self: [] }, entering: false } } },
        } as GameState,
      };
    }

    it('a Loyalist bot plays Peach on it', () => {
      const { s, rescuer } = dyingLord('loyalist');
      expect(decideFor(s, rescuer).action).toMatchObject({ kind: 'RespondAction', cardInstanceId: 'p1' });
    });
    it('a Rebel bot does not', () => {
      const { s, rescuer } = dyingLord('rebel');
      expect(getLegalActions(s, rescuer, registry).some((a) => a.kind === 'RespondAction')).toBe(true);
      expect(decideFor(s, rescuer).action.kind).toBe('PassAction');
    });
    it('a Traitor bot rescues it while 2 or more other seats live', () => {
      const { s, rescuer } = dyingLord('traitor');
      expect(decideFor(s, rescuer).action).toMatchObject({ kind: 'RespondAction', cardInstanceId: 'p1' });
    });
    it('a Traitor bot rescues it with three seats alive (Lord, Traitor, one other)', () => {
      const { s, rescuer } = dyingLord('traitor', 2);
      expect(s.seats.filter((x) => !x.eliminated)).toHaveLength(3);
      expect(decideFor(s, rescuer).action).toMatchObject({ kind: 'RespondAction', cardInstanceId: 'p1' });
    });
  });
});
