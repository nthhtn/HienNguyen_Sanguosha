import { Injectable, Signal, WritableSignal, computed, effect, inject, signal, untracked } from '@angular/core';
import {
  Action,
  ContentRegistry,
  Effect,
  EngineContext,
  GameModeDefinition,
  GameRules,
  GameState,
  createGame,
  awaitsAcknowledgement,
  describeDecision,
  getActiveSeatId,
  getLegalActions,
  previewEffect,
  redactStateForSeat,
  resolve,
} from 'engine';
import { botNameDisplay, buildContentRegistry, drawBotNameIds, guozhanMaxSeats, guozhanMode, identityMaxSeats, identityMode, modeForDeck } from 'content';
import type { DeckId } from 'content';
import { isIdentityState } from './identity-state';
import type { Msg } from './i18n/msg';
import { BotTurnMemory, botViewOf, ruleBasedPolicy } from 'bots';
import { BOT_THINK_MS, botName } from 'protocol';
import { PlaybackGate } from './playback-gate.service';
import { PlaybackSpeed } from './playback-speed.service';

export type GameMode = 'vs-bots' | 'pass-and-play';

// One seat of an online game's General Selection: whether it has confirmed its Generals. The board adds the name.
export interface SelectionRosterEntry {
  seatId: string;
  ready: boolean;
  isYou: boolean;
}

// The Tutorial's seam into a running game; off unless TutorialService sets it. It only refuses and chooses among
// what the engine offers: it never decides what is legal.
export interface TutorialHooks {
  // Whether the human may submit this action now. A refused action changes nothing and shows no error.
  allows(action: Action, state: GameState): boolean;
  // The scripted move of a due bot, picked from its legal actions, or null to leave it waiting.
  botMove(seatId: string, legal: Action[], state: GameState): Action | null;
  // Called once for every human or bot action that was applied, with the state after it.
  applied(action: Action, after: GameState): void;
}

// In vs-bots mode the one human always plays this seat.
export const HUMAN_SEAT_ID = 'seat-0';

// Mixed into a game's seed so the bots' names come from their own stream: drawing them never consumes the game's RNG.
const BOT_NAMES_SALT = 0x62_6f_74;

// A small seeded generator (mulberry32) for the name draw.
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GUOZHAN_MIN_SEATS = 2;
const IDENTITY_MIN_SEATS = 4;

// The rules a new local game gets. Every game waits for a judgment's popup (judgmentNotice) and logs passes
// (logPasses) unless a rule says otherwise; Guozhan also rewards Synergistic Partners (partnerReward). Identity has
// no reveals and no partners, so it never gets firstRevealDraw or partnerReward.
function rulesFor(mode: GameModeDefinition, rules: GameRules | undefined): GameRules {
  const common = { judgmentNotice: rules?.judgmentNotice ?? true, logPasses: rules?.logPasses ?? true };
  if (mode === identityMode) {
    const { firstRevealDraw: _reveal, partnerReward: _partner, ...rest } = rules ?? {};
    return { ...rest, ...common };
  }
  return { ...rules, ...common, partnerReward: rules?.partnerReward ?? true };
}

// The engine's own error text is developer English and the engine never sees a
// locale, so the banner says something went wrong in the player's language and
// keeps the engine's text as the detail.
function engineError(err: unknown): Msg {
  return { key: 'error.internal', detail: err instanceof Error ? err.message : String(err) };
}

@Injectable({ providedIn: 'root' })
export class GameService {
  readonly registry: ContentRegistry = buildContentRegistry();
  // The running game's mode: every resolve uses the mode the game was created in. Guozhan until a game says otherwise.
  private ctx: EngineContext = { registry: this.registry, mode: guozhanMode };

  // The default deck's seat cap (Guozhan, Kingdom Wars).
  readonly maxSeats: number = guozhanMaxSeats(this.registry);

  // The seat range of the mode a deck plays: Guozhan 2 to its deck's cap, Identity 4 to what the Identity pool can deal.
  maxSeatsFor(deck: DeckId | undefined): number {
    return modeForDeck(deck) === identityMode ? identityMaxSeats(this.registry) : guozhanMaxSeats(this.registry, deck);
  }

  minSeatsFor(deck: DeckId | undefined): number {
    return modeForDeck(deck) === identityMode ? IDENTITY_MIN_SEATS : GUOZHAN_MIN_SEATS;
  }

  private readonly gate = inject(PlaybackGate);
  private readonly speed = inject(PlaybackSpeed);

  constructor() {
    // A bot that was due while playback ran moves once it has caught up.
    effect(() => {
      if (this.gate.idle()) untracked(() => this.scheduleBotIfDue());
    });
  }

