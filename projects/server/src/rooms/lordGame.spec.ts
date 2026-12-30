import { ruleBasedPolicy } from 'bots';
import type { BotTurnMemory } from 'bots';
import { buildContentRegistry } from 'content';
import { createRng } from 'engine';
import type { Action, EngineEvent, GameState } from 'engine';
import { generalNames } from '../admin/generalNames';
import { drawSeats, engineContext, openingState, replay, stateHash } from '../game/engineGame';
import { GameHistory } from '../game/history';
import { ManualScheduler, reorderKeys } from '../game/testing';
import { createMemoryRepositories } from '../persistence/memory/memoryRepositories';
import { ProfileService } from '../profile/profileService';
import { RoomService } from './roomService';
import { FakeConnection } from './testing';

const T0 = Date.parse('2026-12-30T12:00:00.000Z');
const LIU_BEI = 'kingdomWars:liu-bei';
const LORD = 'kingdomWars:lord-liu-bei';
const registry = buildContentRegistry();
const ctx = engineContext(registry);
const members = (['human', 'bot', 'bot', 'bot'] as const).map((kind, i) => ({ id: `m${i}`, name: `M${i}`, kind }));

// The first seed that seats the host first to play and deals it Liu Bei and another Shu General.
function seedForLiuBei(): { seed: number; deputyId: string } {
  for (let seed = 1; seed < 5000; seed += 1) {
    const seats = drawSeats(members, seed);
    const state = openingState(ctx, seed, seats, { addOnPackIds: ['formation'] });
    const host = seats.find((s) => s.roomPlayerId === 'm0')!.seatId;
    const dealt = state.generalSelection!.candidates[host];
    const deputyId = dealt.find((id) => id !== LIU_BEI && registry.generals.get(id)!.kingdom === 'Shu');
    if (state.turn.ownerSeatId === host && dealt.includes(LIU_BEI) && deputyId) return { seed, deputyId };
  }
  throw new Error('no seed deals Liu Bei to a host who plays first');
}

// A person at the table: it knows only what its connection was sent, and plays the rule-based bot's moves on that.
class Player {
  private log: EngineEvent[] = [];
  private read = 0;
  private memory: BotTurnMemory | null = null;

  constructor(readonly connection: FakeConnection) {}

  view(): GameState {
    for (const message of this.connection.sent.slice(this.read)) {
      const game = message.type === 'game.update' || message.type === 'welcome' ? message.game : null;
      if (game) this.log = [...this.log.slice(0, game.logFrom), ...game.events];
    }
    this.read = this.connection.sent.length;
    return { ...this.connection.game!.view, rng: createRng(0), log: this.log } as GameState;
  }

  choose(seatId: string): Action {
    const decision = ruleBasedPolicy.decide(this.view(), seatId, this.connection.game!.legalActions, registry, this.memory);
    this.memory = decision.memory;
    return decision.action;
  }
}

