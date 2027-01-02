import { botViewOf } from 'bots';
import type { BotPolicy, BotTurnMemory } from 'bots';
import { awaitsAcknowledgement, batchPlaybackMs, defaultActionsFor, describeDecision, EMPTY_CLOCK, expireClock, GAME_START_LEAD_IN_MS, getActingSeatIds, getActiveSeatId, getLegalActions, switchClock } from 'engine';
import { describeResolution, noticeDurationMs, resolutionSpans, RESOLUTION_NOTICES } from 'content';
import type { Action, ClockState, DecisionKind, DecisionSpec, EngineContext, GameState } from 'engine';
import { BOT_THINK_MS } from 'protocol';
import type { ActionSource, GameClockView, GameUpdate } from 'protocol';
import { GameRecord } from '../persistence/records';
import { NewGameAction, StaleGameError } from '../persistence/repositories';
import { RoomError } from '../rooms/errors';
import { toGameUpdate } from '../views/game';
import { applyActions, applyMove, IllegalMoveError, stateHash } from './engineGame';

// The thinking gap before each bot move, on top of the animation before it.
export const BOT_DELAY_MS = BOT_THINK_MS;
// An open room's seat goes to a bot once its player has been away this long…
export const TAKEOVER_AWAY_MS = 60_000;
// …or after this many timeouts in a row while they are away (spec "Takeover").
export const TAKEOVER_TIMEOUTS = 2;

// What a runner needs from its room.
export interface RunnerHost {
  now(): number;
  // Runs `work` on the room's queue after `delayMs`. Returns the cancel.
  schedule(delayMs: number, work: () => Promise<void>): () => void;
  // Stores the actions, or throws and stores none.
  persist(actions: NewGameAction[]): Promise<void>;
  // Every action stored for the game, in order.
  storedActions(): Promise<readonly NewGameAction[]>;
  // Sends every member their update, with the log from `logFrom`.
  publish(logFrom: number): void;
  // A seat was taken over or given back: members' botControlled changed.
  seatsChanged(): void;
  // The game has a result. Called once, after the final publish.
  finished(): Promise<void>;
  // The engine (or a bot) failed on a move the server made.
  broke(err: unknown): Promise<void>;
  logError(err: unknown, message: string): void;
}

export interface RunnerOptions {
  // A solo game pauses while its player is away, and never takes a seat over.
  solo: boolean;
  botDelayMs: number;
  takeoverAwayMs: number;
  policy: BotPolicy;
  // How long the first decision of a game waits after the last General choice. Default GAME_START_LEAD_IN_MS; tests pass 0.
  startHoldMs?: number;
  // Whether a bot move and a person's new clock wait for the animation of what just happened. Default true; tests pass false.
  pacePlayback?: boolean;
}

export interface RunnerInput {
  record: GameRecord;
  state: GameState;
  // How many actions `state` has applied.
  seq: number;
  // Members connected now. Every other human starts away.
  connected: ReadonlySet<string>;
  // Current members. A human seat whose member is gone is a bot's to the end.
  present: ReadonlySet<string>;
}

type Timer = { kind: 'clock' } | { kind: 'bot'; seatId: string; decision: DecisionKind; startsAt: number; endsAt: number };

// One clock for every human while the Generals are chosen: they all start together.
const SELECTION_KEY = 'selection:all';
// A first seat that chooses alone (the Identity Lord) runs on a clock of its own first, so every stage gets the full time.
const FIRST_SELECTION_KEY = 'selection:first';
// The shortest wait before a move that could not be stored is tried again.
const RETRY_MIN_MS = 1000;

