import { aimedAt, allHumanState, toPlayPhaseOfSeat1 } from '../all-human-state.testing';
import { pickRandomAction, ruleBasedPolicy } from 'bots';
import { preloadedCardArtCount } from './card-art-preload';
import { Router } from '@angular/router';
import { Component, WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogState } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { I18n } from '../i18n/i18n.service';
import { DecisionDock } from './decision-dock';
import { AskDialog } from './ask-dialog';
import { NOTICE_ENTRY_MS, NOTICE_SECONDS } from './resolution-notice-dialog';
import { JudgmentDialog } from './judgment-dialog';
import { askToChange, askToContinue, settleJudgment } from '../settled-judgment.testing';
import { cardIdDisplayName, generalDisplayName, roleDisplayName, seatName } from '../labels';
import { spriteDurationMs } from './sprite-plan';
import { ScreenWakeLock } from '../screen-wake-lock.service';
import { GameBoard } from './game-board';
import { FEATURE_FLAGS, featureFlagsFor } from '../feature-flags';
import { AUTO_PASS_WINDOWS, AutoPassWindow } from './auto-pass-window';
import { ResponseDialog } from './response-dialog';
import { BattlefieldBackgrounds } from '../battlefield-background.service';
import { GameService } from '../game.service';
import { PlaybackSpeed } from '../playback-speed.service';
import { PlaybackDirector } from './playback/playback-director';
import { SeatTile } from './seat-tile';
import { CompeteDialog } from './compete-dialog';
import { MusicService, SoundEffects } from '../music.service';
import { SpritePreload } from '../sprite-preload.service';
import { Action, colourBarredFlag, GameRules, GameState, Kingdom, cardsOverHandLimit, createRng } from 'engine';
import { GeneralSelection } from './general-selection';
import { HandView } from './hand-view';
import { cardDefinitionId } from '../labels';
import { EFFECT_URLS, MUSIC_PLAYER_FACTORY } from '../music.service';
import { PLAY_BOARD_SCENARIOS } from '../dev/scenarios/play-board';
import { equip, placeJudgment } from '../scenario-kit/recipe';
import { clearDisplayMode, setWindowSize, stubDisplayMode } from '../layout.testing';

@Component({ template: 'info' })
class InfoProbe {}

// Selection through to the first Play phase: a human seat with a hidden General
// first rests in its Start window, which Confirm (ConfirmRevealsAction) closes.
function finishSelection(gameService: GameService): void {
  while (gameService.state()!.phase === 'GeneralSelection') {
    gameService.submit(gameService.legalActions()[0]);
  }
  if (gameService.state()!.turn.startWindow) {
    gameService.submit(gameService.legalActions().find((a) => a.kind === 'ConfirmRevealsAction')!);
  }
}


// Whether the state waits on the target's own answer to a damage card (a Slash's
// Dodge window or a Duel's), not on a Wuxie question or an ability's ask.
function waitsOnDamageAnswer(state: GameState): boolean {
  const reason = state.pendingResponse?.reason;
  return !!state.pendingResponse && !state.pendingChoice && (!reason || reason.kind === 'card-effect');
}

// A two-seat all-human deal on `seed`, played by hand to Seat 1's Play phase. Returns Seat 1's Slash or Duel at Seat 0,
// if it has one.
function seat1AimsAtSeat0(gameService: GameService, seed: number): Action | undefined {
  gameService.startFromState(allHumanState(gameService.registry, 2, seed));
  finishSelection(gameService);
  toPlayPhaseOfSeat1(gameService);
  return aimedAt(gameService, 'seat-0');
}

// The first seed where Seat 1's aimed Slash or Duel waits on Seat 0's own answer (not a Wuxie question or an ask).
function seedWhereSeat0Answers(gameService: GameService): number {
  for (let seed = 1; seed < 100; seed++) {
    const aimed = seat1AimsAtSeat0(gameService, seed);
    if (!aimed) continue;
    gameService.submit(aimed);
    if (waitsOnDamageAnswer(gameService.state()!) && gameService.activeSeatId() === 'seat-0') return seed;
  }
  throw new Error('no seed gave Seat 1 a play that Seat 0 answers');
}