describe('an online game with a Lord', () => {
  it('goes on after a restart with the same state, ends, and is read back with the name of Lord Liu Bei', async () => {
    const repos = createMemoryRepositories();
    const scheduler = new ManualScheduler(T0);
    const logError = jest.fn();
    const { seed, deputyId } = seedForLiuBei();
    const service = (buildId: string) =>
      new RoomService({ repos, seatLimits: { min: 2, max: 6 }, production: false, now: scheduler.clock, logError, registry, buildId, randomSeed: () => seed, scheduler, startHoldMs: 0 });
    let rooms = service('old-build');
    const ann = await repos.users.createRegistered({ email: 'ann@example.com', passwordHash: 'h', displayName: 'Ann', now: new Date(T0) });
    const roomId = await rooms.create(ann, { seatCount: 4, rules: {}, modeId: 'guozhan', contentPackIds: ['kingdomWars', 'formation'], displayName: 'Ann' });
    let connection = new FakeConnection();
    let playerId = await rooms.connect(ann, roomId, connection);
    for (let i = 0; i < 3; i += 1) await rooms.command(ann, roomId, playerId, { type: 'lobby.addBot' });
    await rooms.command(ann, roomId, playerId, { type: 'lobby.start' });
    let player = new Player(connection);
    const gameId = connection.game!.gameId;
    const seatId = connection.room!.members.find((m) => m.playerId === playerId)!.seatId!;
    const submit = async (action: Action) => {
      const { seq } = connection.game!;
      await rooms.command(ann, roomId, playerId, { type: 'game.submit', gameId, baseSeq: seq, actions: [action] });
    };
    // Plays Ann's moves and lets the bots' timers run until `done` holds.
    const playUntil = async (done: () => boolean) => {
      for (let i = 0; i < 5000 && !done(); i += 1) {
        if (connection.game!.legalActions.length > 0) await submit(player.choose(seatId));
        else await scheduler.advance(Math.max(0, scheduler.nextAt! - scheduler.now));
      }
      expect(done()).toBe(true);
    };

    await submit({ kind: 'ChooseGeneralsAction', seatId, mainId: LIU_BEI, deputyId });
    await playUntil(() => connection.game!.view.phase !== 'GeneralSelection' && connection.game!.legalActions.length > 0);
    const asLord = connection.game!.legalActions.find((a) => a.kind === 'ConfirmRevealsAction' && !!a.asLord);
    await submit(asLord!);
    const lordOnTable = () => connection.game!.view.seats.find((s) => s.id === seatId)!.generals!.main;
    expect(lordOnTable()).toMatchObject({ generalDefinitionId: LORD, lord: true, revealed: true });

    // The server stops in the middle, with the Lord on the table, and another build takes the game up: every hash is checked.
    await playUntil(() => connection.game!.view.turn.turnNumber >= 4 && connection.game!.legalActions.length > 0);
    const before = { seq: connection.game!.seq, view: connection.game!.view, legalActions: connection.game!.legalActions, log: player.view().log };
    await rooms.stop();
    rooms = service('new-build');
    await rooms.restore();
    connection = new FakeConnection();
    playerId = await rooms.connect(ann, roomId, connection);
    player = new Player(connection);
    expect({ seq: connection.game!.seq, view: connection.game!.view, legalActions: connection.game!.legalActions, log: player.view().log }).toEqual(before);
    expect(lordOnTable()).toMatchObject({ generalDefinitionId: LORD, lord: true });

    await playUntil(() => connection.room!.status === 'lobby');
    expect(logError).not.toHaveBeenCalled();
    expect(connection.room!.lastGame).toMatchObject({ gameId, outcome: 'finished' });
    expect(connection.room!.lastGame!.finalSeats.find((s) => s.seatId === seatId)).toMatchObject({ mainGeneralId: LORD });

    // The stored actions, their keys in the order the database returns them, rebuild the state the game ended in.
    const stored = (await repos.games.findById(gameId))!;
    const actions = await repos.games.listActions(gameId);
    const end = replay(ctx, reorderKeys(stored), reorderKeys(actions), true);
    expect(stateHash(end)).toBe(actions.at(-1)!.stateHash);
    expect(end.result).toEqual(stored.result);
    expect(end.seats.find((s) => s.id === seatId)!.generals!.main).toMatchObject({ generalDefinitionId: LORD, lord: true });

    // My Games, its replay and the profile.
    const history = new GameHistory(repos);
    expect((await history.myGames(ann)).games).toMatchObject([{ gameId, yourSeat: seatId, result: stored.result, setup: { contentPackIds: ['kingdomWars', 'formation'] } }]);
    expect((await history.replay(ann, gameId))!.actions).toHaveLength(actions.length);
    const { topGenerals } = await new ProfileService({ repos }).stats(ann, 'all');
    expect(topGenerals.map((g) => g.generalId)).toContain(LORD);
    expect(topGenerals.map((g) => g.generalId)).not.toContain(LIU_BEI);
    expect(generalNames()[LORD]).toMatchObject({ en: 'Lord Liu Bei', vi: 'Quân chủ Lưu Bị' });
  }, 60_000);
});