// One running game (spec "Game runner"): the only code that moves its state.
// Every call and every timer runs on the room's queue, one at a time.
export class GameRunner {
  readonly record: GameRecord;
  state: GameState;
  seq: number;
  private clock: ClockState = EMPTY_CLOCK;
  private timer: Timer | null = null;
  private cancelTimer: (() => void) | null = null;
  // Bumped whenever timers are cancelled, so work scheduled before is ignored.
  private generation = 0;
  private stopped = false;
  private readonly memories = new Map<string, BotTurnMemory>();
  // Humans without a connection, and since when (ms).
  private readonly away = new Map<string, number>();
  // Human seats a bot plays until their player returns.
  private readonly controlled = new Set<string>();
  // Human seats whose player left: a bot plays them to the end.
  private readonly gone = new Set<string>();
  // Per seat: timeouts in a row while its player was away.
  private readonly timeouts = new Map<string, number>();
  // The first decision of the game waits until this time (ms): the 3 seconds after the last General choice.
  private holdUntil = 0;
  private cancelHold: (() => void) | null = null;
  // When the animation of the moves so far has finished playing (ms). A person may act before it; only a bot's move and a
  // person's new clock wait for it. A batch that arrives while one is playing queues behind it, as it does on the client.
  private playbackUntil = 0;
  // Where the next look for finished resolutions starts (the playback director's own rule): the start of one still open,
  // else the log's end. What was already logged when the game was loaded shows no notice.
  private noticeFrom = 0;
  // The selection clock that ran out (its key): the seats still choosing in that stage are defaulted one after another,
  // without a new clock. A later stage (a new key) gets a clock again.
  private expiredSelectionKey: string | null = null;
  // A server move that could not be stored is retried no sooner than this (ms), so a failing store is not hammered.
  private retryNotBefore = 0;

  constructor(
    input: RunnerInput,
    private readonly ctx: EngineContext,
    private readonly host: RunnerHost,
    private readonly options: RunnerOptions
  ) {
    this.record = input.record;
    this.state = input.state;
    this.noticeFrom = input.state.log.length;
    this.seq = input.seq;
    const now = host.now();
    for (const seat of input.record.seats) {
      if (seat.kind !== 'human') continue;
      if (!input.present.has(seat.roomPlayerId)) this.gone.add(seat.seatId);
      else if (!input.connected.has(seat.roomPlayerId)) this.away.set(seat.roomPlayerId, now);
    }
  }

  get id(): string {
    return this.record.id;
  }

  // A solo game waits while its player is away: no clock, no bot moves.
  get paused(): boolean {
    return this.options.solo && this.record.seats.some((s) => s.kind === 'human' && this.away.has(s.roomPlayerId));
  }

  seatOf(playerId: string): string | null {
    return this.record.seats.find((s) => s.roomPlayerId === playerId)?.seatId ?? null;
  }

  // Whether a bot plays this member's seat now (RoomSnapshot.botControlled).
  botControlled(playerId: string): boolean {
    const seatId = this.seatOf(playerId);
    return seatId !== null && (this.controlled.has(seatId) || this.gone.has(seatId));
  }

  // Whether a bot moves for this seat: a bot's seat, or a human's it took over.
  isBotPlayed(seatId: string): boolean {
    const seat = this.record.seats.find((s) => s.seatId === seatId);
    return seat?.kind !== 'human' || this.controlled.has(seatId) || this.gone.has(seatId);
  }

  // Sets the first clock or bot move. Call once, after construction.
  start(): void {
    this.reschedule();
  }

  // No more moves or timers: the game ended, or the room is going away.
  stop(): void {
    this.stopped = true;
    this.cancel();
  }