  // Delay before each bot move, once the board's playback has caught up, so a human can follow along. Tests set 0.
  botDelayMs = BOT_THINK_MS;
  // The same at Instant speed, where playback takes no time of its own and the bots set the pace.
  instantBotDelayMs = 1500;

  private readonly _state: WritableSignal<GameState | null> = signal(null);
  private readonly _revealedSeatId: WritableSignal<string | null> = signal(null);
  private readonly _lastError: WritableSignal<Msg | null> = signal(null);
  private readonly _mode: WritableSignal<GameMode> = signal('pass-and-play');
  private readonly _botThinkingSeatId: WritableSignal<string | null> = signal(null);
  private readonly _gameNumber: WritableSignal<number> = signal(0);
  // The full state before the last move (pass-and-play only); lastMoveStart redacts it for the revealed seat.
  private readonly _moveStart: WritableSignal<GameState | null> = signal(null);

  private botTimer: ReturnType<typeof setTimeout> | null = null;
  // Set by stop(): no bot moves and no decision clock until a new game is started.
  private readonly _stopped = signal(false);
  readonly stopped: Signal<boolean> = this._stopped.asReadonly();
  private readonly botMemories = new Map<string, BotTurnMemory>();
  private hooks: TutorialHooks | null = null;
  private readonly _tutorialActive = signal(false);
  // A Tutorial lesson is running: the decision clocks are off and the hooks filter the moves.
  readonly tutorialActive: Signal<boolean> = this._tutorialActive.asReadonly();
  private readonly _refusals = signal(0);
  // How many actions the hooks have refused: a window that closed on a refused action (its Confirm) opens again.
  readonly refusals: Signal<number> = this._refusals.asReadonly();

  readonly state: Signal<GameState | null> = this._state.asReadonly();
  readonly revealedSeatId: Signal<string | null> = this._revealedSeatId.asReadonly();
  readonly lastError: Signal<Msg | null> = this._lastError.asReadonly();
  readonly mode: Signal<GameMode> = this._mode.asReadonly();
  readonly botThinkingSeatId: Signal<string | null> = this._botThinkingSeatId.asReadonly();
  // Counts games started, so per-game bookkeeping (e.g. clocks) can't leak into the next.
  readonly gameNumber: Signal<number> = this._gameNumber.asReadonly();

  readonly humanSeatId: Signal<string | null> = computed(() => (this._mode() === 'vs-bots' ? HUMAN_SEAT_ID : null));

  readonly botSeatIds: Signal<string[]> = computed(
    () => this._state()?.players.filter((p) => p.kind === 'bot').map((p) => p.seatId) ?? []
  );

  // Online only: who has chosen their Generals, and when the game starts. A local game picks one seat at a time.
  readonly selectionRoster: Signal<SelectionRosterEntry[] | null> = signal<SelectionRosterEntry[] | null>(null).asReadonly();
  readonly gameStartsAt: Signal<number | null> = signal<number | null>(null).asReadonly();

  // Local bots and clocks wait for the board's playback, so it never needs to catch up.
  readonly clockWaitsForPlayback: boolean = true;
  // Pass and Play: the state before the last move, where playback starts after a reveal. Null until it is kept.
  readonly lastMoveStart: Signal<GameState | null> = computed(() => {
    const state = this._moveStart();
    const seatId = this._revealedSeatId();
    return state && seatId && this._mode() === 'pass-and-play' ? redactStateForSeat(state, seatId) : null;
  });

  readonly activeSeatId: Signal<string | null> = computed(() => {
    const state = this._state();
    return state ? getActiveSeatId(state) : null;
  });

  // A pending effect as it would really land (before-triggers applied), for
  // what the UI tells the player. The engine decides; the UI only reads it.
  previewEffect(state: GameState, effect: Effect): Effect | null {
    return previewEffect(state, effect, this.ctx);
  }

  // The table's view of the game: every hand and unrevealed General masked, whoever holds the device.
  // What a public popup may read (the judgment popup); null without a game.
  readonly publicState: Signal<GameState | null> = computed(() => {
    const state = this._state();
    return state ? redactStateForSeat(state, '') : null;
  });

  // A judgment waits for an acknowledgement (the judgmentNotice rule).
  readonly judgmentSettled: Signal<boolean> = computed(() => awaitsAcknowledgement(this._state()?.judgmentView));

  // Whether the viewer can close the settled judgment: someone other than a bot acts on it.
  readonly canCloseJudgment: Signal<boolean> = computed(() => {
    const seatId = this.activeSeatId();
    return this.judgmentSettled() && !!seatId && !this.botSeatIds().includes(seatId);
  });