describe('GameBoard', () => {
  afterEach(() => Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 }));
  let gameService: GameService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GameBoard],
      providers: [provideRouter([{ path: 'setup', children: [] }])],
    }).compileComponents();
    gameService = TestBed.inject(GameService);
    // Not about playback: the board shows each new state at once (ruling R1).
    TestBed.inject(PlaybackSpeed).speed.set('instant');
  });

  it('starts fetching the sprite sheets when the board is created, so the first hit has its picture', () => {
    const start = jest.spyOn(TestBed.inject(SpritePreload), 'start').mockImplementation(() => undefined);
    TestBed.createComponent(GameBoard);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('does not keep the screen on when no game is in progress', () => {
    const hold = jest.spyOn(TestBed.inject(ScreenWakeLock), 'hold');
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    expect(hold).not.toHaveBeenCalled();
  });

  it('shows a fallback message and a link back to /setup when no game is in progress', () => {
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('No game in progress.');
    const link = el.querySelector('a[href="/setup"]');
    expect(link).not.toBeNull();
    expect(el.querySelector('app-action-list')).toBeNull();
    expect(el.querySelector('app-game-over')).toBeNull();
  });

  it('offers the Battlefield menu only while the battlefield is on screen', () => {
    const backgrounds = TestBed.inject(BattlefieldBackgrounds);
    const idle = TestBed.createComponent(GameBoard);
    idle.detectChanges();
    expect(backgrounds.available()).toBe(false);
    idle.destroy();

    gameService.startFromState(allHumanState(gameService.registry, 3, 1));
    finishSelection(gameService);
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-round-table')).not.toBeNull();
    expect(backgrounds.available()).toBe(true);
    fixture.destroy();
    expect(backgrounds.available()).toBe(false);
  });

  it('shows the general selection view, not the action list, during GeneralSelection', () => {
    gameService.startFromState(allHumanState(gameService.registry, 2, 1));
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-general-selection')).not.toBeNull();
    expect(el.querySelector('app-action-list')).toBeNull();
    expect(el.querySelectorAll('app-general-selection [data-general-id]')).toHaveLength(7);
  });

  it('tells the selection view which seat is choosing', () => {
    gameService.startGame(3, 1, [], undefined, 'guozhan');
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-general-selection h2')!.textContent).toContain('Seat 0, Choose your Generals');
    expect(el.querySelector('app-general-selection .progress')).toBeNull();
  });

  it('submits the chosen generals', () => {
    gameService.startFromState(allHumanState(gameService.registry, 2, 1));
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();

    const selection = fixture.debugElement.query(By.directive(GeneralSelection)).componentInstance as GeneralSelection;
    selection.chosen.emit(gameService.legalActions()[0] as import('engine').ChooseGeneralsAction);
    fixture.detectChanges();

    expect(gameService.state()!.seats[0].generals).not.toBeNull();
    expect(gameService.activeSeatId()).toBe('seat-1');
  });

  it('shows the action list once every seat has chosen and the active seat is revealed', () => {
    gameService.startFromState(allHumanState(gameService.registry, 2, 1));
    finishSelection(gameService);
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-general-selection')).toBeNull();
    expect(el.querySelector('app-action-list')).not.toBeNull();
  });

  it('opens the Start popup listing the hidden Generals; Confirm reveals the ticked ones and starts the turn', async () => {
    gameService.startFromState(allHumanState(gameService.registry, 2, 1));
    while (gameService.state()!.phase === 'GeneralSelection') gameService.submit(gameService.legalActions()[0]);
    expect(gameService.state()!.turn.startWindow).toBe(true);
    const seatId = gameService.activeSeatId()!;
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    // No Reveal buttons on the avatar and no Continue / End Phase buttons: the popup is the only way.
    expect(el.querySelectorAll('app-seat-avatar button.reveal')).toHaveLength(0);
    const buttons = [...el.querySelectorAll('app-action-list button')].map((b) => b.textContent!.trim());
    expect(buttons).not.toContain('Continue');
    expect(buttons).not.toContain('End Phase');
    const overlay = document.querySelector('.cdk-overlay-container') as HTMLElement;
    const dialog = overlay.querySelector('app-start-reveal-dialog')!;
    expect(dialog).not.toBeNull();
    expect(dialog.querySelector('h2')!.textContent).toContain('Reveal Generals');
    const rows = [...dialog.querySelectorAll('button.general')] as HTMLButtonElement[];
    expect(rows.map((r) => r.getAttribute('data-slot'))).toEqual(['main', 'deputy']);

    rows[1].click();
    fixture.detectChanges();
    (dialog.querySelector('button.confirm') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();

    const seat = gameService.state()!.seats.find((x) => x.id === seatId)!;
    expect(gameService.lastError()).toBeNull();
    expect(gameService.state()!.turn.startWindow).toBeFalsy();
    expect(seat.generals!.main.revealed).toBe(false);
    expect(seat.generals!.deputy!.revealed).toBe(true);
    overlay.replaceChildren();
  });

  it('Confirm with nothing ticked starts the turn with every General still hidden', async () => {
    gameService.startFromState(allHumanState(gameService.registry, 2, 1));
    while (gameService.state()!.phase === 'GeneralSelection') gameService.submit(gameService.legalActions()[0]);
    const seatId = gameService.activeSeatId()!;
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    await fixture.whenStable();
    const overlay = document.querySelector('.cdk-overlay-container') as HTMLElement;
    (overlay.querySelector('app-start-reveal-dialog button.confirm') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const seat = gameService.state()!.seats.find((x) => x.id === seatId)!;
    expect(gameService.state()!.turn.startWindow).toBeFalsy();
    expect(gameService.state()!.phase).toBe('Play');
    expect(seat.generals!.main.revealed || seat.generals!.deputy!.revealed).toBe(false);
    overlay.replaceChildren();
  });

  it('opens the Start popup again when the Tutorial refused what was confirmed in it', async () => {
    gameService.startFromState(allHumanState(gameService.registry, 2, 1));
    while (gameService.state()!.phase === 'GeneralSelection') gameService.submit(gameService.legalActions()[0]);
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    await fixture.whenStable();
    gameService.setTutorialHooks({ allows: () => false, botMove: () => null, applied: () => undefined });
    const overlay = document.querySelector('.cdk-overlay-container') as HTMLElement;
    const first = overlay.querySelector('app-start-reveal-dialog')!;

    (first.querySelector('button.confirm') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 400));
    fixture.detectChanges();

    const again = overlay.querySelector('app-start-reveal-dialog');
    expect(gameService.state()!.turn.startWindow).toBe(true);
    expect(again).not.toBeNull();
    expect(again).not.toBe(first);
    overlay.replaceChildren();
  });

  it('seats everyone at a round table from the viewer’s chair, with the viewer’s own hand below', () => {
    // The large layout keeps the viewer's seat off the table; narrower layouts put it at the table's foot (layout spec).
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 });
    gameService.startFromState(allHumanState(gameService.registry, 3, 1));
    finishSelection(gameService);
    const viewer = gameService.activeSeatId()!;
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-round-table')).not.toBeNull();
    expect(el.querySelectorAll('app-round-table app-seat-tile')).toHaveLength(2);
    expect(el.querySelector(`app-round-table [data-seat-id="${viewer}"]`)).toBeNull();
    expect(el.querySelector('.your-seat app-seat-tile')!.textContent).toContain('(You)');
    const state = gameService.visibleState()!;
    const ownHand = state.zones.find((z) => z.id === state.seats.find((s) => s.id === viewer)!.hand.zoneId)!;
    expect(el.querySelectorAll('.your-hand app-hand-view .hand-card')).toHaveLength(ownHand.cards.length);
  });

  it('submits a card played from the hand', () => {
    gameService.startFromState(allHumanState(gameService.registry, 2, 1));
    finishSelection(gameService);
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();

    fixture.detectChanges();
    const cardPlay = gameService.legalActions().find((a) => a.kind === 'PlayCardAction')!;
    expect(cardPlay).toBeDefined();
    const hand = fixture.debugElement.query(By.directive(HandView)).componentInstance as HandView;
    hand.played.emit(cardPlay);
    fixture.detectChanges();

    expect(gameService.lastError()).toBeNull();
    expect(gameService.state()!.log.some((e) => e.kind === 'CardPlayedEvent')).toBe(true);
  });

  it('opens the Discard dialog in the viewer’s Discard phase, and Discard ends the phase in one step', async () => {
    gameService.startFromState(allHumanState(gameService.registry, 2, 1));
    finishSelection(gameService);
    const seatId = gameService.activeSeatId()!;
    gameService.submit(gameService.legalActions().find((a) => a.kind === 'EndPhaseAction')!);
    const over = cardsOverHandLimit(gameService.state()!, seatId, gameService.registry);
    expect(over).toBeGreaterThan(0);

    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    await fixture.whenStable();
    const overlay = document.querySelector('.cdk-overlay-container') as HTMLElement;
    const dialog = overlay.querySelector('app-discard-dialog')!;
    expect(dialog).not.toBeNull();
    // The old per-card Discard buttons are gone from under the hand.
    expect((fixture.nativeElement as HTMLElement).querySelector('app-action-list')!.textContent).not.toContain('Discard');

    const cards = [...dialog.querySelectorAll('button.card')] as HTMLButtonElement[];
    cards.slice(0, over).forEach((c) => c.click());
    fixture.detectChanges();
    (dialog.querySelector('button.discard') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(gameService.lastError()).toBeNull();
    expect(cardsOverHandLimit(gameService.state()!, seatId, gameService.registry)).toBe(0);
    expect(gameService.state()!.turn.ownerSeatId).not.toBe(seatId);
    overlay.replaceChildren();
  });

  // A card borrowed from another hand (Trap) can be used this turn, but the engine takes only own cards as discards.
  it('leaves a borrowed card out of the Discard dialog', async () => {
    gameService.startFromState(allHumanState(gameService.registry, 2, 1));
    finishSelection(gameService);
    const seatId = gameService.activeSeatId()!;
    gameService.submit(gameService.legalActions().find((a) => a.kind === 'EndPhaseAction')!);
    const state = gameService.state()!;
    const handOf = (id: string) => state.zones.find((z) => z.id === state.seats.find((s) => s.id === id)!.hand.zoneId)!.cards;
    const ownerSeatId = state.seats.find((s) => s.id !== seatId)!.id;
    const borrowed = { seatId, ownerSeatId, cardInstanceId: handOf(ownerSeatId)[0].instanceId };
    gameService.startFromState({ ...state, turn: { ...state.turn, borrowed: [borrowed] } });

    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    await fixture.whenStable();
    const overlay = document.querySelector('.cdk-overlay-container') as HTMLElement;
    expect(overlay.querySelectorAll('app-discard-dialog button.card')).toHaveLength(handOf(seatId).length);
    overlay.replaceChildren();
  });

  // A two-seat deal where Seat 1's aimed Slash or Duel waits on Seat 0's own answer.
  function dealResponse(): void {
    seedWhereSeat0Answers(gameService);
  }

  describe('minimizing a decision dialog', () => {
    async function openResponse() {
      dealResponse();
      const fixture = TestBed.createComponent(GameBoard);
      fixture.detectChanges();
      await fixture.whenStable();
      const pane = () => document.querySelector('.cdk-overlay-pane') as HTMLElement;
      const el = fixture.nativeElement as HTMLElement;
      return { fixture, el, pane };
    }

    it('View Board hides the dialog and shows a banner; clicking the banner brings the dialog back', async () => {
      const { fixture, el, pane } = await openResponse();
      expect(el.querySelector('app-decision-banner .banner')).toBeNull();
      (pane().querySelector('button.minimize') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(pane().classList).toContain('decision-minimized');
      // styles.scss hides the backdrop through its sibling wrapper, so the backdrop must come right before it.
      expect(pane().closest('.cdk-global-overlay-wrapper')!.previousElementSibling!.classList).toContain('cdk-overlay-backdrop');
      const banner = el.querySelector('app-decision-banner .banner') as HTMLButtonElement;
      expect(banner.textContent).toContain('Response Needed');
      // The banner wears the colours of the force the dialog is themed in.
      expect(`force-dialog-${banner.getAttribute('data-force') ?? 'none'}`).toBe([...pane().classList].find((c) => /^force-dialog-/.test(c)));
      banner.click();
      fixture.detectChanges();
      expect(pane().classList).not.toContain('decision-minimized');
      expect(el.querySelector('app-decision-banner .banner')).toBeNull();
    });

    it('an info dialog opened while minimized leaves the decision minimized', async () => {
      const { fixture, el } = await openResponse();
      (document.querySelector('.cdk-overlay-pane button.minimize') as HTMLButtonElement).click();
      fixture.detectChanges();
      TestBed.inject(MatDialog).open(InfoProbe);
      expect(el.querySelector('app-decision-banner .banner')).not.toBeNull();
      expect(document.querySelector('.decision-minimized')).not.toBeNull();
    });

    it('leaving the game while minimized closes the hidden dialog and clears the banner', async () => {
      const { fixture } = await openResponse();
      (document.querySelector('.cdk-overlay-pane button.minimize') as HTMLButtonElement).click();
      fixture.detectChanges();
      const dialog = TestBed.inject(MatDialog);
      fixture.destroy();
      expect(TestBed.inject(DecisionDock).minimized()).toBeNull();
      // Closing (the exit animation still runs), no longer open.
      expect(dialog.openDialogs.every((d) => d.getState() !== MatDialogState.OPEN)).toBe(true);
    });

    it('switching language while minimized rebuilds the decision in that language and keeps it minimized', async () => {
      localStorage.clear();
      const { fixture, el } = await openResponse();
      const englishSource = document.querySelector('.cdk-overlay-pane .source')!.textContent;
      (document.querySelector('.cdk-overlay-pane button.minimize') as HTMLButtonElement).click();
      fixture.detectChanges();
      await TestBed.inject(I18n).setLocale('vi');
      fixture.detectChanges();
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 400)); // the old dialog's exit, the new one's entrance
      fixture.detectChanges();
      expect(el.querySelector('app-decision-banner .banner')!.textContent).toContain('Cần phản hồi');
      const panes = document.querySelectorAll('.cdk-overlay-pane');
      expect(panes).toHaveLength(1);
      expect(panes[0].classList).toContain('decision-minimized');
      expect(panes[0].querySelector('.source')!.textContent).not.toBe(englishSource);
      localStorage.clear();
    });

    it('the rebuilt decision is never shown, not even for a moment', async () => {
      localStorage.clear();
      const { fixture } = await openResponse();
      (document.querySelector('.cdk-overlay-pane button.minimize') as HTMLButtonElement).click();
      fixture.detectChanges();
      // Every popup that appears from now on, and whether it was already hidden when it did.
      const seen: boolean[] = [];
      const observer = new MutationObserver((records) => {
        for (const node of records.flatMap((r) => [...r.addedNodes])) {
          const pane = node instanceof HTMLElement ? (node.matches('.cdk-overlay-pane') ? node : node.querySelector('.cdk-overlay-pane')) : null;
          if (pane) seen.push(pane.classList.contains('decision-minimized'));
        }
      });
      observer.observe(document.querySelector('.cdk-overlay-container')!, { childList: true, subtree: true });
      await TestBed.inject(I18n).setLocale('vi');
      fixture.detectChanges();
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 400));
      observer.disconnect();
      expect(seen.length).toBeGreaterThan(0);
      expect(seen.every(Boolean)).toBe(true);
      localStorage.clear();
    });

    it('the banner goes when the decision settles while minimized', async () => {
      const { fixture, el } = await openResponse();
      (document.querySelector('.cdk-overlay-pane button.minimize') as HTMLButtonElement).click();
      fixture.detectChanges();
      gameService.submit(gameService.legalActions().find((a) => a.kind === 'PassAction')!);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(el.querySelector('app-decision-banner .banner')).toBeNull();
    });
  });

  it('opens the Response dialog for the seat that must answer, and No Response lets the effect go ahead', async () => {
    // A deal where Seat 1 aims a card (Slash or Duel) at Seat 0, the viewer, and the play opens Seat 0's own answer.
    seedWhereSeat0Answers(gameService);
    const responder = gameService.activeSeatId()!;
    expect(responder).toBe('seat-0');
    expect(gameService.state()!.pendingResponse!.respondingSeatId).toBe(responder);
    const hpBefore = gameService.state()!.seats.find((x) => x.id === responder)!.combinedHp;

    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    await fixture.whenStable();
    const overlay = document.querySelector('.cdk-overlay-container') as HTMLElement;
    const dialog = overlay.querySelector('app-response-dialog')!;
    expect(dialog).not.toBeNull();
    expect(dialog.querySelector('.source')!.textContent).toContain('played');
    // The answer controls live only in the dialog now.
    expect((fixture.nativeElement as HTMLElement).querySelector('app-action-list')!.textContent).not.toContain('Pass');

    // It starts on the first answering card if there is one, else No Response.
    const confirm = dialog.querySelector('button.confirm') as HTMLButtonElement;
    const hasCard = dialog.querySelectorAll('.card-option').length > 0;
    expect(confirm.textContent!.trim()).toEqual(hasCard ? expect.stringContaining('Respond with') : 'No Response');
    (dialog.querySelector('.no-response input') as HTMLInputElement).click();
    fixture.detectChanges();
    expect(confirm.textContent!.trim()).toBe('No Response');
    confirm.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(gameService.lastError()).toBeNull();
    expect(gameService.state()!.pendingResponse).toBeNull();
    expect(gameService.state()!.seats.find((x) => x.id === responder)!.combinedHp).toBeLessThan(hpBefore);
    overlay.replaceChildren();
  });

  it('opens the Choice dialog for a Steal or Break, and its button submits the picked option', async () => {
    let chose = false;
    for (let seed = 1; seed < 200 && !chose; seed++) {
      gameService.startFromState(allHumanState(gameService.registry, 2, seed));
      finishSelection(gameService);
      const grab = gameService.legalActions().find(
        (a) => a.kind === 'PlayCardAction' && ['steal', 'break'].includes(cardDefinitionId(gameService.state()!, a.cardInstanceId) ?? '')
      );
      if (!grab) continue;
      gameService.submit(grab);
      chose = !!gameService.state()!.pendingChoice;
    }
    expect(chose).toBe(true);

    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    await fixture.whenStable();
    const overlay = document.querySelector('.cdk-overlay-container') as HTMLElement;
    const dialog = overlay.querySelector('app-choice-dialog')!;
    expect(dialog).not.toBeNull();
    expect(dialog.querySelector('.prompt')!.textContent).toMatch(/Choose a card to (take|discard) from Seat 1/);
    (dialog.querySelector('button.option') as HTMLButtonElement).click();
    fixture.detectChanges();
    (dialog.querySelector('button.confirm') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(gameService.lastError()).toBeNull();
    expect(gameService.state()!.pendingChoice).toBeUndefined();
    overlay.replaceChildren();
  });

  it('shows a dismissible error banner when GameService reports an error', () => {
    gameService.startFromState(allHumanState(gameService.registry, 2, 1));
    gameService.submit({ kind: 'PassAction', seatId: gameService.activeSeatId()!, pendingResponseId: 'nope' });
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();

    const banner = (fixture.nativeElement as HTMLElement).querySelector('.error-banner')!;
    expect(banner.textContent).toContain('not legal during general selection');
    const dismiss = [...banner.querySelectorAll('button')].find((b) => b.textContent!.includes('Dismiss'))!;
    expect(dismiss.classList).toContain('mat-mdc-button-base');
    dismiss.click();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.error-banner')).toBeNull();
  });

  it('shows GameOver instead of the action list once the game has a result', () => {
    gameService.startFromState(allHumanState(gameService.registry, 2, 1));
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();

    // Play out actions via the real engine until the game ends, with sim's
    // seeded random-legal-move bot (it fills selection templates), which the
    // sim's property spec proves terminates Guozhan games.
    let rng = createRng(7);
    let guard = 0;
    while (!gameService.state()!.result && guard < 5000) {
      expect(gameService.legalActions().length).toBeGreaterThan(0);
      const picked = pickRandomAction(gameService.state()!, rng, gameService.registry);
      rng = picked.rng;
      gameService.submit(picked.action);
      guard++;
    }
    expect(gameService.state()!.result).not.toBeNull();

    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-game-over')).not.toBeNull();
    expect(el.querySelector('app-action-list')).toBeNull();
    expect(el.querySelector('app-phase-indicator')).toBeNull();
  });
});