  // A seated member's move (spec "Processing an action input"). A refusal
  // throws a RoomError and changes nothing.
  async submit(playerId: string, gameId: string, baseSeq: number, actions: Action[]): Promise<void> {
    if (gameId !== this.record.id) throw new RoomError('stale');
    const seatId = this.seatOf(playerId);
    if (this.stopped || !seatId) throw new RoomError('not_your_turn');
    // A General choice from a seat that cannot make it any more (it has chosen, or the game has begun, even
    // if only just, inside the start hold) lost a race: stale, so the client resyncs without an error.
    const choosesGenerals = actions.length > 0 && actions.every((a) => a.kind === 'ChooseGeneralsAction');
    const choosing = choosesGenerals && this.state.phase === 'GeneralSelection';
    // A seat still to choose while a first seat (the Identity Lord) chooses alone was never offered a choice: out of turn, not a lost race.
    if (choosing && !this.isBotPlayed(seatId) && this.waitsForFirstSeat(seatId)) throw new RoomError('not_your_turn');
    if (choosesGenerals && !this.isBotPlayed(seatId) && !(choosing && getActingSeatIds(this.state).includes(seatId))) throw new RoomError('stale');
    if (this.holding()) throw new RoomError('not_your_turn');
    // A Close that lost a race (to the timeout, or to another player's Close) is stale, not out of turn.
    if (baseSeq !== this.seq && actions.length === 1 && actions[0].kind === 'AcknowledgeJudgmentAction' && !this.isBotPlayed(seatId)) throw new RoomError('stale');
    const close = this.asClose(seatId, actions);
    // A General choice does not depend on the other seats' choices: it is judged against the current state
    // (the engine refuses a seat that has chosen), never refused as stale because another seat's choice landed first.
    if (!close && (this.isBotPlayed(seatId) || (!choosing && !getActingSeatIds(this.state).includes(seatId)))) throw new RoomError('not_your_turn');
    if (!choosing && baseSeq !== this.seq) throw new RoomError('stale');
    // A close is the acting seat's move (the engine has one actor), done on behalf of `seatId`.
    const move = close ?? { seatId, actions };
    let steps: GameState[];
    try {
      steps = applyMove(this.ctx, this.state, move.seatId, move.actions);
    } catch (err) {
      if (err instanceof IllegalMoveError) throw new RoomError('illegal_action');
      throw err;
    }
    this.timeouts.delete(seatId);
    await this.commit(seatId, 'human', move.actions, steps);
  }

  // A person's Close of a settled judgment as the acting seat's action, `by` the closing seat; the
  // client's own seatId and by are ignored. Null when this is not one: no settled judgment, not exactly
  // one acknowledgement, or a seat that cannot close (a bot-played or eliminated one).
  private asClose(seatId: string, actions: Action[]): { seatId: string; actions: Action[] } | null {
    const acting = getActiveSeatId(this.state);
    if (!acting || actions.length !== 1 || actions[0].kind !== 'AcknowledgeJudgmentAction' || !this.canClose(seatId)) return null;
    return { seatId: acting, actions: [{ kind: 'AcknowledgeJudgmentAction', seatId: acting, by: seatId }] };
  }

  // Whether this seat may close the settled judgment: a living human seat no bot is playing.
  private canClose(seatId: string): boolean {
    const seat = this.record.seats.find((s) => s.seatId === seatId);
    return awaitsAcknowledgement(this.state.judgmentView) && seat?.kind === 'human' && !this.isBotPlayed(seatId) && !this.state.seats.find((x) => x.id === seatId)?.eliminated;
  }

  // The member has a connection again. A taken-over seat comes back now (no
  // bot move is under way: the queue runs one input at a time), and a solo
  // game resumes.
  connected(playerId: string): void {
    if (this.stopped) return;
    this.away.delete(playerId);
    const seatId = this.seatOf(playerId);
    if (seatId) this.timeouts.delete(seatId);
    const reclaimed = seatId !== null && this.controlled.delete(seatId);
    if (reclaimed) this.host.seatsChanged();
    if (reclaimed || this.options.solo) this.refresh();
  }

  disconnected(playerId: string): void {
    if (this.stopped || !this.seatOf(playerId)) return;
    this.away.set(playerId, this.host.now());
    if (this.options.solo) this.refresh();
  }