  // Only the human's moves are offered to the UI; bots decide for themselves.
  readonly legalActions: Signal<Action[]> = computed(() => {
    const state = this._state();
    const seatId = this.activeSeatId();
    if (!state || !seatId || this.botSeatIds().includes(seatId)) return [];
    return getLegalActions(state, seatId, this.registry);
  });

  readonly visibleState: Signal<GameState | null> = computed(() => {
    const state = this._state();
    const seatId = this._revealedSeatId();
    if (!state || !seatId) return null;
    return redactStateForSeat(state, seatId);
  });

  // `names[i]` names seat i; a blank or missing name keeps the mode's default ("Seat i").
  startGame(seatCount: number, seed?: number, mode: GameMode = 'pass-and-play', names: string[] = [], rules?: GameRules): void {
    this.reset(mode);
    const seatIds = Array.from({ length: seatCount }, (_, i) => `seat-${i}`);
    const rngSeed = seed ?? Math.floor(Math.random() * 2 ** 31);
    try {
      const gameMode = modeForDeck(rules?.deck);
      this.ctx = { registry: this.registry, mode: gameMode };
      const created = createGame(gameMode, this.registry, seatIds, rngSeed, rulesFor(gameMode, rules));
      const isBot = (seatId: string) => mode === 'vs-bots' && seatId !== HUMAN_SEAT_ID;
      const botNames = drawBotNameIds(created.players.filter((p) => isBot(p.seatId)).length, [], seededRandom(rngSeed ^ BOT_NAMES_SALT));
      const players = created.players.map((p, i) => {
        if (!isBot(p.seatId)) return { ...p, kind: 'human' as const, name: names[i]?.trim() || p.name };
        const botNameId = botNames.shift()!;
        return { ...p, kind: 'bot' as const, name: botName(botNameDisplay(botNameId, 'en')!), botNameId };
      });
      this.adopt({ ...created, players });
    } catch (err) {
      this._state.set(null);
      this._revealedSeatId.set(null);
      this._lastError.set(engineError(err));
    }
    this.scheduleBotIfDue();
  }

  // Dev scenarios: plays on from a prepared state instead of a fresh game. A bot due to act moves as usual.
  // A state with roles plays Identity; any other plays Guozhan.
  startFromState(state: GameState, mode: GameMode = 'vs-bots'): void {
    this.reset(mode);
    this.ctx = { registry: this.registry, mode: isIdentityState(state) ? identityMode : guozhanMode };
    this.adopt(state);
    this.scheduleBotIfDue();
  }

  // The dev animation lab: shows another state of the same game (its log grown by events, say) so the board
  // plays what is new. Nothing else changes: no new game, no bot scheduled.
  showState(state: GameState): void {
    this._state.set(state);
    this._lastError.set(null);
  }

  // Dev scenarios and the animation lab: stops the bots and the decision clock, so a game left on show does not keep moving.
  stop(): void {
    this._stopped.set(true);
    this.cancelBotTimer();
    this._botThinkingSeatId.set(null);
  }

  setTutorialHooks(hooks: TutorialHooks | null): void {
    this.hooks = hooks;
    this._tutorialActive.set(hooks !== null);
  }

  // A bot left waiting (the Tutorial had no move scripted for it) tries again, as a new step may script one.
  nudgeBots(): void {
    this.scheduleBotIfDue();
  }

  // The Tutorial leaves: no game stays behind, so nothing offers it as a game in progress.
  discardGame(): void {
    this.stop();
    this._state.set(null);
    this._revealedSeatId.set(null);
    this._lastError.set(null);
  }

  private reset(mode: GameMode): void {
    this._stopped.set(false);
    this.cancelBotTimer();
    this.botMemories.clear();
    this._moveStart.set(null);
    this._mode.set(mode);
    this.ctx = { registry: this.registry, mode: guozhanMode };
    this._gameNumber.update((n) => n + 1);
  }

  private adopt(state: GameState): void {
    this._state.set(state);
    this._revealedSeatId.set(this.humanSeatId());
    this._lastError.set(null);
  }

  reveal(seatId: string): void {
    this._revealedSeatId.set(seatId);
  }

  submit(action: Action): void {
    // A bot seat's moves come only from its own timer, never from the UI.
    const activeSeatId = this.activeSeatId();
    if (activeSeatId && this.botSeatIds().includes(activeSeatId)) return;
    if (!this.permitted(action)) return;
    if (this.apply(action)) this.scheduleBotIfDue();
  }

