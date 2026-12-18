import { allHumanState } from '../all-human-state.testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GameService } from '../game.service';
import { I18n } from '../i18n/i18n.service';
import { MUSIC_PLAYER_FACTORY } from '../music.service';
import { GameBoard } from './game-board';
import { roleDisplayName, seatName } from '../labels';

function finishSelection(gameService: GameService): void {
  while (gameService.state()!.phase === 'GeneralSelection') gameService.submit(gameService.legalActions()[0]);
}

describe('GameBoard in Vietnamese', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [GameBoard],
      providers: [
        provideRouter([{ path: 'setup', children: [] }]),
        { provide: MUSIC_PLAYER_FACTORY, useValue: () => ({ loop: false, volume: 1, play: () => Promise.resolve(), pause: () => undefined }) },
      ],
    }).compileComponents();
    await TestBed.inject(I18n).setLocale('vi');
  });
  afterEach(() => {
    localStorage.clear();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
  });

  it('the action history panel reads the log in Vietnamese, so the translator reaches the history', () => {
    // The tile is on the large layout; a narrower window folds it into the History panel.
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 });
    const gameService = TestBed.inject(GameService);
    gameService.startFromState(allHumanState(gameService.registry, 2, 1));
    finishSelection(gameService);
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    const latest = (fixture.nativeElement as HTMLElement).querySelector('app-action-history .text')!.textContent!;
    expect(latest).toMatch(/rút \d+ lá bài|đã chọn Tướng của mình/);
    expect(latest).not.toMatch(/drew|chose/);
  });

  it('the error banner says something went wrong in Vietnamese and keeps the engine text as the detail', async () => {
    const gameService = TestBed.inject(GameService);
    gameService.startGame(gameService.maxSeats + 1, 1, [], undefined, 'guozhan');
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const banner = el.querySelector('.error-banner .message')!;
    expect(banner.firstChild!.textContent).toBe('Đã có lỗi xảy ra. Hãy thử lại');
    expect(banner.querySelector('.detail')!.textContent).toMatch(/^Chi tiết: .*between 2 and \d+ seats/);
    await TestBed.inject(I18n).setLocale('en');
    fixture.detectChanges();
    expect(banner.firstChild!.textContent).toBe('Something went wrong. Please try again');
    expect(banner.querySelector('.detail')!.textContent).toMatch(/^Details: /);
  });
  it('the Identity waiting line reads in Vietnamese', () => {
    jest.useFakeTimers(); // the bot Lord stays on its choice
    const gameService = TestBed.inject(GameService);
    const lordOf = () => gameService.state()!.seats.find((s) => s.role === 'lord')!.id;
    for (let seed = 1; seed < 200 && (gameService.state() === null || lordOf() === 'seat-0'); seed++) {
      gameService.startGame(5, seed, [], { deck: 'identity' }, 'identity');
    }
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const name = seatName(gameService.state()!.players, lordOf(), TestBed.inject(I18n).translator);
    expect(el.querySelector('.waiting-choice .waiting-line')!.textContent!.trim()).toBe(`Đang chờ ${name} chọn Tướng…`);
    fixture.destroy();
    jest.clearAllTimers();
    jest.useRealTimers();
  });
  it('the Identity waiting card and selection screen show your role in Vietnamese', () => {
    jest.useFakeTimers(); // the bot Lord stays on its choice until the timers run
    const gameService = TestBed.inject(GameService);
    const tr = TestBed.inject(I18n).translator;
    const lordOf = () => gameService.state()!.seats.find((s) => s.role === 'lord')!.id;
    for (let seed = 1; seed < 200 && (gameService.state() === null || lordOf() === 'seat-0'); seed++) {
      gameService.startGame(5, seed, [], { deck: 'identity' }, 'identity');
    }
    const role = roleDisplayName(gameService.state()!.seats.find((s) => s.id === 'seat-0')!.role!, tr);
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.waiting-choice app-role-badge .role-name')!.textContent!.trim()).toBe(`Vai của bạn: ${role}`);
    jest.runOnlyPendingTimers(); // the bot Lord chooses
    fixture.detectChanges();
    // The shown view lags the game by the Lord's pick: until it catches up the seat's Generals are being dealt.
    expect(el.querySelector('.dealing-generals')!.textContent!.trim()).toBe('Đang chia Tướng…');
    jest.advanceTimersByTime(10000);
    fixture.detectChanges();
    expect(el.querySelector('app-general-selection .intro app-role-badge .role-name')!.textContent!.trim()).toBe(`Vai của bạn: ${role}`);
    fixture.destroy();
    jest.clearAllTimers();
    jest.useRealTimers();
  });
});