  // The member left the room: a bot plays their seat for the rest of the game.
  left(playerId: string): void {
    const seatId = this.seatOf(playerId);
    if (this.stopped || !seatId) return;
    this.away.delete(playerId);
    this.controlled.delete(seatId);
    this.gone.add(seatId);
    this.refresh();
  }

  // The room tick. In an open room, a seat whose player has been away long
  // enough goes to a bot.
  tick(): void {
    if (this.stopped || this.options.solo) return;
    const now = this.host.now();
    let changed = false;
    for (const [playerId, since] of this.away) {
      const seatId = this.seatOf(playerId);
      if (!seatId || this.isBotPlayed(seatId) || now - since < this.options.takeoverAwayMs) continue;
      this.controlled.add(seatId);
      changed = true;
    }
    if (!changed) return;
    this.host.seatsChanged();
    this.refresh();
  }

  // What this member is sent: their seat's view, their moves when they must
  // act, the log from `logFrom`, and the clock. Null for a member with no seat.
  updateFor(playerId: string, logFrom: number): GameUpdate | null {
    const seatId = this.seatOf(playerId);
    if (!seatId) return null;
    const acting = !this.stopped && !this.paused && !this.holding() && getActingSeatIds(this.state).includes(seatId) && !this.isBotPlayed(seatId);
    // A settled judgment may be closed by any person-controlled seat, not only the one that acts on it.
    const closing = !this.stopped && !this.paused && !this.holding() && this.canClose(seatId);
    const legalActions: Action[] = closing ? [{ kind: 'AcknowledgeJudgmentAction', seatId }] : acting ? getLegalActions(this.state, seatId, this.ctx.registry) : [];
    return toGameUpdate({
      gameId: this.record.id,
      seq: this.seq,
      state: this.state,
      seatId,
      legalActions,
      logFrom,
      clock: this.clockView(seatId),
      paused: this.paused,
    });
  }

  // The clock or the pause changed, not the state: reschedule and tell everyone.
  private refresh(): void {
    this.reschedule();
    this.host.publish(this.state.log.length);
  }

  // Stores a move, then applies it. A human move that can't be stored throws.
  // A server move that can't be stored is logged and retried. `stored` runs
  // once the move is stored, before the next decision is scheduled. Returns
  // whether the move was stored. When the store turns out to be ahead (see
  // `store`), the game takes the stored moves instead. An engine failure after that (setting the
  // next timer, or building the updates) breaks the game: the move stands, so
  // it is not thrown.
  private async commit(seatId: string, source: ActionSource, actions: Action[], steps: GameState[], stored?: () => void): Promise<boolean> {
    const rows: NewGameAction[] = actions.map((action, i) => ({ seq: this.seq + 1 + i, seatId, source, action, stateHash: stateHash(steps[i]) }));
    let landed: { steps: GameState[]; own: boolean };
    try {
      landed = await this.store(rows, steps);
    } catch (err) {
      if (source === 'human') throw err;
      this.host.logError(err, `Game ${this.record.id}: a ${source} move could not be stored; retrying`);
      this.retryNotBefore = this.host.now() + Math.max(this.options.botDelayMs, RETRY_MIN_MS);
      this.reschedule();
      return false;
    }
    const logFrom = this.state.log.length;
    const wasSelecting = this.state.phase === 'GeneralSelection';
    this.state = landed.steps[landed.steps.length - 1];
    this.seq += landed.steps.length;
    if (this.options.pacePlayback !== false) {
      const zoneKindOf = (zoneId: string) => this.state.zones.find((z) => z.id === zoneId)?.kind;
      this.playbackUntil = Math.max(this.playbackUntil, this.host.now()) + batchPlaybackMs(this.state.log.slice(logFrom), zoneKindOf, this.state.log[logFrom - 1]) + this.noticeMs();
    }
    if (wasSelecting && this.state.phase !== 'GeneralSelection') this.holdUntil = this.host.now() + (this.options.startHoldMs ?? GAME_START_LEAD_IN_MS);
    try {
      if (landed.own) stored?.();
      if (this.state.result) this.stop();
      else this.reschedule();
      this.host.publish(logFrom);
    } catch (err) {
      await this.breakDown(err);
      return true;
    }
    if (this.state.result) await this.host.finished();
    if (!landed.own && source === 'human') throw new RoomError('stale');
    return landed.own;
  }