describe('GameBoard in vs-bots mode', () => {
  let gameService: GameService;

  beforeEach(async () => {
    jest.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [GameBoard],
      providers: [provideRouter([{ path: 'setup', children: [] }])],
    }).compileComponents();
    gameService = TestBed.inject(GameService);
    // Not about playback: the board shows each new state at once (ruling R1).
    TestBed.inject(PlaybackSpeed).speed.set('instant');
    gameService.botDelayMs = 0;
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  function flushBots(): void {
    for (let guard = 0; gameService.botThinkingSeatId() && guard < 50000; guard++) jest.runOnlyPendingTimers();
  }

  it('starts loading every card picture once the board is up, so none shows an empty frame when first played', () => {
    gameService.startGame(3, 1, [], undefined, 'guozhan');
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    expect(preloadedCardArtCount()).toBeGreaterThan(30);
  });

  it('shows the human’s general selection straight away, with no reveal gate', () => {
    gameService.startGame(3, 1, [], undefined, 'guozhan');
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-general-selection')).not.toBeNull();
    expect(el.querySelector('app-phase-indicator')).toBeNull();
  });

  describe('online General Selection', () => {
    const rows = [
      { seatId: 'seat-0', ready: false, isYou: true },
      { seatId: 'seat-1', ready: true, isYou: false },
    ];
    const online = (roster: typeof rows | null, startsAt: number | null = null) => {
      gameService.startGame(2, 1, [], undefined, 'guozhan');
      const service = gameService as unknown as { selectionRoster: unknown; gameStartsAt: unknown };
      service.selectionRoster = signal(roster);
      service.gameStartsAt = signal(startsAt);
      const fixture = TestBed.createComponent(GameBoard);
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };

    it('shows the selection controls and the roster side by side', () => {
      const el = online(rows);
      expect(el.querySelector('app-general-selection')).not.toBeNull();
      expect(el.querySelector('app-selection-roster')).not.toBeNull();
    });

    it('shows a ready seat the waiting message and the roster, not the Bots are choosing spinner', () => {
      gameService.startGame(2, 1, [], undefined, 'guozhan');
      gameService.submit(gameService.legalActions()[0]);
      const service = gameService as unknown as { selectionRoster: unknown };
      service.selectionRoster = signal(rows.map((r) => ({ ...r, ready: true })));
      const fixture = TestBed.createComponent(GameBoard);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.waiting-others')!.textContent).toContain('Waiting for the other players to choose');
      expect(el.querySelector('.bots-choosing')).toBeNull();
      expect(el.querySelector('app-selection-roster')).not.toBeNull();
    });

    it('covers the board with the start countdown while a start time is set', () => {
      const el = online(null, Date.now() + 3000);
      expect(el.querySelector('app-game-start-countdown')).not.toBeNull();
    });

    it('shows no roster and no countdown in a local game', () => {
      gameService.startGame(2, 1, [], undefined, 'guozhan');
      const fixture = TestBed.createComponent(GameBoard);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('app-selection-roster')).toBeNull();
      expect(el.querySelector('app-game-start-countdown')).toBeNull();
    });
  });

  it('shows a waiting card while the bots choose their generals', () => {
    gameService.startGame(3, 1, [], undefined, 'guozhan');
    gameService.submit(gameService.legalActions()[0]);
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-general-selection')).toBeNull();
    expect(el.querySelector('.bots-choosing')!.textContent).toContain('Bots are choosing their Generals');
  });

  it('keeps the table on seat-0 and shows the thinking bot during a bot turn', () => {
    gameService.startGame(3, 1, [], undefined, 'guozhan');
    gameService.submit(gameService.legalActions()[0]);
    flushBots(); // through selection and any bot turns, to the human's first move
    const humanMove = gameService.legalActions().find((a) => a.kind === 'ConfirmRevealsAction' || a.kind === 'EndPhaseAction');
    expect(humanMove).toBeDefined();
    // Advance the human to the end of their turn, so a bot is next.
    for (let i = 0; i < 10 && !gameService.botThinkingSeatId() && !gameService.state()!.result; i++) {
      const legal = gameService.legalActions();
      gameService.submit(legal.find((a) => a.kind === 'ConfirmRevealsAction' || a.kind === 'EndPhaseAction' || a.kind === 'PassAction') ?? legal[0]);
    }
    expect(gameService.botThinkingSeatId()).not.toBeNull();
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.your-seat app-seat-tile')!.textContent).toContain('(You)');
    expect(el.querySelector('app-round-table .thinking')!.textContent).toContain('is thinking');
    // Nothing is playable while a bot acts (Review Focus 4).
    const playButtons = [...el.querySelectorAll('app-hand-view button.play')] as HTMLButtonElement[];
    expect(playButtons.every((b) => b.disabled)).toBe(true);
  });

  it('shows whose turn and which phase above the table', () => {
    gameService.startGame(3, 1, [], undefined, 'guozhan');
    gameService.submit(gameService.legalActions()[0]);
    flushBots();
    gameService.submit(gameService.legalActions().find((a) => a.kind === 'ConfirmRevealsAction')!); // Confirm past the Start window
    flushBots();
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    const indicator = (fixture.nativeElement as HTMLElement).querySelector('app-phase-indicator')!;
    const timer = indicator.querySelector('app-decision-countdown')!;
    const label = indicator.textContent!.replace(timer.textContent!, '').replace(/\s+/g, ' ').trim();
    expect(label).toMatch(/^Turn 1 Seat 0 \(You\) – Play Phase Draw Pile \d+$/);
    // Your own Play phase is timed: 300 seconds for the whole phase.
    expect(timer.textContent).toContain('300s');
  });

  it('offers a way out to a new game when a bot move fails', () => {
    jest.spyOn(ruleBasedPolicy, 'decide').mockImplementation(() => {
      throw new Error('bot exploded');
    });
    gameService.startGame(3, 1, [], undefined, 'guozhan');
    gameService.submit(gameService.legalActions()[0]);
    jest.runOnlyPendingTimers();
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    const banner = (fixture.nativeElement as HTMLElement).querySelector('.error-banner')!;
    expect(banner.textContent).toContain('bot exploded');
    const router = TestBed.inject(Router);
    const navigate = jest.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const newGame = [...banner.querySelectorAll('button')].find((b) => b.textContent!.includes('New Game')) as HTMLButtonElement;
    newGame.click();
    expect(navigate).toHaveBeenCalledWith('/setup');
    jest.restoreAllMocks();
  });

  it('offers only Dismiss when the game service offers no new game (online)', () => {
    jest.spyOn(ruleBasedPolicy, 'decide').mockImplementation(() => {
      throw new Error('bot exploded');
    });
    gameService.startGame(3, 1, [], undefined, 'guozhan');
    gameService.submit(gameService.legalActions()[0]);
    jest.runOnlyPendingTimers();
    Object.defineProperty(gameService, 'offersNewGame', { value: false });
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    const banner = (fixture.nativeElement as HTMLElement).querySelector('.error-banner')!;
    expect(banner.textContent).toContain('bot exploded');
    const labels = [...banner.querySelectorAll('button')].map((b) => b.textContent!.trim());
    expect(labels).toEqual(['Dismiss']);
    jest.restoreAllMocks();
  });

  describe('Identity General Selection', () => {
    const identity = { deck: 'identity' as const };
    const lordOf = () => gameService.state()!.seats.find((s) => s.role === 'lord')!.id;
    const nameOf = (seatId: string) => seatName(gameService.state()!.players, seatId);
    // A 5-seat vs-bots Identity game on the first seed whose Lord is (or is not) the human.
    const startWhere = (lordIsHuman: boolean) => {
      for (let seed = 1; seed < 200; seed++) {
        gameService.startGame(5, seed, [], identity, 'identity');
        if ((lordOf() === 'seat-0') === lordIsHuman) return;
      }
      throw new Error('no seed found');
    };
    const render = () => {
      const fixture = TestBed.createComponent(GameBoard);
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };
    const lordGeneralName = () => generalDisplayName(gameService.state()!.seats.find((s) => s.id === lordOf())!.generals!.main.generalDefinitionId);

    it('a seat that may not act yet sees the waiting line naming the Lord', () => {
      startWhere(false);
      const el = render();
      expect(el.querySelector('app-general-selection')).toBeNull();
      expect(el.querySelector('.bots-choosing')).toBeNull();
      expect(el.querySelector('.waiting-choice .waiting-line')!.textContent!.trim()).toBe(`Waiting for ${nameOf(lordOf())} to choose a General…`);
      expect(el.querySelector('.waiting-choice .lord-pick')).toBeNull();
    });

    it('once the Lord has chosen, the human picks one General and is not told the Lord’s pick', () => {
      startWhere(false);
      jest.runOnlyPendingTimers(); // the bot Lord chooses
      expect(gameService.activeSeatId()).toBe('seat-0');
      const el = render();
      expect(el.querySelector('app-general-selection h2')!.textContent).toBe(`Choose a General for ${nameOf('seat-0')}`);
      expect(el.querySelector('app-general-selection .slot.deputy')).toBeNull();
      expect(el.querySelector('app-general-selection .lord-pick')).toBeNull();
      // No candidate is the Lord's pick, by name: a God General's name holds the plain name, and skill texts name other Generals.
      expect([...el.querySelectorAll('app-general-selection .name')].map((n) => n.textContent!.trim())).not.toContain(lordGeneralName());
    });

    it('shows a loading card, not an empty picker, while the human has no Generals dealt in the view yet', () => {
      startWhere(false);
      const state = gameService.state()!;
      gameService.startFromState({ ...state, generalSelection: { candidates: { 'seat-0': [] }, generalsPerSeat: 1 } });
      const el = render();
      expect(el.querySelector('app-general-selection')).toBeNull();
      expect(el.querySelector('.dealing-generals')!.textContent!.trim()).toBe('Dealing Generals…');
    });

    it('after choosing, the human sees who is choosing now, not the Lord’s pick', () => {
      startWhere(false);
      jest.runOnlyPendingTimers(); // the bot Lord chooses
      gameService.submit(gameService.legalActions()[0]);
      const choosing = gameService.activeSeatId()!;
      expect(choosing).not.toBe('seat-0');
      const el = render();
      expect(el.querySelector('.waiting-choice .waiting-line')!.textContent!.trim()).toBe(`Waiting for ${nameOf(choosing)} to choose a General…`);
      expect(el.querySelector('.waiting-choice .lord-pick')).toBeNull();
      expect(el.textContent).not.toContain(lordGeneralName());
    });

    // Every seat chooses: the human its first offer, the bots on their timers.
    const chooseAll = () => {
      for (let i = 0; i < 50 && gameService.state()!.phase === 'GeneralSelection'; i++) {
        if (gameService.activeSeatId() === 'seat-0') gameService.submit(gameService.legalActions()[0]);
        else jest.runOnlyPendingTimers();
      }
      expect(gameService.state()!.phase).not.toBe('GeneralSelection');
    };
    const startAsRebel = () => {
      for (let seed = 1; seed < 200; seed++) {
        gameService.startGame(5, seed, [], identity, 'identity');
        if (gameService.state()!.seats.find((s) => s.id === 'seat-0')!.role === 'rebel') return;
      }
      throw new Error('no seed found');
    };
    const badgeOf = (tile: Element) => tile.querySelector('app-role-badge .role-name')?.textContent!.trim() ?? null;

    it('your own seat and the Lord show a badge, another living seat shows none', () => {
      startAsRebel();
      chooseAll();
      const el = render();
      const tiles = [...el.querySelectorAll('app-seat-tile')];
      expect(tiles).toHaveLength(5);
      const own = el.querySelector('app-seat-tile .tile.viewer')!.closest('app-seat-tile')!;
      expect(badgeOf(own)).toBe('Rebel');
      const lordTile = tiles.find((t) => t.querySelector('app-role-badge .lord-mark'))!;
      expect(badgeOf(lordTile)).toBe('Lord');
      expect(tiles.filter((t) => badgeOf(t) !== null)).toHaveLength(2);
      // Review Focus: no other living seat's role is anywhere in the DOM (a 5-seat table holds a Loyalist and a Traitor).
      const text = el.textContent!;
      expect(text).not.toContain('Loyalist');
      expect(text).not.toContain('Traitor');
    });

    it('a one-General seat shows one portrait on the board', () => {
      startAsRebel();
      chooseAll();
      const el = render();
      for (const avatar of el.querySelectorAll('app-seat-tile app-seat-avatar')) {
        expect(avatar.querySelectorAll('.half')).toHaveLength(1);
        expect(avatar.querySelector('[data-slot="deputy"]')).toBeNull();
      }
    });

    const humanRole = () => gameService.state()!.seats.find((s) => s.id === 'seat-0')!.role!;
    const ownBadge = (scope: Element | null) => scope!.querySelector('app-role-badge .role-name.role-you')?.textContent!.trim() ?? null;
    // The role names of the seats other than the human's (the Lord's is public, so it may show).
    const hiddenRoleNames = () => ['loyalist', 'rebel', 'traitor'].filter((r) => r !== humanRole()).map((r) => roleDisplayName(r));

    it("in an Identity vs-bots game the human's selection screen shows their role", () => {
      startWhere(false);
      jest.runOnlyPendingTimers(); // the bot Lord chooses
      expect(gameService.activeSeatId()).toBe('seat-0');
      const el = render();
      const screen = el.querySelector('app-general-selection');
      expect(ownBadge(screen)).toBe(`Your Role: ${roleDisplayName(humanRole())}`);
      expect(screen!.querySelectorAll('app-role-badge .role-badge')).toHaveLength(1);
      for (const name of hiddenRoleNames()) expect(el.textContent).not.toContain(name);

      startWhere(true);
      expect(ownBadge(render().querySelector('app-general-selection'))).toBe('Your Role: Lord');
    });

    it("the waiting card shows the viewer's role", () => {
      startWhere(false);
      const el = render();
      const card = el.querySelector('.waiting-choice');
      expect(ownBadge(card)).toBe(`Your Role: ${roleDisplayName(humanRole())}`);
      expect(card!.querySelectorAll('app-role-badge .role-badge')).toHaveLength(1);
      for (const name of hiddenRoleNames()) expect(el.textContent).not.toContain(name);
    });

    it('the human Lord chooses first, on the one-General screen', () => {
      startWhere(true);
      const el = render();
      expect(el.querySelector('app-general-selection')).not.toBeNull();
      expect(el.querySelector('app-general-selection button.swap')).toBeNull();
      expect(el.querySelector('app-general-selection .lord-pick')).toBeNull();
    });
  });
});


