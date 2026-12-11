import { allHumanState } from '../all-human-state.testing';
import { readFileSync } from 'fs';
import { join } from 'path';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GameService } from '../game.service';
import { PlaybackSpeed } from '../playback-speed.service';
import { DISPLAY_MODE_OVERRIDE } from '../display-mode-override';
import { FEATURE_FLAGS } from '../feature-flags';
import { GameBoard } from './game-board';

function resizeTo(width: number, height: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
}

function finishSelection(gameService: GameService): void {
  while (gameService.state()!.phase === 'GeneralSelection') {
    gameService.submit(gameService.legalActions()[0]);
  }
  if (gameService.state()!.turn.startWindow) {
    gameService.submit(gameService.legalActions().find((a) => a.kind === 'ConfirmRevealsAction')!);
  }
}

describe('GameBoard layouts', () => {
  let gameService: GameService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GameBoard],
      providers: [provideRouter([{ path: 'setup', children: [] }])],
    }).compileComponents();
    gameService = TestBed.inject(GameService);
    TestBed.inject(PlaybackSpeed).speed.set('instant');
  });

  afterEach(() => resizeTo(1024, 768));

  function runningBoard() {
    gameService.startFromState(allHumanState(gameService.registry, 3, 1));
    finishSelection(gameService);
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  describe('on a medium screen (900 to 1279 px wide)', () => {
    beforeEach(() => resizeTo(1133, 744));

    it('collapses the two history tiles into the History button, so the hand keeps the width', () => {
      const { fixture, el } = runningBoard();
      expect(el.querySelector('app-action-history')).toBeNull();
      expect(el.querySelector('app-discard-pile')).toBeNull();
      const toggle = el.querySelector('button.panel-toggle') as HTMLButtonElement;
      expect(toggle.getAttribute('aria-label')).toBe('History');
      toggle.click();
      fixture.detectChanges();
      expect(el.querySelector('app-board-panel')).not.toBeNull();
    });

    it('puts your seat at the foot of the table, outside the bottom box that holds the hand', () => {
      const { el } = runningBoard();
      expect(el.querySelector('app-round-table .viewer .your-seat app-seat-tile')).not.toBeNull();
      expect(el.querySelectorAll('.your-seat')).toHaveLength(1);
      expect(el.querySelector('.your-hand .your-seat')).toBeNull();
      expect(el.querySelector('.your-hand button.panel-toggle')).not.toBeNull();
    });

    it('does not ask for a rotation, even in portrait', () => {
      resizeTo(1000, 1200);
      expect(runningBoard().el.querySelector('app-small-screen-prompt')).toBeNull();
    });
  });

  describe('on a large screen (1280 px wide and up)', () => {
    beforeEach(() => resizeTo(1366, 768));

    it('keeps the two tiles, with no History button and no panel', () => {
      const { el } = runningBoard();
      expect(el.querySelector('app-action-history')).not.toBeNull();
      expect(el.querySelector('app-discard-pile')).not.toBeNull();
      expect(el.querySelector('button.panel-toggle')).toBeNull();
      expect(el.querySelector('app-board-panel')).toBeNull();
    });

    it('does not ask for a rotation, even in portrait', () => {
      resizeTo(1000, 1200);
      expect(runningBoard().el.querySelector('app-small-screen-prompt')).toBeNull();
    });
  });

  describe('on a screen too small to play (a phone)', () => {
    beforeEach(() => resizeTo(915, 412));

    it('covers a running game with the larger-screen message, and leaves the board in place underneath', () => {
      const { el } = runningBoard();
      const prompt = el.querySelector('app-small-screen-prompt')!;
      expect(prompt.textContent).toContain('Larger Screen Needed');
      expect(prompt.textContent).toContain('This game needs a tablet or computer screen. Use a larger device to play.');
      expect(el.querySelector('app-round-table')).not.toBeNull();
    });

    it('covers General selection too', () => {
      gameService.startFromState(allHumanState(gameService.registry, 3, 1));
      const fixture = TestBed.createComponent(GameBoard);
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector('app-small-screen-prompt')).not.toBeNull();
    });

    it('does not ask while there is no game', () => {
      const fixture = TestBed.createComponent(GameBoard);
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector('app-small-screen-prompt')).toBeNull();
    });
  });

  describe('on a tablet held upright', () => {
    beforeEach(() => resizeTo(744, 1133));

    it('asks to turn the device instead', () => {
      const prompt = runningBoard().el.querySelector('app-small-screen-prompt')!;
      expect(prompt.textContent).toContain('Rotate Your Device');
      expect(prompt.textContent).toContain('The Guozhan board needs a wider screen. Turn your device sideways to keep playing.');
    });
  });
});

describe('GameBoard on the phone board (installed, 915 x 412)', () => {
  let gameService: GameService;

  beforeEach(async () => {
    resizeTo(915, 412);
    await TestBed.configureTestingModule({
      imports: [GameBoard],
      providers: [
        provideRouter([{ path: 'setup', children: [] }]),
        { provide: FEATURE_FLAGS, useValue: { playOffline: true, playbackSettings: true, phoneBoard: true } },
        { provide: DISPLAY_MODE_OVERRIDE, useValue: 'fullscreen' },
      ],
    }).compileComponents();
    gameService = TestBed.inject(GameService);
    TestBed.inject(PlaybackSpeed).speed.set('instant');
  });
  afterEach(() => resizeTo(1024, 768));

  function runningBoard() {
    gameService.startFromState(allHumanState(gameService.registry, 3, 1));
    finishSelection(gameService);
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('plays on the phone board instead of the round table', () => {
    const { el } = runningBoard();
    expect(el.querySelector('app-phone-board')).not.toBeNull();
    expect(el.querySelector('app-round-table')).toBeNull();
    expect(el.querySelector('app-small-screen-prompt')).toBeNull();
  });

  it('keeps the decision and error banners above the phone board', () => {
    const { el } = runningBoard();
    const banners = el.querySelector('.banners') as HTMLElement;
    expect(banners.querySelector('app-decision-banner')).not.toBeNull();
    // jsdom does not apply this component's styles, so read the rule that lifts the banners on the compact layout.
    const source = readFileSync(join(__dirname, 'game-board.ts'), 'utf8');
    const rule = /:host-context\(\[data-layout='compact'\]\) \.banners \{([^}]*)\}/.exec(source)?.[1] ?? '';
    expect(rule).toMatch(/position: fixed/);
    expect(Number(/z-index: (\d+)/.exec(rule)?.[1])).toBeGreaterThan(1);
  });

  it('opens the History panel from the centre band', () => {
    const { fixture, el } = runningBoard();
    (el.querySelector('app-phone-centre-band button.history') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('app-board-panel')).not.toBeNull();
  });
});