  // Stores a move. The connection can fail after the database has stored a move but before it says so: the move then
  // looks refused, and every later one is stale. So on a stale append, the moves stored since are read back and become
  // the steps to take. `own` says whether they are this very move (the same states), sent again.
  private async store(rows: NewGameAction[], steps: GameState[]): Promise<{ steps: GameState[]; own: boolean }> {
    try {
      await this.host.persist(rows);
      return { steps, own: true };
    } catch (err) {
      if (!(err instanceof StaleGameError)) throw err;
      const missed = (await this.host.storedActions()).slice(this.seq);
      if (missed.length === 0) throw err;
      if (missed.length === rows.length && missed.every((row, i) => row.stateHash === rows[i].stateHash)) return { steps, own: true };
      return { steps: applyActions(this.ctx, this.state, missed.map((row) => row.action)), own: false };
    }
  }

  // The time the Resolution Notices of the resolutions that just finished stay on screen. A notice does not block the
  // board online, so the server keeps bots and clocks off the table while it shows, as the local board does by holding playback.
  private noticeMs(): number {
    const state = this.state;
    const settled = !state.pendingResponse && !state.pendingChoice && !state.pendingSelection && !state.pendingArrangement && !state.resolutionQueue && !state.judgmentView;
    const scan = resolutionSpans(state.log, this.noticeFrom, settled, (id) => id in RESOLUTION_NOTICES);
    this.noticeFrom = scan.resumeFrom;
    return scan.spans.reduce((sum, { span }) => {
      const content = describeResolution(span, state);
      return content ? sum + noticeDurationMs(content) : sum;
    }, 0);
  }

  // Cancels the timer, then sets the next one: a bot move for a bot-played
  // seat, or the human's decision clock. A paused solo game sets none.
  private reschedule(): void {
    this.cancel();
    if (this.stopped) return;
    const now = this.host.now();
    if (this.state.phase === 'GeneralSelection') return this.rescheduleSelection(now);
    this.expiredSelectionKey = null;
    const seatId = getActiveSeatId(this.state);
    if (!seatId) {
      this.clock = switchClock(this.clock, null, now);
      return;
    }
    // The first decision of the game waits out the start hold, and the held-back actions appear when it ends.
    const hold = Math.max(0, this.holdUntil - now);
    const generation = this.generation;
    if (hold > 0) this.cancelHold = this.host.schedule(hold, async () => (generation === this.generation ? this.refresh() : undefined));
    // A person at the table sees the judgment animation, so a clock waits for the part of it that comes first.
    const spec = describeDecision(this.state, seatId, getLegalActions(this.state, seatId, this.ctx.registry), String(this.seq), { leadIn: this.personControlled() });
    // The animation of what just happened plays before a bot moves or a person's new clock starts; a person may still act at once.
    const animation = Math.max(0, this.playbackUntil - now);
    const wait = Math.max(hold, animation);
    // A judgment's own animation (its lead-in) plays in the popup, which opens once the board has played what led to it: the
    // two add up. Any other decision just waits for the board.
    const decision = spec && wait > 0 ? { ...spec, leadInMs: (spec.leadInMs ?? 0) > 0 ? (spec.leadInMs ?? 0) + wait : wait } : spec;
    if (this.isBotPlayed(seatId) && !this.closedByClock()) {
      // A human's Play phase clock waits while a bot responds.
      this.clock = switchClock(this.clock, null, now);
      if (this.paused) return;
      // A bot that may change a judgment waits for the animation before it, as a person's clock would.
      const delay = this.options.botDelayMs + Math.max(decision?.leadInMs ?? 0, wait);
      this.timer = { kind: 'bot', seatId, decision: decision?.kind ?? 'response', startsAt: now + hold, endsAt: now + delay };
      this.cancelTimer = this.host.schedule(delay, () => this.botMove(generation));
      return;
    }
    this.clock = switchClock(this.clock, this.paused ? null : decision, now);
    const running = this.clock.running;
    if (!running) return;
    this.timer = { kind: 'clock' };
    this.cancelTimer = this.host.schedule(Math.max(0, running.endsAt - now), () => this.timeout(generation));
  }