describe('GameBoard: the big Kingdom crown', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [GameBoard], providers: [provideRouter([{ path: 'setup', children: [] }])] }).compileComponents();
    TestBed.inject(PlaybackSpeed).speed.set('instant');
  });

  // The seats that carry a crown on a table where each seat shows the Kingdom given for it, or none (null).
  function crowned(kingdoms: (Kingdom | null)[], rules: GameRules | undefined): string[] {
    const gameService = TestBed.inject(GameService);
    // Every seat a person, so selection finishes without bot timers.
    gameService.startFromState(allHumanState(gameService.registry, kingdoms.length, 1, rules));
    finishSelection(gameService);
    const writable = (gameService as unknown as { _state: WritableSignal<GameState> })._state;
    writable.update((state) => ({
      ...state,
      seats: state.seats.map((seat, i) => {
        const revealed = kingdoms[i] !== null;
        return {
          ...seat,
          kingdom: kingdoms[i] ?? seat.kingdom,
          allegiance: undefined,
          generals: { main: { ...seat.generals!.main, revealed }, deputy: { ...seat.generals!.deputy!, revealed } },
        };
      }),
    }));
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    const crowns = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.big-kingdom')];
    return crowns.map((crown) => crown.closest('[data-seat-id]')!.getAttribute('data-seat-id')!).sort();
  }

  const PACK: GameRules = { addOnPackIds: ['strategicAdvantage'] };

  it('is on every seat of a big Kingdom in a game with the pack', () => {
    expect(crowned(['Wei', 'Wei', 'Wei'], PACK)).toEqual(['seat-0', 'seat-1', 'seat-2']);
  });

  it('is on the big Kingdom seats only, not on a small Kingdom seat or a hidden one', () => {
    expect(crowned(['Wei', 'Wei', 'Shu', null], PACK)).toEqual(['seat-0', 'seat-1']);
  });

  it('is on no seat in a game without the pack', () => {
    expect(crowned(['Wei', 'Wei', 'Wei'], undefined)).toEqual([]);
  });
});

describe('GameBoard: formations', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GameBoard],
      providers: [provideRouter([{ path: 'setup', children: [] }]), { provide: FEATURE_FLAGS, useValue: { ...featureFlagsFor(false), sequenceLog: true, phoneBoard: true } }],
    }).compileComponents();
    TestBed.inject(PlaybackSpeed).speed.set('instant');
  });

  // Four seats, Wei, Shu, Wei and a hidden one, seat 0 holding a stand-in siege skill.
  function siegeTable(change: (state: GameState) => GameState = (state) => state): GameService {
    const gameService = TestBed.inject(GameService);
    gameService.registry.generals.set('t-siege', { id: 't-siege', kingdom: 'Wei', maxHp: 4, skills: [{ id: 't-birds', formation: 'siege' }] });
    gameService.startFromState(allHumanState(gameService.registry, 4, 1));
    finishSelection(gameService);
    const kingdoms: (Kingdom | null)[] = ['Wei', 'Shu', 'Wei', null];
    (gameService as unknown as { _state: WritableSignal<GameState> })._state.update((state) =>
      change({
        ...state,
        seats: state.seats.map((seat, i) => {
          const revealed = kingdoms[i] !== null;
          const main = i === 0 ? { generalDefinitionId: 't-siege', revealed } : { ...seat.generals!.main, revealed };
          return { ...seat, kingdom: kingdoms[i] ?? seat.kingdom, allegiance: undefined, generals: { main, deputy: { ...seat.generals!.deputy!, revealed } } };
        }),
      })
    );
    return gameService;
  }

  function board(): HTMLElement {
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const marked = (el: HTMLElement) => [...el.querySelectorAll('.siege-mark')].map((mark) => mark.closest('[data-seat-id]')!.getAttribute('data-seat-id'));

  it('marks a seat whose colour is barred this turn, the viewer’s own too, and no other', () => {
    siegeTable((state) => ({ ...state, turn: { ...state.turn, flags: { [colourBarredFlag('seat-0', 'black')]: true, [colourBarredFlag('seat-2', 'red')]: true } } }));
    const el = board();
    expect([...el.querySelectorAll('.barred-mark')].map((mark) => [mark.closest('[data-seat-id]')!.getAttribute('data-seat-id'), mark.getAttribute('aria-label')]).sort()).toEqual([
      ['seat-0', 'Cannot use or play black hand cards this turn'],
      ['seat-2', 'Cannot use or play red hand cards this turn'],
    ]);
    // A screen reader gets both off the count: the mark's own label lies inside an image with a name.
    const count = (seatId: string) => el.querySelector(`[data-seat-id="${seatId}"] .hand-count`)!;
    expect([count('seat-0').getAttribute('role'), count('seat-0').getAttribute('aria-label')]).toEqual(['img', expect.stringMatching(/^Cards in Hand: \d+\. Cannot use or play black hand cards this turn$/)]);
    expect(count('seat-1').getAttribute('aria-label')).toMatch(/^Cards in Hand: \d+$/);
  });

  it('marks no eliminated seat', () => {
    siegeTable((state) => ({
      ...state,
      seats: state.seats.map((seat) => (seat.id === 'seat-2' ? { ...seat, eliminated: true } : seat)),
      turn: { ...state.turn, flags: { [colourBarredFlag('seat-2', 'red')]: true } },
    }));
    expect(board().querySelector('.barred-mark')).toBeNull();
  });

  it('marks the besieged seat only', () => {
    siegeTable();
    expect(marked(board())).toEqual(['seat-1']);
  });

  it.each(['t-siege', 'hidden'])('marks no seat while the siege General is face down (id %s)', (generalDefinitionId) => {
    siegeTable((state) => ({
      ...state,
      seats: state.seats.map((seat, i) => (i === 0 ? { ...seat, generals: { ...seat.generals!, main: { generalDefinitionId, revealed: false } } } : seat)),
    }));
    expect(marked(board())).toEqual([]);
  });

  const called = (state: GameState): GameState => ({
    ...state,
    log: [...state.log, { kind: 'AbilityUsedEvent', owner: { kind: 'general', seatId: 'seat-0', slot: 'main', skillId: 't-birds' }, abilityId: 't-birds', outcome: 'used' }],
  });

  it('tells a call as one in the table centre’s lines', () => {
    siegeTable(called);
    expect(board().querySelector('app-round-table .sequence')!.textContent).toContain('made a formation call with T Birds');
  });

  it('passes the mark and the call’s line to the phone board', () => {
    // The installed app on a phone.
    setWindowSize(844, 390);
    stubDisplayMode('standalone');
    try {
      siegeTable(called);
      const el = board();
      expect(el.querySelector('app-phone-board')).not.toBeNull();
      expect(marked(el)).toEqual(['seat-1']);
      expect(el.querySelector('app-phone-centre-band .latest')!.textContent).toContain('made a formation call with T Birds');
    } finally {
      clearDisplayMode();
      setWindowSize(1024, 768);
    }
  });

  // The call's question to `seatId`, as the engine shows it to the asked seat.
  const call = (seatId: string, ids: readonly string[]) => (state: GameState): GameState => ({
    ...state,
    pendingChoice: {
      id: `formation-call/seat-0/${seatId}/9`, seatId, verb: 'pick', secret: true,
      reason: { kind: 'ability', owner: { kind: 'general', seatId: 'seat-0', slot: 'main', skillId: 't-birds' }, abilityId: 't-birds', targetSeatId: seatId },
      options: ids.map((id) => ({ id, shows: { kind: 'label', text: id === 'decline' ? 'Refuse' : 'Reveal Main General' }, effects: [] })),
    },
  });

  it('asks the called player even when it may only refuse, and waits for the answer', () => {
    const gameService = siegeTable(call('seat-0', ['decline']));
    board();
    const dialog = TestBed.inject(MatDialog).openDialogs.at(-1)!;
    TestBed.tick();
    const window = dialog.componentInstance.constructor.name;
    expect(window).toBe('ChoiceDialog');
    expect(document.querySelector('app-choice-dialog .prompt')!.textContent).toContain('calls on you to reveal a General');
    expect([...document.querySelectorAll('app-choice-dialog .option')].map((o) => o.textContent!.trim())).toEqual(['Refuse']);
    expect((document.querySelector('app-choice-dialog .confirm') as HTMLButtonElement).disabled).toBe(true);
    expect(gameService.state()!.pendingChoice).toBeDefined();
  });

  it.each([['join-main', 'decline'], ['decline']])('shows the other players the same whatever is on offer (%s)', (...ids) => {
    siegeTable(call('seat-1', ids));
    const el = board();
    expect(el.querySelector('.waiting')!.textContent!.trim()).toBe(`Waiting on ${seatName(TestBed.inject(GameService).state()!.players, 'seat-1')}: T Birds?`);
    expect(el.textContent).not.toContain('Refuse');
    expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(0);
  });
});