  // Closes a settled judgment, whoever holds the device: the engine has one acting seat, so it is
  // that seat's action, `by` the seat whose player pressed Close (null: nobody to name). A bot seat's
  // acknowledgement comes only from its own timer.
  closeJudgment(bySeatId: string | null): void {
    const seatId = this.activeSeatId();
    if (!this.judgmentSettled() || !seatId || this.botSeatIds().includes(seatId)) return;
    const action: Action = { kind: 'AcknowledgeJudgmentAction', seatId, ...(bySeatId ? { by: bySeatId } : {}) };
    if (!this.permitted(action)) return;
    if (this.apply(action)) this.scheduleBotIfDue();
  }

  // Resolves several actions as one move (e.g. a whole Discard phase): the
  // view is gated once afterwards, not between them. Stops at the first error.
  submitAll(actions: Action[]): void {
    const activeSeatId = this.activeSeatId();
    if (activeSeatId && this.botSeatIds().includes(activeSeatId)) return;
    const before = this._state();
    for (const action of actions) {
      if (!this.permitted(action) || !this.apply(action, false)) break;
    }
    if (before && this._state() !== before) this.keepMoveStart(before);
    this.regate();
    this.scheduleBotIfDue();
  }

  clearError(): void {
    this._lastError.set(null);
  }

  // Resolves one action; on success the next view is gated again in
  // pass-and-play, and stays on the human's seat in vs-bots.
  private apply(action: Action, regate = true): boolean {
    const state = this._state();
    if (!state) return false;
    let after: GameState;
    try {
      after = resolve(state, action, this.ctx).state;
      this._state.set(after);
      if (regate) {
        this.keepMoveStart(state);
        this.regate();
      }
      this._lastError.set(null);
    } catch (err) {
      this._lastError.set(engineError(err));
      return false;
    }
    this.hooks?.applied(action, after);
    return true;
  }

  // The Tutorial's action filter: with no hooks every action goes through.
  private permitted(action: Action): boolean {
    const state = this._state();
    if (!this.hooks) return true;
    const allowed = !!state && this.hooks.allows(action, state);
    if (!allowed) this._refusals.update((n) => n + 1);
    return allowed;
  }

  // Gates the next view in pass-and-play. Not once the game is over: the seat that made the last move
  // keeps its view, so the board plays that move out before Game Over.
  private regate(): void {
    if (this._state()?.result) return;
    this._revealedSeatId.set(this.humanSeatId());
  }

  private keepMoveStart(before: GameState): void {
    this._moveStart.set(this._mode() === 'pass-and-play' ? before : null);
  }

  private scheduleBotIfDue(): void {
    this.cancelBotTimer();
    if (this._stopped()) return;
    const state = this._state();
    const seatId = state && !state.result ? getActiveSeatId(state) : null;
    if (!state || !seatId || !this.botSeatIds().includes(seatId)) {
      this._botThinkingSeatId.set(null);
      return;
    }
    this._botThinkingSeatId.set(seatId);
    // The gate's effect schedules again once playback is idle.
    if (!this.gate.idle()) return;
    // A bot that may change a judgment waits for the animation before it too, while a person is still at the table.
    const personAlive = state.seats.some((s) => !s.eliminated && !this.botSeatIds().includes(s.id));
    const lead = describeDecision(state, seatId, getLegalActions(state, seatId, this.registry), 'bot', { leadIn: personAlive })?.leadInMs ?? 0;
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      // Playback began after this was armed: stay thinking, and the gate's effect arms a fresh delay once idle.
      if (!this.gate.idle()) return;
      this.runBot(seatId);
    }, (this.speed.speed() === 'instant' ? this.instantBotDelayMs : this.botDelayMs) + lead);
  }

  private runBot(seatId: string): void {
    const state = this._state();
    if (!state) return;
    let action: Action;
    try {
      const legal = getLegalActions(state, seatId, this.registry);
      if (this.hooks) {
        // A lesson scripts its bots: a seat with no scripted move waits, it does not fall back to the policy.
        const scripted = this.hooks.botMove(seatId, legal, state);
        if (!scripted) {
          this._botThinkingSeatId.set(null);
          return;
        }
        action = scripted;
      } else {
        const decision = ruleBasedPolicy.decide(
          botViewOf(state, seatId),
          seatId,
          legal,
          this.registry,
          this.botMemories.get(seatId) ?? null
        );
        this.botMemories.set(seatId, decision.memory);
        action = decision.action;
      }
    } catch (err) {
      this._lastError.set(engineError(err));
      this._botThinkingSeatId.set(null);
      return;
    }
    if (this.apply(action)) this.scheduleBotIfDue();
    else this._botThinkingSeatId.set(null);
  }

  private cancelBotTimer(): void {
    if (this.botTimer !== null) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }
}