  // General Selection: every human runs on one shared clock, and a bot-played seat chooses at once. A first seat that
  // chooses alone has its own clock first; the others' clock starts in full once it has chosen.
  private rescheduleSelection(now: number): void {
    const key = this.selectionKey();
    const acting = getActingSeatIds(this.state);
    const humans = acting.filter((id) => !this.isBotPlayed(id));
    const generation = this.generation;
    if (this.paused || acting.length === 0) {
      this.clock = switchClock(this.clock, null, now);
      return;
    }
    // The humans' clock keeps running while bots choose, so it never shows as a bot's move.
    const spec: DecisionSpec | null = humans.length > 0 && this.expiredSelectionKey !== key ? { kind: 'selection', seatId: humans[0], key } : null;
    this.clock = switchClock(this.clock, spec, now);
    const running = this.clock.running;
    if (running) this.timer = { kind: 'clock' };
    const wait = Math.max(0, this.retryNotBefore - now);
    if (acting.some((id) => this.isBotPlayed(id))) {
      this.cancelTimer = this.host.schedule(wait, () => this.botMove(generation));
      if (!running) this.timer = { kind: 'bot', seatId: acting.find((id) => this.isBotPlayed(id))!, decision: 'selection', startsAt: now, endsAt: now };
      return;
    }
    // Only people are left: the clock, or once it has run out, the defaults.
    this.cancelTimer = this.host.schedule(running ? Math.max(0, running.endsAt - now) : wait, () => this.timeout(generation));
    if (!running) this.timer = { kind: 'clock' };
  }

  // The selection stage's clock key: the first seat's while it chooses alone, then everyone's.
  private selectionKey(): string {
    return this.state.generalSelection?.firstSeatId !== undefined ? FIRST_SELECTION_KEY : SELECTION_KEY;
  }

  // Whether this seat still has to choose but waits for the first seat, which chooses alone.
  private waitsForFirstSeat(seatId: string): boolean {
    const selection = this.state.generalSelection;
    return !!selection && selection.firstSeatId !== undefined && selection.firstSeatId !== seatId && Object.prototype.hasOwnProperty.call(selection.candidates, seatId);
  }

  // Whether the first decision of the game is still waiting out the start hold.
  private holding(): boolean {
    return this.host.now() < this.holdUntil;
  }

  // Whether a person is playing some seat: a living human seat that no bot is playing.
  private personControlled(): boolean {
    return this.record.seats.some((s) => s.kind === 'human' && !this.isBotPlayed(s.seatId) && !this.state.seats.find((x) => x.id === s.seatId)?.eliminated);
  }

  // A settled judgment while a person is playing is closed by the clock (or a person), never by a
  // bot, even when the seat that acts on it is one a bot is playing.
  private closedByClock(): boolean {
    return awaitsAcknowledgement(this.state.judgmentView) && this.personControlled();
  }

  private cancel(): void {
    this.generation += 1;
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.cancelHold?.();
    this.cancelHold = null;
    this.timer = null;
  }