describe('GameBoard event sounds', () => {
  let gameService: GameService;
  let played: string[];
  let fixture: ReturnType<typeof TestBed.createComponent<GameBoard>>;
  const logEvent = (event: GameState['log'][number]) => {
    (gameService as unknown as { _state: { update(f: (s: GameState) => GameState): void } })._state.update((s) => ({ ...s, log: [...s.log, event] }));
    fixture.detectChanges();
  };
  const effects = () => played.filter((u) => Object.values(EFFECT_URLS).includes(u));

  beforeEach(async () => {
    played = [];
    await TestBed.configureTestingModule({
      imports: [GameBoard],
      providers: [
        provideRouter([{ path: 'setup', children: [] }]),
        { provide: MUSIC_PLAYER_FACTORY, useValue: (url: string) => ({ loop: false, volume: 1, play: () => (played.push(url), Promise.resolve()), pause: () => undefined }) },
      ],
    }).compileComponents();
    gameService = TestBed.inject(GameService);
    // Not about playback: the board shows each new state at once (ruling R1).
    TestBed.inject(PlaybackSpeed).speed.set('instant');
    gameService.startGame(2, 1, [], undefined, 'guozhan');
    fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
  });

  it('plays the injure sound when someone takes damage, once', () => {
    expect(effects()).toEqual([]);
    logEvent({ kind: 'DamageDealtEvent', damage: { target: { kind: 'seat', seatId: 'seat-0' }, amount: 1 } } as never);
    expect(effects()).toEqual([EFFECT_URLS.injure]);
  });

  it('plays the hard injure sound instead for 2 or more damage in one hit', () => {
    logEvent({ kind: 'DamageDealtEvent', damage: { target: { kind: 'seat', seatId: 'seat-0' }, amount: 2, nature: 'normal' } } as never);
    expect(effects()).toEqual([EFFECT_URLS['injure-hard']]);
  });

  it('keeps the hit animation of the damaged seat for as long as it plays, then drops it, without waiting', () => {
    jest.useFakeTimers();
    try {
      const shown = () => (fixture.componentInstance as unknown as { damageEffects(): Record<string, { image: string }> }).damageEffects();
      logEvent({ kind: 'DamageDealtEvent', damage: { target: { kind: 'seat', seatId: 'seat-0' }, amount: 1, nature: 'fire', cause: { card: { as: 'blaze' } } } } as never);
      expect(shown()['seat-0'].image).toBe('fire');
      jest.advanceTimersByTime(spriteDurationMs('fire') - 1);
      expect(shown()['seat-0']).toBeDefined();
      jest.advanceTimersByTime(1);
      expect(shown()['seat-0']).toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });

  it('plays the chain animation on a seat that turns chained, and nothing when it is unchained', () => {
    jest.useFakeTimers();
    try {
      const shown = () => (fixture.componentInstance as unknown as { damageEffects(): Record<string, { image: string }> }).damageEffects();
      logEvent({ kind: 'ChainToggledEvent', seatId: 'seat-0', chained: false } as never);
      expect(shown()['seat-0']).toBeUndefined();
      logEvent({ kind: 'ChainToggledEvent', seatId: 'seat-0', chained: true } as never);
      expect(shown()['seat-0'].image).toBe('chain');
      jest.advanceTimersByTime(spriteDurationMs('chain'));
      expect(shown()['seat-0']).toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });

  it('plays the injure sound for plain HP loss', () => {
    logEvent({ kind: 'HpLostEvent', seatId: 'seat-0', amount: 1 });
    expect(effects()).toEqual([EFFECT_URLS.injure]);
  });

  it('plays the heal sound when someone recovers HP', () => {
    logEvent({ kind: 'HealEvent', target: { kind: 'seat', seatId: 'seat-0' }, amount: 1 });
    expect(effects()).toEqual([EFFECT_URLS.heal]);
  });

  describe('Compete popup', () => {
    const nine = { instanceId: 'c9', definitionId: 'sha', suit: 'spade' as const, rank: 9 };
    const seven = { instanceId: 'c7', definitionId: 'shan', suit: 'heart' as const, rank: 7 };
    const owner = { kind: 'general' as const, seatId: 'seat-0', slot: 'main' as const, skillId: 'heavens-justice' };
    const compete = (): GameState['log'] => [
      { kind: 'CardShownEvent', seatId: 'seat-0', card: nine, abilityId: 'heavens-justice' },
      { kind: 'CardShownEvent', seatId: 'seat-1', card: seven, abilityId: 'heavens-justice' },
      { kind: 'AbilityUsedEvent', owner, abilityId: 'heavens-justice', outcome: 'compete-won', targetSeatId: 'seat-1' },
    ];
    const append = async (events: GameState['log']) => {
      (gameService as unknown as { _state: { update(f: (s: GameState) => GameState): void } })._state.update((s) => ({ ...s, log: [...s.log, ...events] }));
      fixture.detectChanges();
      await fixture.whenStable();
    };
    const popups = () => document.querySelectorAll('app-compete-dialog');

    afterEach(() => {
      TestBed.inject(MatDialog).closeAll();
      jest.clearAllTimers();
      jest.useRealTimers();
    });

    it('opens for a Compete that happens while the board is open, once', async () => {
      expect(popups()).toHaveLength(0);
      await append(compete());
      expect(popups()).toHaveLength(1);
      expect(popups()[0].textContent).toContain('Heaven');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(popups()).toHaveLength(1);
    });

    it('is themed in the source seat’s Force', async () => {
      await append(compete());
      const force = gameService.state()!.seats[0].kingdom;
      expect(document.querySelector('.cdk-overlay-pane')!.className).toContain(`force-dialog-${force === 'hidden' ? 'none' : force}`);
    });

    it('shows Competes one after another, each closing itself when its countdown ends', async () => {
      jest.useFakeTimers();
      await append([...compete(), ...compete()]);
      expect(popups()).toHaveLength(1);
      const first = popups()[0];
      expect(first.querySelector('button.continue')).toBeNull();
      jest.advanceTimersByTime(4200 + 5000);
      fixture.detectChanges();
      await fixture.whenStable();
      jest.advanceTimersByTime(400);
      fixture.detectChanges();
      expect(popups()).toHaveLength(1);
      expect(popups()[0]).not.toBe(first);
    });
  });

  describe('Resolution notice popup', () => {
    const blaze = (): GameState['log'] => [
      { kind: 'CardPlayedEvent', seatId: 'seat-0', card: { as: 'blaze', colour: 'red', physical: [] }, targets: [{ kind: 'seat', seatId: 'seat-1' }] },
      { kind: 'CardShownEvent', seatId: 'seat-1', card: { instanceId: 'x', definitionId: 'sha', suit: 'heart', rank: 7 }, abilityId: 'blaze' },
      { kind: 'DamageDealtEvent', damage: { source: { kind: 'seat', seatId: 'seat-0' }, target: { kind: 'seat', seatId: 'seat-1' }, amount: 1, nature: 'fire' } },
    ] as unknown as GameState['log'];
    const append = async (events: GameState['log']) => {
      (gameService as unknown as { _state: { update(f: (s: GameState) => GameState): void } })._state.update((s) => ({ ...s, log: [...s.log, ...events] }));
      fixture.detectChanges();
      await fixture.whenStable();
    };
    const popups = () => document.querySelectorAll('app-resolution-notice-dialog');
    const run = async (ms: number) => {
      for (let t = 0; t < ms; t += 250) {
        jest.advanceTimersByTime(250);
        fixture.detectChanges();
        await fixture.whenStable();
      }
    };

    afterEach(() => {
      TestBed.inject(MatDialog).closeAll();
      jest.clearAllTimers();
      jest.useRealTimers();
    });

    it('opens in the middle of the screen for a resolution that happens while the board is open, themed in the source seat’s Force, and holds playback', async () => {
      jest.useFakeTimers();
      await append(blaze());
      await run(1000);
      expect(popups()).toHaveLength(1);
      expect(popups()[0].textContent).toContain('Blaze hit');
      const force = gameService.state()!.seats[0].kingdom;
      expect(document.querySelector('.cdk-overlay-pane')!.className).toContain(`force-dialog-${force === 'hidden' ? 'none' : force}`);
      expect(fixture.debugElement.injector.get(PlaybackDirector).idle()).toBe(false);
    });

    it('closes itself after 5 seconds and lets playback go on', async () => {
      jest.useFakeTimers();
      await append(blaze());
      await run(1000);
      expect(popups()).toHaveLength(1);
      // The clock starts once the popup has appeared (NOTICE_ENTRY_MS), then runs the 5 seconds.
      await run(NOTICE_ENTRY_MS + NOTICE_SECONDS * 1000);
      expect(popups()).toHaveLength(0);
      expect(fixture.debugElement.injector.get(PlaybackDirector).notices()).toEqual([]);
      expect(fixture.debugElement.injector.get(PlaybackDirector).idle()).toBe(true);
    });
  });
});

describe('GameBoard: the judgment popup', () => {
  let gameService: GameService;
  const overlayText = () => (document.querySelector('.cdk-overlay-container') as HTMLElement).textContent!;
  const popups = () => TestBed.inject(MatDialog).openDialogs.filter((d) => d.componentInstance instanceof JudgmentDialog && d.getState() === MatDialogState.OPEN);
  const settle = async (fixture: ReturnType<typeof TestBed.createComponent<GameBoard>>) => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const start = (eliminated: string[] = []) => {
    gameService.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
    settleJudgment(gameService, eliminated);
    return TestBed.createComponent(GameBoard);
  };

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [GameBoard],
      providers: [provideRouter([{ path: 'setup', children: [] }])],
    }).compileComponents();
    gameService = TestBed.inject(GameService);
    // Not about playback: the board shows each new state at once (ruling R1).
    TestBed.inject(PlaybackSpeed).speed.set('instant');
    gameService.botDelayMs = 1_000_000;
  });

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    jest.clearAllTimers();
    jest.useRealTimers();
    localStorage.clear();
  });

  it('opens the popup while a judgment is on show, and closes it when it is acknowledged', async () => {
    jest.useFakeTimers();
    const fixture = start();
    await settle(fixture);
    expect(popups()).toHaveLength(1);
    expect(overlayText()).toContain('Judgment');
    // The sequence has played: acknowledging it closes the popup at once.
    jest.advanceTimersByTime(4100);
    await settle(fixture);
    gameService.closeJudgment('seat-0');
    await settle(fixture);
    expect(popups()).toHaveLength(0);
  });

  it('keeps the sequence playing when a later state arrives and the viewer owes a decision', async () => {
    jest.useFakeTimers();
    const fixture = start();
    await settle(fixture);
    const dialog = popups()[0];
    const stage = document.querySelector('.cdk-overlay-container app-judgment-stage');
    expect(stage).not.toBeNull();
    expect(document.querySelector('.cdk-overlay-container .pc.up')).toBeNull();
    // Online: the server has moved on, and the viewer already owes the next decision.
    const online = gameService as unknown as { clockWaitsForPlayback: boolean; legalActions: unknown };
    online.clockWaitsForPlayback = false;
    online.legalActions = signal<Action[]>([{ kind: 'EndPhaseAction', seatId: 'seat-0' }]);
    (gameService as unknown as { _state: { update(f: (s: GameState) => GameState): void } })._state.update((s) => ({
      ...s,
      judgmentView: undefined,
      pendingResponse: { id: 'r1', respondingSeatId: 'seat-0', allowedActionKinds: ['PassAction'], context: { effect: { kind: 'noop' } as never } },
    }));
    await settle(fixture);
    expect(popups()).toHaveLength(1);
    expect(popups()[0]).toBe(dialog);
    expect(document.querySelector('.cdk-overlay-container app-judgment-stage')).toBe(stage);
    expect(document.querySelector('.cdk-overlay-container .pc.up')).toBeNull();
    jest.advanceTimersByTime(2100);
    fixture.detectChanges();
    expect(document.querySelector('.cdk-overlay-container .stamp.show')).not.toBeNull();
    expect(popups()[0]).toBe(dialog);
    jest.advanceTimersByTime(900);
    fixture.detectChanges();
    expect(document.querySelector('.cdk-overlay-container .cons.on')).not.toBeNull();
    expect(popups()[0]).toBe(dialog);
    jest.advanceTimersByTime(1099);
    fixture.detectChanges();
    expect(popups()[0]).toBe(dialog);
    jest.advanceTimersByTime(1);
    await settle(fixture);
    expect(popups()).toHaveLength(0);
  });

  it('the action list of the board does not offer the close, which belongs to the popup', async () => {
    const fixture = start();
    await settle(fixture);
    const list = (fixture.nativeElement as HTMLElement).querySelector('app-action-list')!;
    expect(gameService.legalActions().some((a) => a.kind === 'AcknowledgeJudgmentAction')).toBe(true);
    expect([...list.querySelectorAll('button')].map((b) => b.textContent!.trim())).not.toContain('Close');
  });

  it('has no button to close the popup; its countdown acknowledges the judgment once the sequence has played', async () => {
    jest.useFakeTimers();
    const fixture = start();
    await settle(fixture);
    expect(document.querySelector('.cdk-overlay-container button.close')).toBeNull();
    expect(document.querySelector('.cdk-overlay-container mat-dialog-actions button')).toBeNull();
    jest.advanceTimersByTime(2100 + 2000 + 5000 + 500);
    await settle(fixture);
    expect(gameService.judgmentSettled()).toBe(false);
    expect(gameService.state()!.log.find((e) => e.kind === 'JudgmentAcknowledgedEvent')).toMatchObject({ seatId: 'seat-0', source: 'timeout' });
  });

  it('shows no hand card of any seat', async () => {
    const fixture = start();
    await settle(fixture);
    const state = gameService.state()!;
    const hidden = state.zones.filter((z) => z.kind === 'hand').flatMap((z) => z.cards).map((c) => cardIdDisplayName(c.definitionId)).filter((n) => n !== cardIdDisplayName('sha') && n !== 'Lightning');
    expect(hidden.length).toBeGreaterThan(0);
    for (const name of new Set(hidden)) expect(overlayText()).not.toContain(name);
  });

  it('minimizing it shows the banner titled Judgment; clicking the banner restores it', async () => {
    const fixture = start();
    await settle(fixture);
    (document.querySelector('.cdk-overlay-container button.minimize') as HTMLButtonElement).click();
    fixture.detectChanges();
    const pane = document.querySelector('.cdk-overlay-pane') as HTMLElement;
    expect(pane.classList).toContain('decision-minimized');
    const banner = (fixture.nativeElement as HTMLElement).querySelector('app-decision-banner .banner') as HTMLButtonElement;
    expect(banner.textContent).toContain('Judgment');
    banner.click();
    fixture.detectChanges();
    expect(pane.classList).not.toContain('decision-minimized');
  });

  it('updates the same popup in place when the judgment changes', async () => {
    const fixture = start();
    await settle(fixture);
    const [first] = popups();
    const inner = gameService as unknown as { _state: { update(f: (s: GameState) => GameState): void } };
    const swap = { instanceId: 'swap-1', definitionId: 'shan', suit: 'spade' as const, rank: 13 };
    inner._state.update((s) => ({
      ...s,
      judgmentView: { ...s.judgmentView!, card: swap, settled: false, changes: [{ owner: { kind: 'general', seatId: 'seat-0', slot: 'main', skillId: 'unyielding' }, abilityId: 'unyielding', card: swap, replaced: s.judgmentView!.card }] },
    }));
    await settle(fixture);
    expect(popups()).toEqual([first]);
    expect(overlayText()).toContain('replaced');
    expect(overlayText()).toContain('Waiting for');
    expect(document.querySelector('.cdk-overlay-container button.close')).toBeNull();
  });

  it('a second judgment after the first is closed gets a new popup', async () => {
    jest.useFakeTimers();
    const fixture = start();
    await settle(fixture);
    const [first] = popups();
    jest.advanceTimersByTime(4100);
    await settle(fixture);
    gameService.closeJudgment('seat-0');
    await settle(fixture);
    expect(popups()).toHaveLength(0);
    settleJudgment(gameService);
    await settle(fixture);
    expect(popups()).toHaveLength(1);
    expect(popups()[0]).not.toBe(first);
  });

  it('a viewer whose seat is a bot sees the popup and its countdown', async () => {
    const fixture = start(['seat-0']);
    await settle(fixture);
    expect(popups()).toHaveLength(1);
    expect(document.querySelector('.cdk-overlay-container button.close')).toBeNull();
    expect(document.querySelector('.cdk-overlay-container app-decision-countdown')).not.toBeNull();
  });

  it('switching language updates the open popup, and a minimized one including its banner', async () => {
    const fixture = start();
    await settle(fixture);
    const title = () => document.querySelector('.cdk-overlay-container h2')!.textContent;
    expect(title()).toContain('Judgment');
    await TestBed.inject(I18n).setLocale('vi');
    await settle(fixture);
    expect(title()).toContain('Phán xét');
    (document.querySelector('.cdk-overlay-container button.minimize') as HTMLButtonElement).click();
    fixture.detectChanges();
    await TestBed.inject(I18n).setLocale('en');
    await settle(fixture);
    await new Promise((resolve) => setTimeout(resolve, 400));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('app-decision-banner .banner')!.textContent).toContain('Judgment');
    expect(popups()).toHaveLength(1);
  });

  describe('a skill that may change the card', () => {
    const asks = () => TestBed.inject(MatDialog).openDialogs.filter((d) => d.componentInstance instanceof AskDialog);
    const afterHead = (fixture: ReturnType<typeof TestBed.createComponent<GameBoard>>) => {
      jest.advanceTimersByTime(2100);
      fixture.detectChanges();
    };

    it('asks inside the Judgment popup, not in a second dialog, and submits the engine’s own action', async () => {
      jest.useFakeTimers();
      gameService.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
      askToChange(gameService, 'seat-0');
      const fixture = TestBed.createComponent(GameBoard);
      await settle(fixture);
      expect(popups()).toHaveLength(1);
      expect(asks()).toHaveLength(0);
      afterHead(fixture);
      const use = document.querySelector('.cdk-overlay-container .decide button.use') as HTMLButtonElement;
      expect(use).not.toBeNull();
      use.click();
      await settle(fixture);
      expect(gameService.state()!.pendingChoice).toBeUndefined();
    });

    it('asks Judge again inside the Judgment popup, with no dialog of its own, once the verdict has played', async () => {
      jest.useFakeTimers();
      gameService.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
      askToContinue(gameService, 'seat-0');
      const fixture = TestBed.createComponent(GameBoard);
      await settle(fixture);
      expect(popups()).toHaveLength(1);
      expect(asks()).toHaveLength(0);
      afterHead(fixture);
      jest.advanceTimersByTime(2100);
      fixture.detectChanges();
      expect(document.querySelector('.cdk-overlay-container .decide button.use')).not.toBeNull();
    });

    it('still opens the Ask dialog for an ask that is not a changer’s', async () => {
      gameService.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
      askToChange(gameService, 'seat-0', 1, false);
      const fixture = TestBed.createComponent(GameBoard);
      await settle(fixture);
      expect(asks()).toHaveLength(1);
    });

    it('shows others only a waiting line for the seat that is asked', async () => {
      jest.useFakeTimers();
      gameService.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
      askToChange(gameService, 'seat-1');
      const fixture = TestBed.createComponent(GameBoard);
      await settle(fixture);
      afterHead(fixture);
      expect(document.querySelector('.cdk-overlay-container .decide .waiting')!.textContent).toContain('Waiting for');
      expect(document.querySelector('.cdk-overlay-container .decide button')).toBeNull();
      expect(asks()).toHaveLength(0);
    });

    it('keeps the decision when the popup is minimized and restored', async () => {
      jest.useFakeTimers();
      gameService.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
      askToChange(gameService, 'seat-0');
      const fixture = TestBed.createComponent(GameBoard);
      await settle(fixture);
      afterHead(fixture);
      const panel = document.querySelector('.cdk-overlay-container .decide app-ask-panel');
      expect(panel).not.toBeNull();
      (document.querySelector('.cdk-overlay-container button.minimize') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(document.querySelector('.cdk-overlay-pane')!.classList).toContain('decision-minimized');
      ((fixture.nativeElement as HTMLElement).querySelector('app-decision-banner .banner') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(document.querySelector('.cdk-overlay-container .decide app-ask-panel')).toBe(panel);
      expect(gameService.state()!.pendingChoice).toBeDefined();
    });

    it('keeps its place when the language is switched while it is minimized: the rebuilt popup does not replay the sequence', async () => {
      jest.useFakeTimers();
      gameService.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
      askToChange(gameService, 'seat-0');
      const fixture = TestBed.createComponent(GameBoard);
      await settle(fixture);
      afterHead(fixture);
      (document.querySelector('.cdk-overlay-container button.minimize') as HTMLButtonElement).click();
      fixture.detectChanges();
      await TestBed.inject(I18n).setLocale('vi');
      await settle(fixture);
      jest.advanceTimersByTime(500);
      await settle(fixture);
      jest.advanceTimersByTime(50);
      fixture.detectChanges();
      // No beats advanced since the switch, yet the decision is open: the sequence is not replayed from the start.
      expect(document.querySelector('.cdk-overlay-container .decide app-ask-panel')).not.toBeNull();
      expect(gameService.state()!.pendingChoice).toBeDefined();
    });

    it('does not let a half-made card pick become the answer when the clock runs out', async () => {
      jest.useFakeTimers();
      gameService.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
      askToChange(gameService, 'seat-0');
      const fixture = TestBed.createComponent(GameBoard);
      await settle(fixture);
      const timer = fixture.componentInstance as unknown as { timer: { setTimeoutChoice(actions: unknown[]): void } };
      const spy = jest.spyOn(timer.timer, 'setTimeoutChoice');
      afterHead(fixture);
      expect(document.querySelector('.cdk-overlay-container .decide')).not.toBeNull();
      expect(spy).not.toHaveBeenCalled();
      // Nothing the viewer picks inside the popup is remembered for a timeout: it declines, as the spec says.
      const dialog = TestBed.inject(MatDialog).openDialogs.find((d) => d.componentInstance instanceof JudgmentDialog)!;
      expect((dialog.componentInstance as unknown as { data: { pickedChanged?: unknown } }).data.pickedChanged).toBeUndefined();
    });

  });
});

