import { allHumanState } from './all-human-state.testing';
import { TestBed } from '@angular/core/testing';
import { GameService, TutorialHooks } from './game.service';
import { PlaybackGate } from './playback-gate.service';
import { PlaybackSpeed } from './playback-speed.service';
import { ruleBasedPolicy } from 'bots';
import { botNameIds, guozhanMaxSeats, guozhanMode, identityMaxSeats } from 'content';
import { Action, createGame, getLegalActions } from 'engine';
import { isIdentityState, roleOf } from './identity-state';
import { JUDGMENT_LEAD_IN_MS } from 'engine';
import { askToChange, settleJudgment } from './settled-judgment.testing';

function finishSelection(service: GameService): void {
  while (service.state()!.phase === 'GeneralSelection') {
    service.submit(service.legalActions()[0]);
  }
}

describe('GameService', () => {
  let service: GameService;

  beforeEach(() => {
    service = TestBed.inject(GameService);
  });

  it('starts with no game in progress', () => {
    expect(service.state()).toBeNull();
    expect(service.activeSeatId()).toBeNull();
    expect(service.legalActions()).toEqual([]);
  });

  it('startGame creates a game with the requested seat count', () => {
    service.startGame(4, 42, [], undefined, 'guozhan');

    const state = service.state();
    expect(state).not.toBeNull();
    expect(state!.seats).toHaveLength(4);
    expect(state!.seats.map((s) => s.id)).toEqual(['seat-0', 'seat-1', 'seat-2', 'seat-3']);
  });

  it('new games have the judgment notice on, unless a rule says otherwise', () => {
    service.startGame(3, 1, [], undefined, 'guozhan');
    expect(service.state()!.rules).toEqual({ judgmentNotice: true, logPasses: true, partnerReward: true });
    service.startFromState(allHumanState(service.registry, 5, 1, { firstRevealDraw: true }));
    expect(service.state()!.rules).toEqual({ firstRevealDraw: true, judgmentNotice: true, logPasses: true, partnerReward: true });
    service.startFromState(allHumanState(service.registry, 3, 1, { judgmentNotice: false }));
    expect(service.state()!.rules).toEqual({ judgmentNotice: false, logPasses: true, partnerReward: true });
  });

  it('starts new games with the partner reward on', () => {
    service.startGame(2, 1, [], undefined, 'guozhan');
    expect(service.state()!.rules?.partnerReward).toBe(true);
  });

  it('starts new games with logPasses on', () => {
    service.startGame(2, 1, [], undefined, 'guozhan');
    expect(service.state()!.rules?.logPasses).toBe(true);
  });

  describe('bot names', () => {
    const bots = () => service.state()!.players.filter((p) => p.kind === 'bot');

    it('gives each bot of a vs-bots game a distinct pool name, and leaves the person as typed', () => {
      service.startGame(5, 42, ['Hing'], undefined, 'guozhan');
      expect(bots()).toHaveLength(4);
      expect(new Set(bots().map((p) => p.botNameId)).size).toBe(4);
      for (const bot of bots()) {
        expect(botNameIds()).toContain(bot.botNameId);
        expect(bot.name).toMatch(/^\[Bot\] /);
      }
      const human = service.state()!.players.find((p) => p.kind === 'human')!;
      expect(human).toMatchObject({ seatId: 'seat-0', name: 'Hing' });
      expect(human.botNameId).toBeUndefined();
    });

    it('draws the same names for the same seed', () => {
      service.startGame(5, 42, [], undefined, 'guozhan');
      const first = bots().map((p) => p.botNameId);
      expect(first.every((id) => id !== undefined)).toBe(true);
      service.startGame(5, 42, [], undefined, 'guozhan');
      expect(bots().map((p) => p.botNameId)).toEqual(first);
    });

    it('does not touch the game itself: the seats, zones and RNG match a game with no bots', () => {
      service.startFromState(allHumanState(service.registry, 5, 42));
      const plain = service.state()!;
      service.startGame(5, 42, [], undefined, 'guozhan');
      const withBots = service.state()!;
      expect(withBots.rng).toEqual(plain.rng);
      expect(withBots.seats).toEqual(plain.seats);
      expect(withBots.zones).toEqual(plain.zones);
    });

    it('names the person Seat 0 when no name was typed, and gives them no bot name', () => {
      service.startGame(3, 42, [], undefined, 'guozhan');
      const person = service.state()!.players[0];
      expect([person.name, person.botNameId]).toEqual(['Seat 0', undefined]);
    });
  });

  it('startGame is deterministic for a given seed', () => {
    service.startGame(3, 7, [], undefined, 'guozhan');
    const first = service.state();

    service.startGame(3, 7, [], undefined, 'guozhan');
    const second = service.state();

    expect(JSON.stringify(second)).toEqual(JSON.stringify(first));
  });

  it('activeSeatId is the first seat still choosing during general selection', () => {
    service.startGame(2, 1, [], undefined, 'guozhan');
    expect(service.state()!.phase).toBe('GeneralSelection');
    expect(service.activeSeatId()).toBe('seat-0');
  });

  it('legalActions are the active seat’s ChooseGeneralsActions during selection', () => {
    service.startGame(2, 1, [], undefined, 'guozhan');
    const actions = service.legalActions();
    expect(actions.length).toBeGreaterThan(0);
    expect(actions.every((a) => a.kind === 'ChooseGeneralsAction' && a.seatId === 'seat-0')).toBe(true);
  });

  it('visibleState is Seat 0’s view: its own candidates, and the other seats’ hidden', () => {
    service.startGame(2, 1, [], undefined, 'guozhan');
    const visible = service.visibleState()!;
    expect(visible.generalSelection!.candidates['seat-0']).not.toContain('hidden');
    expect(visible.generalSelection!.candidates['seat-1']).toEqual(Array(7).fill('hidden'));
  });

  it('submit advances state on a legal action', () => {
    service.startFromState(allHumanState(service.registry, 2, 1));
    service.submit(service.legalActions()[0]);
    expect(service.lastError()).toBeNull();
    expect(service.activeSeatId()).toBe('seat-1');
  });

  it('submit sets lastError and leaves state unchanged when resolve() throws', () => {
    service.startGame(2, 1, [], undefined, 'guozhan');
    const stateBefore = service.state();
    service.submit({ kind: 'PassAction', seatId: 'seat-0', pendingResponseId: 'does-not-exist' });
    expect(service.lastError()?.detail).toContain('not legal during general selection');
    expect(service.state()).toBe(stateBefore);
  });

  it('completes general selection for every seat, rests in turn 1\'s Start window, then settles in its Play phase', () => {
    // Seed 1 deals a Guozhan (Kingdom Wars) table that is still running after selection. The Identity deck now plays Identity mode.
    service.startFromState(allHumanState(service.registry, 3, 1));
    finishSelection(service);
    expect(service.state()!.phase).toBe('Start');
    expect(service.state()!.turn.startWindow).toBe(true);
    expect(service.activeSeatId()).toBe('seat-0');
    service.submit(service.legalActions().find((a) => a.kind === 'ConfirmRevealsAction')!);
    const state = service.state()!;
    expect(state.phase).toBe('Play');
    expect(state.seats.every((s) => s.generals !== null)).toBe(true);
    expect(service.activeSeatId()).toBe('seat-0');
  });

  it('offers a new game from the error banner', () => {
    expect(service.offersNewGame).toBe(true);
  });

  it('exposes the mode’s seat cap', () => {
    expect(service.maxSeats).toBe(12);
  });

  it('startGame reports an over-cap table through lastError instead of throwing', () => {
    expect(() => service.startGame(service.maxSeats + 1, 1, [], undefined, 'guozhan')).not.toThrow();
    expect(service.state()).toBeNull();
    expect(service.lastError()?.detail).toContain(`between 2 and ${service.maxSeats} seats`);
  });

  it('clearError resets lastError without touching state', () => {
    service.startGame(2, 1, [], undefined, 'guozhan');
    const seatId = service.activeSeatId()!;
    service.submit({ kind: 'PassAction', seatId, pendingResponseId: 'nope' });
    expect(service.lastError()).not.toBeNull();

    const stateBefore = service.state();
    service.clearError();

    expect(service.lastError()).toBeNull();
    expect(service.state()).toBe(stateBefore);
  });
});

