import { ruleBasedPolicy } from 'bots';
import { buildContentRegistry } from 'content';
import { resolve } from 'engine';
import type { Action, GameRules, GameState } from 'engine';
import type { MemberKind } from 'protocol';
import { GameRecord, GameSeat } from '../persistence/records';
import { drawSeats, engineContext, openingState } from './engineGame';
import { BOT_DELAY_MS, GameRunner, RunnerHost, TAKEOVER_AWAY_MS } from './gameRunner';
import { ManualScheduler } from './testing';

const T0 = Date.parse('2026-12-30T12:00:00.000Z');
const GAME_ID = 'aaaaaaaa-0000-4000-8000-000000000001';
const SEED = 7;
const RULES: GameRules = { deck: 'kingdomWars', addOnPackIds: ['formation'], logPasses: true };
const registry = buildContentRegistry();
const ctx = engineContext(registry);
const LIU_BEI = 'kingdomWars:liu-bei';
const DEPUTY = 'kingdomWars:zhang-fei';
const maxHpOf = (id: string) => registry.generals.get(id)!.maxHp;
// A Shu General with Liu Bei's HP and no Lord version.
const PLAIN = [...registry.generals.values()].find((g) => g.kingdom === 'Shu' && g.id.startsWith('kingdomWars:') && !g.lordOf && !g.pack && g.id !== LIU_BEI && g.id !== DEPUTY && g.maxHp === maxHpOf(LIU_BEI))!.id;

// Four seats past General Selection. The first to play, a person or a bot, has `mainId` as its Main General; the others are
// people whose Generals are the same whatever `mainId` is.
function table(kind: MemberKind, mainId: string) {
  const ids = ['p0', 'p1', 'p2', 'p3'];
  const plain = drawSeats(ids.map((id) => ({ id, name: id, kind: 'human' as const })), SEED);
  const first = openingState(ctx, SEED, plain, RULES).turn.ownerSeatId;
  const seats: GameSeat[] = plain.map((s) => (s.seatId === first ? { ...s, kind } : s));
  const opening = openingState(ctx, SEED, seats, RULES);
  const free = [...Object.values(opening.generalSelection!.candidates).flat(), ...opening.spareGenerals!].filter((id) => ![LIU_BEI, DEPUTY, PLAIN].includes(id));
  const pairs = new Map(['Wei', 'Wu', 'Qun'].map((kingdom, i): [string, string[]] => [seats.filter((s) => s.seatId !== first)[i].seatId, free.filter((id) => registry.generals.get(id)!.kingdom === kingdom).slice(0, 2)]));
  pairs.set(first, [mainId, DEPUTY]);
  let state: GameState = { ...opening, generalSelection: { candidates: Object.fromEntries(pairs) }, spareGenerals: free.filter((id) => ![...pairs.values()].flat().includes(id)) };
  for (const seat of seats) {
    const [main, deputyId] = pairs.get(seat.seatId)!;
    state = resolve(state, { kind: 'ChooseGeneralsAction', seatId: seat.seatId, mainId: main, deputyId }, ctx).state;
  }
  const record: GameRecord = { id: GAME_ID, roomId: 'room-1', seed: SEED, seats, rules: RULES, buildId: 'test', modeId: null, contentPackIds: null, status: 'running', result: null, actionCount: 0, startedAt: new Date(T0), finishedAt: null };
  const scheduler = new ManualScheduler(T0);
  const host: RunnerHost = {
    now: scheduler.clock,
    schedule: (delayMs, work) => scheduler.schedule(delayMs, work),
    persist: async () => undefined,
    storedActions: async () => [],
    publish: () => undefined,
    seatsChanged: () => undefined,
    finished: async () => undefined,
    broke: async (err) => {
      throw err;
    },
    logError: () => undefined,
  };
  const runner = new GameRunner({ record, state, seq: 0, connected: new Set(ids), present: new Set(ids) }, ctx, host, { solo: false, botDelayMs: BOT_DELAY_MS, takeoverAwayMs: TAKEOVER_AWAY_MS, policy: ruleBasedPolicy });
  runner.start();
  const player = seats.find((s) => s.seatId === first)!.roomPlayerId;
  // Everything the three others are sent, from the start of the log.
  const others = () => ids.filter((id) => id !== player).map((id) => runner.updateFor(id, 0));
  return { runner, scheduler, first, player, others };
}

describe('the reveal window of a seat that may become the Lord, as the other seats are sent it', () => {
  it('a person: the same view, log, moves and clock as for a seat that may not, until it reveals', async () => {
    const [lord, plain] = [table('human', LIU_BEI), table('human', PLAIN)];
    const own = (t: typeof lord) => t.runner.updateFor(t.player, 0)!;
    expect(own(lord).view.turn.startWindow).toBe(true);
    expect(own(lord).clock).toMatchObject({ seatId: lord.first, kind: 'start' });
    // Only the owner's own moves differ.
    expect(own(lord).legalActions.some((a) => a.kind === 'ConfirmRevealsAction' && a.asLord)).toBe(true);
    expect(own(plain).legalActions.some((a) => a.kind === 'ConfirmRevealsAction' && a.asLord)).toBe(false);
    expect(lord.others()).toEqual(plain.others());

    await Promise.all([lord, plain].map((t) => t.scheduler.advance(7_000)));
    expect(lord.others()).toEqual(plain.others());

    const nothing: Action = { kind: 'ConfirmRevealsAction', seatId: lord.first, slots: [] };
    await Promise.all([lord, plain].map((t) => t.runner.submit(t.player, GAME_ID, 0, [nothing])));
    expect(lord.runner.seq).toBe(1);
    expect(lord.others()).toEqual(plain.others());
  });

  it('a person whose clock runs out: both reveal nothing, at the same moment', async () => {
    const [lord, plain] = [table('human', LIU_BEI), table('human', PLAIN)];
    for (const t of [lord, plain]) await t.scheduler.runUntil(() => t.runner.seq > 0);
    expect(lord.scheduler.now).toBe(plain.scheduler.now);
    expect(lord.runner.state.seats.find((s) => s.id === lord.first)!.generals!.main.revealed).toBe(false);
    expect(lord.others()).toEqual(plain.others());
  });

  it('a bot: the same window and timer, and its answer comes at the same moment', async () => {
    const [lord, plain] = [table('bot', LIU_BEI), table('bot', PLAIN)];
    expect(lord.runner.state.turn.startWindow).toBe(true);
    expect(lord.others()).toEqual(plain.others());
    await Promise.all([lord, plain].map((t) => t.scheduler.advance(BOT_DELAY_MS - 1)));
    expect([lord.runner.seq, plain.runner.seq]).toEqual([0, 0]);
    expect(lord.others()).toEqual(plain.others());
    for (const t of [lord, plain]) await t.scheduler.runUntil(() => t.runner.seq > 0);
    expect(lord.scheduler.now).toBe(plain.scheduler.now);
    // From here the table sees it: the Lord has shown himself, and the other has revealed nothing.
    expect(lord.runner.state.seats.find((s) => s.id === lord.first)!.generals!.main).toMatchObject({ lord: true, revealed: true });
    expect(plain.runner.state.seats.find((s) => s.id === plain.first)!.generals!.main.revealed).toBe(false);
  });
});