describe('GameBoard battle playback', () => {
  let gameService: GameService;
  let played: string[];
  let fixture: ReturnType<typeof TestBed.createComponent<GameBoard>>;
  const internal = () => gameService as unknown as { _state: { update(f: (s: GameState) => GameState): void } };
  const update = (change: (s: GameState) => GameState) => {
    internal()._state.update(change);
    fixture.detectChanges();
  };
  const append = (events: GameState['log']) => update((s) => ({ ...s, log: [...s.log, ...events] }));
  const tick = (ms: number) => {
    jest.advanceTimersByTime(ms);
    fixture.detectChanges();
  };
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const create = () => {
    fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
  };
  const effects = () => played.filter((u) => Object.values(EFFECT_URLS).includes(u));
  const director = () => fixture.debugElement.injector.get(PlaybackDirector);
  const openDialogs = <T>(type: new (...args: never[]) => T) =>
    TestBed.inject(MatDialog).openDialogs.filter((d) => d.componentInstance instanceof type && d.getState() === MatDialogState.OPEN);
  // A table of people in its first Play Phase, played by hand; returns the seat whose turn it is not.
  const playPhase = (): string => {
    gameService.startFromState(allHumanState(gameService.registry, 2, 1));
    finishSelection(gameService);
    return gameService.state()!.seats.find((s) => s.id !== gameService.activeSeatId())!.id;
  };

  beforeEach(async () => {
    jest.useFakeTimers();
    played = [];
    await TestBed.configureTestingModule({
      imports: [GameBoard],
      providers: [
        provideRouter([{ path: 'setup', children: [] }]),
        { provide: MUSIC_PLAYER_FACTORY, useValue: (url: string) => ({ loop: false, volume: 1, play: () => (played.push(url), Promise.resolve()), pause: () => undefined }) },
      ],
    }).compileComponents();
    gameService = TestBed.inject(GameService);
    gameService.botDelayMs = 1_000_000;
    gameService.instantBotDelayMs = 1_000_000;
    TestBed.inject(PlaybackSpeed).speed.set('normal');
  });

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('the hand is not playable while playback is busy', () => {
    const other = playPhase();
    create();
    const hand = () => fixture.debugElement.query(By.directive(HandView)).componentInstance as HandView;
    expect(hand().actions().length).toBeGreaterThan(0);
    append([{ kind: 'HpLostEvent', seatId: other, amount: 1 }]);
    expect(director().idle()).toBe(false);
    expect(hand().actions()).toEqual([]);
    tick(900 + 350);
    expect(director().idle()).toBe(true);
    expect(hand().actions().length).toBeGreaterThan(0);
  });

  it('the response dialog opens only after playback', async () => {
    // A deal where Seat 1's aimed Slash or Duel waits on Seat 0's own answer.
    const seed = seedWhereSeat0Answers(gameService);
    const aimed = seat1AimsAtSeat0(gameService, seed)!;
    create();
    gameService.submit(aimed);
    fixture.detectChanges();
    // The play is shown first.
    await settle();
    expect(director().idle()).toBe(false);
    expect(document.querySelector('app-response-dialog')).toBeNull();
    tick(5000);
    await settle();
    expect(director().idle()).toBe(true);
    expect(document.querySelector('app-response-dialog')).not.toBeNull();
  });

  it('a Slash and the Dodge that answers it in a later update share the resolution, and nothing stays on the overlay while idle', () => {
    const sha = (state: GameState, id: string) => cardDefinitionId(state, id) === 'sha';
    const slashAt = (target: string) =>
      gameService.legalActions().find((a) => a.kind === 'PlayCardAction' && a.targets.length === 1 && a.targets[0].kind === 'seat' && a.targets[0].seatId === target && sha(gameService.state()!, a.cardInstanceId));
    const dodges = () => {
      const state = gameService.state()!;
      return state.zones.find((z) => z.kind === 'hand' && z.ownerSeatId === 'seat-1')!.cards.some((c) => c.definitionId === 'shan');
    };
    // A vs-bots deal where the human's first Play Phase has a Slash at the bot, and the bot holds a Dodge.
    gameService.botDelayMs = 0;
    let found = false;
    for (let seed = 1; seed < 80 && !found; seed++) {
      gameService.startGame(2, seed, [], undefined, 'guozhan');
      const inOwnPlay = () => gameService.state()!.turn.ownerSeatId === 'seat-0' && gameService.state()!.phase === 'Play';
      for (let guard = 0; guard < 2000 && !inOwnPlay() && !gameService.state()!.result; guard++) {
        const legal = gameService.legalActions();
        if (legal.length > 0) gameService.submit(legal.find((a) => a.kind === 'ConfirmRevealsAction' || a.kind === 'EndPhaseAction' || a.kind === 'PassAction') ?? legal[0]);
        else jest.runOnlyPendingTimers();
      }
      found = inOwnPlay() && !!slashAt('seat-1') && dodges();
    }
    expect(found).toBe(true);
    // The bot answers some time after playback catches up, so its Dodge comes in an update of its own.
    gameService.botDelayMs = 3000;
    create();
    const el = fixture.nativeElement as HTMLElement;
    const shownCards = () => el.querySelectorAll('app-playback-layer .played app-playing-card').length;
    const arrows = () => el.querySelectorAll('app-playback-layer g.arrow').length;
    const untilIdle = () => {
      for (let i = 0; i < 200 && !director().idle(); i++) tick(100);
    };
    gameService.submit(slashAt('seat-1')!);
    fixture.detectChanges();
    untilIdle();
    expect(director().idle()).toBe(true);
    expect(gameService.state()!.pendingResponse?.respondingSeatId).toBe('seat-1');
    expect(director().centreStack().map((u) => u.as)).toEqual(['sha']);
    expect(shownCards()).toBe(0);
    expect(arrows()).toBe(0);
    tick(3000);
    expect(gameService.state()!.log.some((e) => e.kind === 'CardPlayedEvent' && e.seatId === 'seat-1' && e.card.as === 'shan')).toBe(true);
    untilIdle();
    expect(director().centreStack().map((u) => u.as)).toEqual(['sha', 'shan']);
    expect(shownCards()).toBe(0);
    expect(arrows()).toBe(0);
  });

  it('dims the seats a play does not involve only while that play is on show', () => {
    gameService.startFromState(allHumanState(gameService.registry, 3, 1));
    finishSelection(gameService);
    create();
    const [user, target, bystander] = [gameService.activeSeatId()!, ...gameService.state()!.seats.map((s) => s.id).filter((id) => id !== gameService.activeSeatId())];
    const dimmed = (seatId: string) =>
      fixture.debugElement
        .queryAll(By.directive(SeatTile))
        .map((d) => d.componentInstance as SeatTile)
        .find((t) => t.seat().id === seatId)!
        .dimmed();
    const sha = { as: 'sha', colour: 'black', suit: 'spade', rank: 7, physical: [{ instanceId: 'x-sha', definitionId: 'sha', suit: 'spade', rank: 7 }] };
    append([{ kind: 'CardPlayedEvent', seatId: user, card: sha, targets: [{ kind: 'seat', seatId: target }] } as never]);
    expect(dimmed(bystander)).toBe(true);
    expect(dimmed(target)).toBe(false);
    expect(dimmed(user)).toBe(false);
    tick(2000);
    expect(director().idle()).toBe(true);
    expect([user, target, bystander].map(dimmed)).toEqual([false, false, false]);
  });

  it('HP on the seat tile drops when the damage beat plays', () => {
    const other = playPhase();
    create();
    const tile = () =>
      fixture.debugElement
        .queryAll(By.directive(SeatTile))
        .map((d) => d.componentInstance as SeatTile)
        .find((t) => t.seat().id === other)!;
    const before = tile().seat().combinedHp;
    update((s) => ({
      ...s,
      seats: s.seats.map((seat) => (seat.id === other ? { ...seat, combinedHp: seat.combinedHp - 2 } : seat)),
      log: [...s.log, { kind: 'HpLostEvent', seatId: other, amount: 1 }, { kind: 'DamageDealtEvent', damage: { target: { kind: 'seat', seatId: other }, amount: 1 } } as never],
    }));
    expect(tile().seat().combinedHp).toBe(before - 1);
    tick(900);
    expect(tile().seat().combinedHp).toBe(before - 2);
  });

  it('keeps the screen on while the game runs, and lets it go at Game Over and when the board closes', () => {
    const other = playPhase();
    const lock = TestBed.inject(ScreenWakeLock);
    const hold = jest.spyOn(lock, 'hold');
    const release = jest.spyOn(lock, 'release');
    create();
    expect(hold).toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();
    const winner = gameService.activeSeatId()!;
    update((s) => ({
      ...s,
      seats: s.seats.map((seat) => (seat.id === other ? { ...seat, eliminated: true } : seat)),
      log: [...s.log, { kind: 'SeatEliminatedEvent', seatId: other } as never],
      result: { endedAt: 1, winningSeatIds: [winner], losingSeatIds: [other] },
    }));
    tick(1400 + 350);
    expect(release).toHaveBeenCalled();
    release.mockClear();
    fixture.destroy();
    expect(release).toHaveBeenCalled();
  });

  it('waits for playback before Game Over (Review Focus 4)', () => {
    const other = playPhase();
    create();
    const quiet = jest.spyOn(TestBed.inject(MusicService), 'setQuiet');
    const sounds = jest.spyOn(TestBed.inject(SoundEffects), 'play');
    const winner = gameService.activeSeatId()!;
    update((s) => ({
      ...s,
      seats: s.seats.map((seat) => (seat.id === other ? { ...seat, eliminated: true } : seat)),
      log: [...s.log, { kind: 'SeatEliminatedEvent', seatId: other } as never],
      result: { endedAt: 1, winningSeatIds: [winner], losingSeatIds: [other] },
    }));
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-game-over')).toBeNull();
    expect(el.querySelector('app-round-table')).not.toBeNull();
    // The last move plays out from Seat 0's chair (Review Focus 1).
    expect((fixture.componentInstance as unknown as { viewerSeatId(): string | null }).viewerSeatId()).toBe('seat-0');
    expect(quiet).not.toHaveBeenCalledWith(true);
    expect(sounds).not.toHaveBeenCalledWith('win');
    tick(1400 + 350);
    expect(el.querySelector('app-game-over')).not.toBeNull();
    expect(quiet).toHaveBeenLastCalledWith(true);
    expect(sounds.mock.calls.filter(([effect]) => effect === 'win')).toHaveLength(1);
  });

  it('plays a sound with its beat, not with the batch', () => {
    playPhase();
    create();
    const seatId = gameService.activeSeatId()!;
    append([{ kind: 'DamageDealtEvent', damage: { target: { kind: 'seat', seatId }, amount: 1 } } as never, { kind: 'HealEvent', target: { kind: 'seat', seatId }, amount: 1 }]);
    expect(effects()).toEqual([EFFECT_URLS.injure]);
    tick(900);
    expect(effects()).toEqual([EFFECT_URLS.injure, EFFECT_URLS.heal]);
  });

  it('a judgment that follows another opens only once playback reaches it', async () => {
    gameService.startGame(3, 1, [], { judgmentNotice: true }, 'guozhan');
    settleJudgment(gameService);
    create();
    await settle();
    expect(openDialogs(JudgmentDialog)).toHaveLength(1);
    const [first] = openDialogs(JudgmentDialog);
    const view = gameService.state()!.judgmentView;
    const lost = (seatId: string): GameState['log'][number] => ({ kind: 'HpLostEvent', seatId, amount: 1 });
    // The first ends with beats still to play; the next arrives while they play.
    // The open sequence finishes before that next judgment is shown.
    update((s) => ({ ...s, judgmentView: undefined, log: [...s.log, lost('seat-1')] }));
    await settle();
    expect(openDialogs(JudgmentDialog)).toHaveLength(1);
    expect(openDialogs(JudgmentDialog)[0]).toBe(first);
    update((s) => ({ ...s, judgmentView: view, log: [...s.log, lost('seat-2')] }));
    await settle();
    expect(director().idle()).toBe(false);
    expect(openDialogs(JudgmentDialog)).toHaveLength(1);
    expect(openDialogs(JudgmentDialog)[0]).toBe(first);
    tick(5000);
    await settle();
    expect(openDialogs(JudgmentDialog)).toHaveLength(1);
  });

  it('the move that ends the game plays out before Game Over', () => {
    // The same seeded moves twice: first to count them, then to stop before the last one.
    const play = (moves: number) => {
      gameService.startFromState(allHumanState(gameService.registry, 2, 1));
      let rng = createRng(7);
      let made = 0;
      while (!gameService.state()!.result && made < moves) {
        const picked = pickRandomAction(gameService.state()!, rng, gameService.registry);
        rng = picked.rng;
        gameService.submit(picked.action);
        made++;
      }
      return { made, rng };
    };
    const { made: total } = play(5000);
    expect(gameService.state()!.result).toBeTruthy();
    const { rng } = play(total - 1);
    expect(gameService.state()!.result).toBeFalsy();
    create();
    gameService.submit(pickRandomAction(gameService.state()!, rng, gameService.registry).action);
    fixture.detectChanges();
    expect(gameService.state()!.result).toBeTruthy();
    const el = fixture.nativeElement as HTMLElement;
    expect(director().idle()).toBe(false);
    expect(el.querySelector('app-game-over')).toBeNull();
    expect(el.querySelector('app-round-table')).not.toBeNull();
    tick(60_000);
    expect(director().idle()).toBe(true);
    expect(el.querySelector('app-game-over')).not.toBeNull();
  });

  describe('Compete popup', () => {
    const nine = { instanceId: 'c9', definitionId: 'sha', suit: 'spade' as const, rank: 9 };
    const seven = { instanceId: 'c7', definitionId: 'shan', suit: 'heart' as const, rank: 7 };
    const owner = { kind: 'general' as const, seatId: 'seat-0', slot: 'main' as const, skillId: 'heavens-justice' };
    const compete = (): GameState['log'] => [
      { kind: 'CardShownEvent', seatId: 'seat-0', card: nine, abilityId: 'heavens-justice' },
      { kind: 'CardShownEvent', seatId: 'seat-1', card: seven, abilityId: 'heavens-justice' },
      { kind: 'AbilityUsedEvent', owner, abilityId: 'heavens-justice', outcome: 'compete-won', targetSeatId: 'seat-1' },
    ];
    const heal: GameState['log'][number] = { kind: 'HealEvent', target: { kind: 'seat', seatId: 'seat-0' }, amount: 1 };

    it('local: playback waits while a Compete popup is open', async () => {
      gameService.startGame(2, 1, [], undefined, 'guozhan');
      create();
      append([...compete(), heal]);
      await settle();
      expect(openDialogs(CompeteDialog)).toHaveLength(1);
      tick(5000);
      expect(director().idle()).toBe(false);
      expect(effects()).not.toContain(EFFECT_URLS.heal);
      TestBed.inject(MatDialog).closeAll();
      await settle();
      tick(1000);
      expect(effects()).toContain(EFFECT_URLS.heal);
      tick(1000);
      expect(director().idle()).toBe(true);
    });

    // The online board: nothing waits for playback, and the viewer's legal actions are set by the test.
    const goOnline = () => {
      gameService.startGame(2, 1, [], undefined, 'guozhan');
      const owed = signal<Action[]>([]);
      const online = gameService as unknown as { clockWaitsForPlayback: boolean; legalActions: unknown };
      online.clockWaitsForPlayback = false;
      online.legalActions = owed;
      create();
      return owed;
    };

    it('online: an open Compete popup closes when the viewer owes a decision', async () => {
      const owed = goOnline();
      append([...compete(), heal]);
      await settle();
      expect(openDialogs(CompeteDialog)).toHaveLength(1);
      // Nothing holds online: playback goes on behind the popup.
      tick(5000);
      expect(director().idle()).toBe(true);
      expect(openDialogs(CompeteDialog)).toHaveLength(1);
      update((s) => ({ ...s, pendingResponse: { id: 'r1', respondingSeatId: 'seat-0', allowedActionKinds: ['PassAction'], context: { effect: { kind: 'noop' } as never } } }));
      owed.set([{ kind: 'EndPhaseAction', seatId: 'seat-0' } as Action]);
      await settle();
      expect(openDialogs(CompeteDialog)).toHaveLength(0);
    });

    it('online: a Compete in the viewer’s own Play Phase still shows', async () => {
      const owed = goOnline();
      // Free play is not a decision owed: the popup opens and stays.
      update((s) => ({ ...s, phase: 'Play', turn: { ...s.turn, ownerSeatId: 'seat-0' } }));
      owed.set([{ kind: 'EndPhaseAction', seatId: 'seat-0' } as Action]);
      append([...compete(), heal]);
      await settle();
      expect(openDialogs(CompeteDialog)).toHaveLength(1);
      tick(2000);
      await settle();
      expect(openDialogs(CompeteDialog)).toHaveLength(1);
    });
  });

  describe('tutorial anchors', () => {
    const marked = (el: HTMLElement, id: string) => el.querySelectorAll(`[data-tutorial="${id}"]`);

    function renderPlayPhase(width: number, height: number): HTMLElement {
      setWindowSize(width, height);
      const scenario = PLAY_BOARD_SCENARIOS.find((s) => s.id === 'play-own-turn')!;
      gameService.startFromState(scenario.build(gameService.registry));
      const fixture = TestBed.createComponent(GameBoard);
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('puts one anchor on each part of the large board a lesson points at', () => {
      const el = renderPlayPhase(1400, 900);
      for (const id of ['seat:seat-0', 'hp:seat-0', 'generals:seat-0', 'general-info:seat-0', 'hand', 'end-phase', 'phase-indicator', 'discard-pile', 'action-history']) {
        expect({ id, count: marked(el, id).length }).toEqual({ id, count: 1 });
      }
    });

    it('anchors a seat tile for each seat on the table, not only the viewer’s', () => {
      const el = renderPlayPhase(1400, 900);
      for (const seatId of ['seat-1', 'seat-2', 'seat-3']) expect(marked(el, `seat:${seatId}`)).toHaveLength(1);
    });

    it('anchors every hand card by its card, and its Play button when it can be played', () => {
      const el = renderPlayPhase(1400, 900);
      expect(marked(el, 'hand-card:sha').length).toBeGreaterThanOrEqual(1);
      expect(marked(el, 'hand-card:peach')).toHaveLength(1);
      expect(marked(el, 'play-button:sha').length).toBeGreaterThanOrEqual(1);
      // Wuxie cannot be played in the Play Phase: its card is anchored, with no Play button to point at.
      expect(marked(el, 'hand-card:wuxie')).toHaveLength(1);
      expect(marked(el, 'play-button:wuxie')).toHaveLength(0);
    });

    it('marks the hand row, the End Phase button and the seat’s own parts on the medium board as well', () => {
      const el = renderPlayPhase(1000, 700);
      for (const id of ['seat:seat-0', 'hp:seat-0', 'hand', 'end-phase', 'phase-indicator']) expect({ id, count: marked(el, id).length }).toEqual({ id, count: 1 });
      // The medium board folds the two history tiles into a panel, so these have nothing to point at there.
      expect(marked(el, 'discard-pile')).toHaveLength(0);
      expect(marked(el, 'action-history')).toHaveLength(0);
    });

    it('anchors each seat’s equipment area and judgment area, and the chain badge of a chained seat', () => {
      setWindowSize(1400, 900);
      const scenario = PLAY_BOARD_SCENARIOS.find((s) => s.id === 'play-own-turn')!;
      let state = scenario.build(gameService.registry);
      state = equip(state, 'seat-1', 'crossbow');
      state = placeJudgment(state, 'seat-1', 'starvation');
      state = { ...state, seats: state.seats.map((s) => (s.id === 'seat-1' ? { ...s, chained: true } : s)) };
      gameService.startFromState(state);
      const fixture = TestBed.createComponent(GameBoard);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      for (const id of ['equipment:seat-1', 'judgment-area:seat-1', 'chain-badge:seat-1', 'equipment:seat-0', 'judgment-area:seat-0']) {
        expect({ id, count: marked(el, id).length }).toEqual({ id, count: 1 });
      }
      // Only a chained seat has a badge.
      expect(marked(el, 'chain-badge:seat-0')).toHaveLength(0);
      expect(marked(el, 'equipment:seat-1')[0].querySelector('app-playing-card')).not.toBeNull();
      expect(marked(el, 'judgment-area:seat-1')[0].querySelector('app-playing-card')).not.toBeNull();
    });

    it('anchors the End Phase button and nothing else in the action list', () => {
      const el = renderPlayPhase(1400, 900);
      const anchored = [...el.querySelectorAll('app-action-list [data-tutorial]')];
      expect(anchored.map((e) => e.getAttribute('data-tutorial'))).toEqual(['end-phase']);
      expect(anchored[0].textContent).toContain('End Phase');
    });
  });
});


describe('GameBoard: skipping response windows with no answer (experiment)', () => {
  let gameService: GameService;
  const used = { as: 'sha', colour: 'black', physical: [{ instanceId: 'sha-1', definitionId: 'sha', suit: 'spade', rank: 7 }] };
  const window = (as: string, allowed: string[]) =>
    ({ id: `w-${as}`, respondingSeatId: 'seat-0', allowedActionKinds: ['RespondAction', 'PassAction'], allowedCardIds: allowed, reason: { kind: 'card-effect', card: { ...used, as }, userSeatId: 'seat-1' }, context: { effect: { kind: 'noop' } } }) as never;
  const pass = { kind: 'PassAction', seatId: 'seat-0', pendingResponseId: 'w-sha' } as Action;

  const setup = async (skip: readonly AutoPassWindow[], pending: unknown, change: (s: GameState) => GameState = (s) => s) => {
    await TestBed.configureTestingModule({
      imports: [GameBoard],
      providers: [provideRouter([{ path: 'setup', children: [] }]), { provide: FEATURE_FLAGS, useValue: { ...featureFlagsFor(true), autoPassWindows: skip } }],
    }).compileComponents();
    gameService = TestBed.inject(GameService);
    TestBed.inject(PlaybackSpeed).speed.set('instant');
    gameService.startGame(2, 1, [], undefined, 'guozhan');
    const owed = signal<Action[]>([pass]);
    const online = gameService as unknown as { clockWaitsForPlayback: boolean; legalActions: unknown; _state: { update(f: (s: GameState) => GameState): void } };
    online.clockWaitsForPlayback = false;
    online.legalActions = owed;
    const submit = jest.spyOn(gameService, 'submit').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    online._state.update((s) => change({ ...s, pendingResponse: pending as never }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, submit, owed };
  };
  const dialogs = () => TestBed.inject(MatDialog).openDialogs.filter((d) => d.componentInstance instanceof ResponseDialog);

  it('the popup names no card that is barred this turn', async () => {
    const dying = { id: 'w-sha', respondingSeatId: 'seat-0', allowedActionKinds: ['RespondAction', 'PassAction'], allowedCardIds: ['peach', 'wine'], reason: { kind: 'dying', seatId: 'seat-0' }, context: { effect: { kind: 'noop' } } };
    const hand = [{ instanceId: 'b-peach', definitionId: 'peach', suit: 'heart' as const, rank: 3 }, { instanceId: 'b-wine', definitionId: 'wine', suit: 'spade' as const, rank: 9 }];
    await setup([], dying, (s) => ({
      ...s,
      seats: s.seats.map((seat) => (seat.id === 'seat-0' ? { ...seat, combinedHp: 0 } : seat)),
      zones: s.zones.map((zone) => (zone.kind === 'hand' && zone.ownerSeatId === 'seat-0' ? { ...zone, cards: hand } : zone)),
      turn: { ...s.turn, flags: { [colourBarredFlag('seat-0', 'red')]: true } },
    }));
    expect(dialogs()).toHaveLength(1);
    const text = document.querySelector('app-response-dialog')!.textContent;
    expect(text).toContain('Play a Wine to save yourself?');
    expect(text).not.toContain('Peach');
  });

  it('opens the popup as before while the list is empty', async () => {
    const { submit } = await setup([], window('sha', ['shan']));
    expect(dialogs()).toHaveLength(1);
    expect(submit).not.toHaveBeenCalled();
  });

  it('passes for the seat, once, and opens no popup for a listed window it cannot answer', async () => {
    const { fixture, submit } = await setup(AUTO_PASS_WINDOWS, window('sha', ['shan']));
    expect(dialogs()).toHaveLength(0);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledWith(pass);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('keeps the popup for a window the list leaves out (Coerce)', async () => {
    const { submit } = await setup(AUTO_PASS_WINDOWS, window('coerce', ['sha']));
    expect(dialogs()).toHaveLength(1);
    expect(submit).not.toHaveBeenCalled();
  });
});