describe('GameService in vs-bots mode', () => {
  let service: GameService;

  beforeEach(() => {
    jest.useFakeTimers();
    service = TestBed.inject(GameService);
    service.botDelayMs = 0;
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  // Run pending bot moves until a human is to act (or the game ends).
  function flushBots(): void {
    for (let guard = 0; service.botThinkingSeatId() && guard < 50000; guard++) jest.runOnlyPendingTimers();
  }

  it('is the default: a game started without a mode seats Seat 0 against bots', () => {
    service.startGame(3, 1, [], undefined, 'guozhan');
    expect(service.state()!.players.map((p) => p.kind)).toEqual(['human', 'bot', 'bot']);
    expect(service.humanSeatId()).toBe('seat-0');
  });

  it('marks seat-0 human and every other seat a bot, and shows seat-0’s view without a gate', () => {
    service.startGame(3, 1, [], undefined, 'guozhan');
    expect(service.state()!.players.map((p) => p.kind)).toEqual(['human', 'bot', 'bot']);
    expect(service.humanSeatId()).toBe('seat-0');
    expect(service.botSeatIds()).toEqual(['seat-1', 'seat-2']);
    expect(service.visibleState()).not.toBeNull();
  });

  it('lets the human choose first, then the bots choose and play until the human must act', () => {
    service.startGame(3, 1, [], undefined, 'guozhan');
    expect(service.activeSeatId()).toBe('seat-0');
    expect(service.botThinkingSeatId()).toBeNull();
    service.submit(service.legalActions()[0]);
    expect(service.botThinkingSeatId()).toBe('seat-1');
    expect(service.legalActions()).toEqual([]); // Review Focus 4
    flushBots();
    const state = service.state()!;
    expect(state.phase).not.toBe('GeneralSelection');
    expect(state.seats.every((s) => s.generals !== null)).toBe(true);
    expect(state.result !== null || service.activeSeatId() === 'seat-0').toBe(true);
  });

  it('waits botDelayMs before each bot move', () => {
    service.botDelayMs = 700;
    service.startGame(3, 1, [], undefined, 'guozhan');
    service.submit(service.legalActions()[0]);
    jest.advanceTimersByTime(699);
    expect(service.state()!.seats[1].generals).toBeNull();
    jest.advanceTimersByTime(1);
    expect(service.state()!.seats[1].generals).not.toBeNull();
  });

  it('a bot waits while playback is busy', () => {
    const gate = TestBed.inject(PlaybackGate);
    service.botDelayMs = 600;
    gate.idle.set(false);
    service.startGame(3, 1, [], undefined, 'guozhan');
    service.submit(service.legalActions()[0]);
    TestBed.tick();
    expect(service.botThinkingSeatId()).toBe('seat-1');
    jest.advanceTimersByTime(10000);
    expect(service.state()!.seats[1].generals).toBeNull();
    gate.idle.set(true);
    TestBed.tick();
    jest.advanceTimersByTime(599);
    expect(service.state()!.seats[1].generals).toBeNull();
    jest.advanceTimersByTime(1);
    expect(service.state()!.seats[1].generals).not.toBeNull();
  });

  it('a bot armed while idle does not move if playback starts before its timer fires', () => {
    const gate = TestBed.inject(PlaybackGate);
    service.botDelayMs = 600;
    service.startGame(3, 1, [], undefined, 'guozhan');
    service.submit(service.legalActions()[0]); // arms the timer while idle
    gate.idle.set(false);
    TestBed.tick();
    jest.advanceTimersByTime(10000);
    expect(service.state()!.seats[1].generals).toBeNull();
    expect(service.botThinkingSeatId()).toBe('seat-1');
    gate.idle.set(true);
    TestBed.tick();
    jest.advanceTimersByTime(599);
    expect(service.state()!.seats[1].generals).toBeNull();
    jest.advanceTimersByTime(1);
    expect(service.state()!.seats[1].generals).not.toBeNull();
  });

  it('the bot delay is 1500 ms at Instant', () => {
    expect(service.instantBotDelayMs).toBe(1500);
    TestBed.inject(PlaybackSpeed).speed.set('instant');
    service.startGame(3, 1, [], undefined, 'guozhan');
    service.submit(service.legalActions()[0]);
    jest.advanceTimersByTime(1499);
    expect(service.state()!.seats[1].generals).toBeNull();
    jest.advanceTimersByTime(1);
    expect(service.state()!.seats[1].generals).not.toBeNull();
  });

  it('hands a bot’s Slash to the human to answer', () => {
    service.startGame(2, 1, [], undefined, 'guozhan');
    let answered = false;
    for (let step = 0; step < 5000 && !service.state()!.result && !answered; step++) {
      if (service.botThinkingSeatId()) { jest.runOnlyPendingTimers(); continue; }
      const pending = service.state()!.pendingResponse;
      if (pending?.respondingSeatId === 'seat-0') {
        expect(service.legalActions().some((a) => a.kind === 'PassAction')).toBe(true);
        answered = true;
        break;
      }
      const legal = service.legalActions();
      // A bot's skill can ask the human to pick cards (a SelectAction offers no ids of its own): take the first eligible ones.
      const selection = service.state()!.pendingSelection;
      const select = legal.find((a) => a.kind === 'SelectAction');
      if (selection && select) {
        service.submit({ ...select, ids: selection.eligibleIds.slice(0, selection.min) });
        continue;
      }
      service.submit(legal.find((a) => a.kind === 'EndPhaseAction') ?? legal[0]);
    }
    expect(answered).toBe(true);
  });

  it('plays on to a result even if the human only ends phases and passes, then stops (Review Focus 1)', () => {
    service.startGame(3, 2, [], undefined, 'guozhan');
    for (let step = 0; step < 200000 && !service.state()!.result; step++) {
      if (service.botThinkingSeatId()) { jest.runOnlyPendingTimers(); continue; }
      const legal = service.legalActions();
      service.submit(legal.find((a) => a.kind === 'EndPhaseAction' || a.kind === 'PassAction') ?? legal[0]);
    }
    expect(service.state()!.result).not.toBeNull();
    expect(service.botThinkingSeatId()).toBeNull();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('ignores a move submitted for a bot seat while that bot is due to act', () => {
    service.startGame(3, 1, [], undefined, 'guozhan');
    service.submit(service.legalActions()[0]);
    const before = service.state();
    const botMove = getLegalActions(before!, 'seat-1', service.registry)[0];
    service.submit(botMove);
    expect(service.state()).toBe(before);
    expect(service.botThinkingSeatId()).toBe('seat-1');
    // The bot's own timer is still pending (Angular's scheduler adds timers of its own, so no count).
    jest.advanceTimersByTime(1);
    expect(service.state()!.seats[1].generals).not.toBeNull();
  });

  it('cancels a pending bot move when a new game starts (Review Focus 2)', () => {
    service.startGame(3, 1, [], undefined, 'guozhan');
    service.submit(service.legalActions()[0]);
    expect(service.botThinkingSeatId()).toBe('seat-1');
    service.startFromState(allHumanState(service.registry, 2, 5));
    const fresh = service.state();
    jest.advanceTimersByTime(10000);
    expect(service.state()).toBe(fresh);
    expect(service.botThinkingSeatId()).toBeNull();
  });

  it('stops the bots and reports the error when a bot move throws (Review Focus 3)', () => {
    service.startGame(3, 1, [], undefined, 'guozhan');
    jest.spyOn(ruleBasedPolicy, 'decide').mockImplementation(() => {
      throw new Error('bot exploded');
    });
    service.submit(service.legalActions()[0]);
    jest.runOnlyPendingTimers();
    expect(service.lastError()?.detail).toContain('bot exploded');
    expect(service.botThinkingSeatId()).toBeNull();
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('GameService: a settled judgment', () => {
  let service: GameService;
  const acknowledged = () => service.state()!.log.find((e) => e.kind === 'JudgmentAcknowledgedEvent');

  beforeEach(() => {
    jest.useFakeTimers();
    service = TestBed.inject(GameService);
    service.botDelayMs = 700;
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('closeJudgment closes it as the acting seat, with by, in vs-bots', () => {
    service.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
    settleJudgment(service);
    expect(service.judgmentSettled()).toBe(true);
    expect(service.activeSeatId()).toBe('seat-0');
    service.closeJudgment('seat-0');
    expect(service.judgmentSettled()).toBe(false);
    expect(service.state()).not.toHaveProperty('judgmentView');
    expect(acknowledged()).toEqual({ kind: 'JudgmentAcknowledgedEvent', seatId: 'seat-0', by: 'seat-0', source: 'close' });
  });

  it("makes a bot's decision to change a judgment wait for the animation as well as its delay", () => {
    service.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
    askToChange(service, 'seat-1');
    jest.advanceTimersByTime(JUDGMENT_LEAD_IN_MS.head + 700 - 1);
    expect(service.state()!.pendingChoice).toBeDefined();
    jest.advanceTimersByTime(1);
    expect(service.state()!.pendingChoice).toBeUndefined();
  });

  it('publicState masks every hand and unrevealed General, even the acting seat’s', () => {
    service.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
    settleJudgment(service);
    const raw = service.state()!;
    const publicView = service.publicState()!;
    const handOf = (state: typeof raw, seatId: string) => state.zones.find((z) => z.id === `${seatId}:hand`)!.cards;
    expect(handOf(raw, 'seat-0').length).toBeGreaterThan(0);
    expect(handOf(publicView, 'seat-0').every((c) => c.definitionId === 'hidden')).toBe(true);
    expect(handOf(publicView, 'seat-0')).toHaveLength(handOf(raw, 'seat-0').length);
    expect(publicView.judgmentView).toBeDefined();
  });

  it('publicState is null without a game', () => {
    expect(TestBed.inject(GameService).publicState()).toBeNull();
  });

  it('canCloseJudgment is true for the human, false when a bot acts or nothing is settled', () => {
    service.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
    expect(service.canCloseJudgment()).toBe(false);
    settleJudgment(service);
    expect(service.canCloseJudgment()).toBe(true);
    service.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
    settleJudgment(service, ['seat-0']);
    expect(service.canCloseJudgment()).toBe(false);
  });

  it('does nothing when nothing is settled', () => {
    service.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
    const before = service.state();
    service.closeJudgment('seat-0');
    expect(service.state()).toBe(before);
    expect(service.judgmentSettled()).toBe(false);
  });

  it('with no human left, a bot closes it after the bot delay, and the UI cannot', () => {
    service.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
    settleJudgment(service, ['seat-0']);
    expect(service.activeSeatId()).toBe('seat-1');
    expect(service.botThinkingSeatId()).toBe('seat-1');
    service.closeJudgment('seat-1');
    expect(service.judgmentSettled()).toBe(true);
    jest.advanceTimersByTime(699);
    expect(service.judgmentSettled()).toBe(true);
    jest.advanceTimersByTime(1);
    expect(service.judgmentSettled()).toBe(false);
    expect(acknowledged()).toEqual({ kind: 'JudgmentAcknowledgedEvent', seatId: 'seat-1', source: 'close' });
  });
});


describe('GameService seat ranges and Guozhan', () => {
  let service: GameService;

  beforeEach(() => {
    service = TestBed.inject(GameService);
  });

  it('maxSeatsFor and minSeatsFor give 2..max for Guozhan and 4..identityMaxSeats for Identity', () => {
    expect(service.minSeatsFor('guozhan')).toBe(2);
    expect(service.maxSeatsFor('guozhan')).toBe(guozhanMaxSeats(service.registry));
    expect(service.minSeatsFor('identity')).toBe(4);
    expect(service.maxSeatsFor('identity')).toBe(identityMaxSeats(service.registry));
    expect(service.minSeatsFor('landlord')).toBe(3);
    expect(service.maxSeatsFor('landlord')).toBe(3);
    // The existing field stays the default deck's cap.
    expect(service.maxSeats).toBe(service.maxSeatsFor('guozhan'));
  });

  it('a seat count outside the range reports an error instead of throwing', () => {
    expect(() => service.startGame(3, 1, [], { deck: 'identity' }, 'identity')).not.toThrow();
    expect(service.state()).toBeNull();
    expect(service.lastError()?.detail).toContain('Identity needs between 4 and');
    const over = identityMaxSeats(service.registry) + 1;
    expect(() => service.startGame(over, 1, [], { deck: 'identity' }, 'identity')).not.toThrow();
    expect(service.state()).toBeNull();
    expect(service.lastError()).not.toBeNull();
    expect(() => service.startGame(1, 1, [], undefined, 'guozhan')).not.toThrow();
    expect(service.state()).toBeNull();
    expect(service.lastError()).not.toBeNull();
  });

  it('a Guozhan game is created exactly as before', () => {
    const rules = { judgmentNotice: true, logPasses: true, partnerReward: true };
    service.startFromState(allHumanState(service.registry, 4, 42, { firstRevealDraw: true }));
    const expected = createGame(guozhanMode, service.registry, ['seat-0', 'seat-1', 'seat-2', 'seat-3'], 42, { firstRevealDraw: true, ...rules });
    const state = service.state()!;
    expect(state).toEqual({ ...expected, players: expected.players.map((p) => ({ ...p, kind: 'human' })) });
    expect(state.rules).toEqual({ firstRevealDraw: true, ...rules });
    expect(isIdentityState(state)).toBe(false);
  });
});

describe('GameService in Hulao Gate mode', () => {
  let service: GameService;
  beforeEach(() => {
    jest.useFakeTimers();
    service = TestBed.inject(GameService);
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('has exactly 4 seats', () => {
    expect(service.minSeatsFor('hulao-gate')).toBe(4);
    expect(service.maxSeatsFor('hulao-gate')).toBe(4);
  });

  it('startGame makes the chosen seat Lü Bu, with no reveal bonus or partner reward, and a single-General rule set', () => {
    service.startGame(4, 1, [], { deck: 'identity', lubuSeatId: 'seat-2', firstRevealDraw: true, partnerReward: true }, 'hulao-gate');
    expect(service.lastError()).toBeNull();
    const state = service.state()!;
    expect(state.seats.find((s) => s.id === 'seat-2')!.role).toBe('lubu');
    expect(state.seats.map((s) => s.role).sort()).toEqual(['center', 'lubu', 'marshal', 'vanguard']);
    expect(state.rules).toEqual({ deck: 'identity', lubuSeatId: 'seat-2', judgmentNotice: true, logPasses: true });
  });

  it('startFromState resolves a Hulao Gate state under its mode', () => {
    service.startGame(4, 1, [], { deck: 'identity', lubuSeatId: 'seat-0' }, 'hulao-gate');
    const state = service.state()!;
    service.startFromState(state);
    expect(service.lastError()).toBeNull();
    expect(service.state()!.seats.find((s) => s.role === 'lubu')).toBeDefined();
  });
});

describe('GameService in Landlord mode', () => {
  let service: GameService;
  beforeEach(() => {
    jest.useFakeTimers();
    service = TestBed.inject(GameService);
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('startGame with the landlord mode makes the Landlord seat, with no reveal bonus or partner reward', () => {
    service.startGame(3, 1, [], { deck: 'identity', landlordSeatId: 'seat-0', firstRevealDraw: true, partnerReward: true }, 'landlord');
    expect(service.lastError()).toBeNull();
    const state = service.state()!;
    expect(state.seats.find((s) => s.id === 'seat-0')!.role).toBe('landlord');
    expect(state.rules).toEqual({ deck: 'identity', landlordSeatId: 'seat-0', judgmentNotice: true, logPasses: true });
  });

  it('startFromState resolves a Landlord state under the Landlord mode: the Landlord gains Soar and Domineer and 1 max HP on choosing', () => {
    service.startGame(3, 1, [], { deck: 'identity', landlordSeatId: 'seat-0' }, 'landlord');
    service.startFromState(service.state()!);
    expect(service.lastError()).toBeNull();
    const choose = service.legalActions().find((a) => a.kind === 'ChooseGeneralsAction')!;
    service.submit(choose);
    expect(service.lastError()).toBeNull();
    const seat = service.state()!.seats.find((s) => s.id === 'seat-0')!;
    const printed = service.registry.generals.get(seat.generals!.main.generalDefinitionId)!.maxHp;
    // Only the Landlord mode grants these (Identity's Lord bonus is not +1 at 3 seats and grants no skills).
    expect(seat.gainedSkills).toEqual(expect.arrayContaining([{ slot: 'main', skillId: 'soar' }, { slot: 'main', skillId: 'domineer' }]));
    expect(seat.maxCombinedHp).toBe(printed + 1);
  });
});

describe('GameService in Identity mode', () => {
  let service: GameService;
  const identity = { deck: 'identity' as const };
  const lordOf = () => service.state()!.seats.find((s) => s.role === 'lord')!.id;

  beforeEach(() => {
    jest.useFakeTimers();
    service = TestBed.inject(GameService);
    service.botDelayMs = 0;
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  function flushBots(): void {
    for (let guard = 0; service.botThinkingSeatId() && guard < 50000; guard++) jest.runOnlyPendingTimers();
  }

  // Starts a 5-seat vs-bots Identity game on the first seed whose Lord matches.
  function startWhere(lordIsHuman: boolean): void {
    for (let seed = 1; seed < 200; seed++) {
      service.startGame(5, seed, [], identity, 'identity');
      if ((lordOf() === 'seat-0') === lordIsHuman) return;
    }
    throw new Error('no seed found');
  }

  it("an Identity vs-bots game starts with roles dealt and the human's own role visible in its view", () => {
    service.startGame(5, 3, [], identity, 'identity');
    const state = service.state()!;
    expect(service.lastError()).toBeNull();
    expect(isIdentityState(state)).toBe(true);
    expect(state.generalSelection!.generalsPerSeat).toBe(1);
    expect(state.rules).toEqual({ deck: 'identity', judgmentNotice: true, logPasses: true });
    const view = service.visibleState()!;
    const lord = lordOf();
    for (const seat of view.seats) {
      if (seat.id === 'seat-0' || seat.id === lord) expect(seat.role).toBe(roleOf(state, seat.id));
      else expect(seat.role).toBeUndefined();
    }
    expect(roleOf(view, 'seat-0')).toBeDefined();
  });

  it('drops the Guozhan-only rules from an Identity game', () => {
    service.startFromState(allHumanState(service.registry, 5, 3, { ...identity, firstRevealDraw: true, partnerReward: true }));
    expect(service.state()!.rules).toEqual({ deck: 'identity', judgmentNotice: true, logPasses: true });
  });

  it('the Lord chooses first (activeSeatId is the Lord seat) and bots then choose: the human is the Lord', () => {
    startWhere(true);
    expect(service.activeSeatId()).toBe('seat-0');
    expect(service.botThinkingSeatId()).toBeNull();
    expect(service.legalActions().length).toBeGreaterThan(0);
    service.submit(service.legalActions()[0]);
    expect(service.lastError()).toBeNull();
    expect(service.state()!.seats[0].generals).not.toBeNull();
    expect(service.botThinkingSeatId()).toBe('seat-1');
    flushBots();
    expect(service.state()!.phase).not.toBe('GeneralSelection');
    expect(service.state()!.seats.every((s) => s.generals !== null)).toBe(true);
  });

  it('the Lord chooses first (activeSeatId is the Lord seat) and bots then choose: a bot is the Lord', () => {
    startWhere(false);
    const lord = lordOf();
    expect(service.activeSeatId()).toBe(lord);
    expect(service.botThinkingSeatId()).toBe(lord);
    expect(service.legalActions()).toEqual([]);
    jest.runOnlyPendingTimers();
    expect(service.lastError()).toBeNull();
    const lordSeat = service.state()!.seats.find((s) => s.id === lord)!;
    expect(lordSeat.generals).not.toBeNull();
    // The human chooses next, with no bot moving meanwhile.
    expect(service.activeSeatId()).toBe('seat-0');
    expect(service.botThinkingSeatId()).toBeNull();
    // The Lord's pick stays hidden from the human until the game starts.
    expect(service.visibleState()!.seats.find((s) => s.id === lord)!.generals!.main.generalDefinitionId).toBe('hidden');
    service.submit(service.legalActions()[0]);
    flushBots();
    expect(service.state()!.phase).not.toBe('GeneralSelection');
    expect(service.state()!.seats.every((s) => s.generals !== null)).toBe(true);
  });

  it('a vs-bots Identity game plays to a result with the human passing every optional decision', () => {
    service.startGame(5, 2, [], identity, 'identity');
    for (let step = 0; step < 200000 && !service.state()!.result; step++) {
      if (service.botThinkingSeatId()) { jest.runOnlyPendingTimers(); continue; }
      expect(service.lastError()).toBeNull();
      const legal = service.legalActions();
      const pass = legal.find((a) => a.kind === 'EndPhaseAction' || a.kind === 'PassAction' || a.kind === 'CancelSelectionAction');
      const pending = service.state()!.pendingSelection;
      // A selection that must pick cards takes the first ones it allows (the legal list holds an empty pick).
      const arranging = service.state()!.pendingArrangement;
      if (!pass && pending && legal[0].kind === 'SelectAction') service.submit({ ...legal[0], ids: pending.eligibleIds.slice(0, pending.min) });
      // An arrangement (Astrology) keeps all its cards on top, in order.
      else if (!pass && arranging && legal[0].kind === 'ArrangeCardsAction') service.submit({ ...legal[0], top: arranging.cardInstanceIds, bottom: [] });
      else service.submit(pass ?? legal[0]);
    }
    const result = service.state()!.result!;
    expect(result).not.toBeNull();
    expect(result.winningSide).toBeDefined();
    expect(Object.keys(result.seatRoles!).sort()).toEqual(['seat-0', 'seat-1', 'seat-2', 'seat-3', 'seat-4']);
    expect(service.botThinkingSeatId()).toBeNull();
  });

  it('startFromState plays an Identity state with the Identity rules', () => {
    service.startGame(5, 2, [], identity, 'identity');
    const dealt = service.state()!;
    const allBots = { ...dealt, players: dealt.players.map((p) => ({ ...p, kind: 'bot' as const })) };
    service.startGame(4, 1, [], undefined, 'guozhan');
    service.startFromState(allBots);
    flushBots();
    expect(service.lastError()).toBeNull();
    expect(service.state()!.result?.seatRoles).toBeDefined();
  });
});

describe('GameService.startFromState', () => {
  let service: GameService;

  beforeEach(() => {
    jest.useFakeTimers();
    service = TestBed.inject(GameService);
    service.botDelayMs = 0;
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('loads the given state as a new game', () => {
    service.startGame(3, 1, [], undefined, 'guozhan');
    const loaded = { ...service.state()!, rules: { judgmentNotice: false } };
    const before = service.gameNumber();

    service.startFromState(loaded);

    expect(service.state()).toBe(loaded);
    expect(service.gameNumber()).toBe(before + 1);
  });

  it('plays Seat 0 as the human and every bot player as a bot (the Tutorial and dev scenarios)', () => {
    service.startGame(4, 1, [], undefined, 'guozhan');
    const loaded = service.state()!;
    service.startFromState(loaded);
    expect(service.humanSeatId()).toBe('seat-0');
    expect(service.botSeatIds()).toEqual(loaded.players.filter((p) => p.kind === 'bot').map((p) => p.seatId));
    expect(service.botSeatIds()).toEqual(['seat-1', 'seat-2', 'seat-3']);
  });

  it('starts the bot timer when a bot is due to act', () => {
    service.startGame(3, 1, [], undefined, 'guozhan');
    service.submit(service.legalActions()[0]);
    const botDue = service.state()!;
    expect(service.activeSeatId()).toBe('seat-1');

    service.startGame(3, 2, [], undefined, 'guozhan');
    service.startFromState(botDue);
    expect(service.botThinkingSeatId()).toBe('seat-1');
    jest.runOnlyPendingTimers();

    expect(service.state()!.seats[1].generals).not.toBeNull();
  });
});

describe('GameService.stop', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('cancels a pending bot move and stops the bot thinking', () => {
    const service = TestBed.inject(GameService);
    service.botDelayMs = 0;
    service.startGame(3, 1, [], undefined, 'guozhan');
    service.submit(service.legalActions()[0]);
    expect(service.botThinkingSeatId()).toBe('seat-1');
    const before = service.state();

    service.stop();
    jest.runOnlyPendingTimers();

    expect(service.botThinkingSeatId()).toBeNull();
    expect(service.state()).toBe(before);
  });
});

describe('GameService.showState', () => {
  it('swaps the state without starting a new game', () => {
    const service = TestBed.inject(GameService);
    service.startGame(3, 1, [], undefined, 'guozhan');
    const state = service.state()!;
    const number = service.gameNumber();
    const next = { ...state, log: [...state.log] };

    service.showState(next);

    expect(service.state()).toBe(next);
    expect(service.gameNumber()).toBe(number);
    expect(service.botThinkingSeatId()).toBeNull();
  });
});

describe('GameService tutorial hooks', () => {
  let service: GameService;
  // A vs-bots game on its way: the human's first General selection is open.
  const start = () => service.startGame(3, 1, [], undefined, 'guozhan');
  const refuseAll = (): TutorialHooks => ({ allows: jest.fn(() => false), botMove: jest.fn(() => null), applied: jest.fn() });

  beforeEach(() => {
    jest.useFakeTimers();
    service = TestBed.inject(GameService);
    service.botDelayMs = 0;
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('is inactive until hooks are set, and again once they are cleared', () => {
    expect(service.tutorialActive()).toBe(false);
    service.setTutorialHooks(refuseAll());
    expect(service.tutorialActive()).toBe(true);
    service.setTutorialHooks(null);
    expect(service.tutorialActive()).toBe(false);
  });

  it('refuses a human action the hooks do not allow, leaving the state unchanged and no error', () => {
    start();
    const hooks = refuseAll();
    service.setTutorialHooks(hooks);
    const before = service.state();
    const action = service.legalActions()[0];

    service.submit(action);

    expect(service.state()).toBe(before);
    expect(service.lastError()).toBeNull();
    expect(hooks.allows).toHaveBeenCalledWith(action, before);
  });

  it('counts each refusal, so a window that closed on a refused action can open again', () => {
    start();
    expect(service.refusals()).toBe(0);
    service.setTutorialHooks(refuseAll());
    service.submit(service.legalActions()[0]);
    service.submit(service.legalActions()[0]);
    expect(service.refusals()).toBe(2);
  });

  it('does not count an allowed action as a refusal', () => {
    start();
    service.setTutorialHooks({ allows: () => true, botMove: () => null, applied: jest.fn() });
    service.submit(service.legalActions()[0]);
    expect(service.refusals()).toBe(0);
  });

  it('refuses a whole submitAll when its first action is not allowed', () => {
    start();
    service.setTutorialHooks(refuseAll());
    const before = service.state();

    service.submitAll([service.legalActions()[0]]);

    expect(service.state()).toBe(before);
    expect(service.lastError()).toBeNull();
  });

  it('refuses closeJudgment when the hooks do not allow the acknowledgement', () => {
    service.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
    settleJudgment(service);
    service.setTutorialHooks(refuseAll());

    service.closeJudgment('seat-0');

    expect(service.judgmentSettled()).toBe(true);
  });

  it('applies an allowed human action and reports it once, with the state after it', () => {
    start();
    const applied = jest.fn();
    service.setTutorialHooks({ allows: () => true, botMove: () => null, applied });
    const before = service.state();

    service.submit(service.legalActions()[0]);

    expect(service.state()).not.toBe(before);
    expect(applied).toHaveBeenCalledTimes(1);
    expect(applied.mock.calls[0][1]).toBe(service.state());
    expect(applied.mock.calls[0][0].seatId).toBe('seat-0');
  });

  it('takes a due bot’s move from botMove instead of the rule-based policy, and reports it', () => {
    start();
    service.submit(service.legalActions()[0]);
    expect(service.activeSeatId()).toBe('seat-1');
    const applied = jest.fn();
    const botMove = jest.fn((_seatId: string, legal: Action[]) => legal[legal.length - 1]);
    service.setTutorialHooks({ allows: () => true, botMove, applied });
    const before = service.state()!;
    const legal = getLegalActions(before, 'seat-1', service.registry);

    service.startFromState(before);
    jest.runOnlyPendingTimers();

    expect(botMove).toHaveBeenNthCalledWith(1, 'seat-1', legal, before);
    expect(applied.mock.calls[0][0]).toEqual(legal[legal.length - 1]);
    // Every bot move that ran was the scripted one, and each was reported once.
    expect(applied).toHaveBeenCalledTimes(botMove.mock.calls.length);
  });

  it('leaves a bot waiting, with no fall back to the rule-based policy, when botMove returns null', () => {
    start();
    service.submit(service.legalActions()[0]);
    const before = service.state()!;
    const botMove = jest.fn(() => null);
    service.setTutorialHooks({ allows: () => true, botMove, applied: jest.fn() });

    service.startFromState(before);
    jest.runOnlyPendingTimers();

    expect(botMove).toHaveBeenCalledTimes(1);
    expect(service.state()).toBe(before);
    expect(service.botThinkingSeatId()).toBeNull();
  });

  it('nudgeBots sets a bot that was left waiting going again once botMove has a move for it', () => {
    start();
    service.submit(service.legalActions()[0]);
    const before = service.state()!;
    let script: Action | null = null;
    const botMove = jest.fn(() => script);
    service.setTutorialHooks({ allows: () => true, botMove, applied: jest.fn() });
    service.startFromState(before);
    jest.runOnlyPendingTimers();
    expect(service.state()).toBe(before);

    script = getLegalActions(before, 'seat-1', service.registry)[0];
    service.nudgeBots();
    jest.runOnlyPendingTimers();

    expect(service.state()).not.toBe(before);
  });

  it('discardGame empties the game and cancels a pending bot move', () => {
    start();
    service.submit(service.legalActions()[0]);
    expect(service.botThinkingSeatId()).toBe('seat-1');

    service.discardGame();
    jest.runOnlyPendingTimers();

    expect(service.state()).toBeNull();
    expect(service.activeSeatId()).toBeNull();
    expect(service.visibleState()).toBeNull();
    expect(service.botThinkingSeatId()).toBeNull();
  });
});