  private async botMove(generation: number): Promise<void> {
    if (this.stopped || generation !== this.generation) return;
    const seatId = this.actingSeat((id) => this.isBotPlayed(id));
    if (!seatId || !this.isBotPlayed(seatId) || this.closedByClock()) return this.reschedule();
    let action: Action;
    let memory: BotTurnMemory;
    let steps: GameState[];
    try {
      const legal = getLegalActions(this.state, seatId, this.ctx.registry);
      const decision = this.options.policy.decide(botViewOf(this.state, seatId), seatId, legal, this.ctx.registry, this.memories.get(seatId) ?? null);
      action = decision.action;
      memory = decision.memory;
      steps = applyActions(this.ctx, this.state, [action]);
    } catch (err) {
      return this.breakDown(err);
    }
    const isBotSeat = this.record.seats.find((s) => s.seatId === seatId)?.kind === 'bot';
    if (await this.commit(seatId, isBotSeat ? 'bot' : 'takeover', [action], steps)) this.memories.set(seatId, memory);
  }

  // The clock ran out: the engine's default for the decision, as one move.
  private async timeout(generation: number): Promise<void> {
    if (this.stopped || generation !== this.generation) return;
    const selecting = this.state.phase === 'GeneralSelection';
    const seatId = this.actingSeat((id) => !this.isBotPlayed(id));
    if (!seatId || (this.isBotPlayed(seatId) && !this.closedByClock())) return this.reschedule();
    this.clock = expireClock(this.clock);
    if (selecting) this.expiredSelectionKey = this.selectionKey();
    let actions: Action[];
    let steps: GameState[];
    try {
      actions = defaultActionsFor(this.state, getLegalActions(this.state, seatId, this.ctx.registry), this.ctx.registry);
      steps = applyActions(this.ctx, this.state, actions);
    } catch (err) {
      return this.breakDown(err);
    }
    const playerId = this.record.seats.find((s) => s.seatId === seatId)?.roomPlayerId ?? null;
    let takeOver = false;
    // Counted only once stored, so a retried timeout counts once. The seat
    // goes to the bot before the next decision is scheduled, so that decision
    // is already the bot's.
    const stored = () => {
      // A judgment closing itself asks nothing of the player: it is not a missed decision.
      if (actions.some((a) => a.kind === 'AcknowledgeJudgmentAction')) return;
      const inARow = playerId !== null && this.away.has(playerId) ? (this.timeouts.get(seatId) ?? 0) + 1 : 0;
      this.timeouts.set(seatId, inARow);
      takeOver = !this.options.solo && inARow >= TAKEOVER_TIMEOUTS;
      if (takeOver) this.controlled.add(seatId);
    };
    // A seat that was only slow to choose is not away: its timeout is not counted towards takeover.
    await this.commit(seatId, 'timeout', actions, steps, selecting ? undefined : stored);
    if (takeOver) this.host.seatsChanged();
  }

  // The seat the next move is for. During General Selection any seat still choosing that `want` accepts,
  // else the active seat.
  private actingSeat(want: (seatId: string) => boolean): string | null {
    if (this.state.phase !== 'GeneralSelection') return getActiveSeatId(this.state);
    return getActingSeatIds(this.state).find(want) ?? null;
  }

  private async breakDown(err: unknown): Promise<void> {
    this.stop();
    await this.host.broke(err);
  }

  private clockView(viewerSeatId: string): GameClockView | null {
    const now = this.host.now();
    const timer = this.timer;
    if (timer?.kind === 'bot') return { seatId: timer.seatId, kind: timer.decision, startsAt: timer.startsAt, endsAt: timer.endsAt, totalSeconds: this.options.botDelayMs / 1000, serverNow: now, bot: true };
    const running = this.clock.running;
    if (timer?.kind !== 'clock' || !running) return null;
    // The selection clock is everyone's: each seat is shown it as its own.
    const seatId = running.decision.key === SELECTION_KEY ? viewerSeatId : running.decision.seatId;
    return { seatId, kind: running.decision.kind, startsAt: running.startsAt, endsAt: running.endsAt, totalSeconds: running.totalMs / 1000, serverNow: now };
  }
}
