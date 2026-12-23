import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LUBU_FLIPPED_MARK } from 'content';
import { GameState } from 'engine';
import { GameBoard } from './game-board';
import { GameService } from '../game.service';
import { PlaybackSpeed } from '../playback-speed.service';
import { setWindowSize } from '../layout.testing';

// Hulao Gate on the board: the roles, Lü Bu's form, the flip notice and a seat in Retreat.
describe('GameBoard: Hulao Gate', () => {
  let gameService: GameService;

  beforeEach(async () => {
    jest.useFakeTimers();
    setWindowSize(1400, 900);
    await TestBed.configureTestingModule({
      imports: [GameBoard],
      providers: [provideRouter([{ path: 'setup', children: [] }])],
    }).compileComponents();
    gameService = TestBed.inject(GameService);
    gameService.botDelayMs = 0;
    TestBed.inject(PlaybackSpeed).speed.set('instant');
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    setWindowSize(1024, 768);
  });

  const full = (): GameState => gameService.state()!;
  const badges = () => [...document.querySelectorAll('app-role-badge .role-badge')].map((b) => b.getAttribute('data-role'));
  const finishSelection = () => {
    for (let guard = 0; full().phase === 'GeneralSelection' && guard < 100; guard++) {
      if (gameService.activeSeatId() === 'seat-0') gameService.submit(gameService.legalActions()[0]);
      else jest.runOnlyPendingTimers();
    }
  };
  const start = () => gameService.startGame(4, 1, [], { deck: 'identity', lubuSeatId: 'seat-1' }, 'hulao-gate');
  const board = async () => {
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  };

  it('during the Allies’ selection the screen shows the Ally’s own role, though Lü Bu never chooses', async () => {
    start();
    await board();
    expect(full().phase).toBe('GeneralSelection');
    expect(document.body.textContent).toContain('Your Role: Marshal');
    expect(full().generalSelection!.publicSeatIds).toEqual(['seat-1']);
  });

  it('shows the four roles once the game starts, and Lü Bu in his first form', async () => {
    start();
    finishSelection();
    const fixture = await board();
    expect(badges().sort()).toEqual(['center', 'lubu', 'marshal', 'vanguard']);
    expect(document.querySelector('.form-badge.lubu-form')).toBeNull();
    expect(document.querySelector('img[src*="/hulao-lu-bu.webp"]')).not.toBeNull();
    fixture.destroy();
  });

  it('shows a seat in Retreat with its turns left, in place of a dying or eliminated stamp', async () => {
    start();
    finishSelection();
    const state = full();
    const retreating: GameState = { ...state, seats: state.seats.map((s) => (s.id === 'seat-0' ? { ...s, combinedHp: 0, retreat: { turnsLeft: 2 } } : s)) };
    gameService.showState(retreating);
    const fixture = await board();
    const stamp = document.querySelector('.retreat-status');
    expect(stamp).not.toBeNull();
    expect(stamp!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Retreat 2 turns left');
    expect(document.querySelector('.tile.retreating')).not.toBeNull();
    expect(document.querySelector('.status.dying')).toBeNull();
    gameService.showState({ ...retreating, seats: retreating.seats.map((s) => (s.id === 'seat-0' ? { ...s, retreat: { turnsLeft: 1 } } : s)) });
    fixture.detectChanges();
    expect(document.querySelector('.retreat-status')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Retreat 1 turn left');
    fixture.destroy();
  });

  it('announces the flip when Lü Bu’s mark changes, and shows the Enraged God of War form', async () => {
    start();
    finishSelection();
    const fixture = await board();
    expect(document.querySelector('.flip-notice')).toBeNull();
    const state = full();
    gameService.showState({ ...state, seats: state.seats.map((s) => (s.role === 'lubu' ? { ...s, marks: { [LUBU_FLIPPED_MARK]: 1 } } : s)) });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.querySelector('.flip-notice')!.textContent).toContain('became the Enraged God of War');
    expect(document.querySelector('.form-badge.lubu-form')).toBeNull();
    expect(document.querySelector('img[src*="/hulao-lu-bu-enraged.webp"]')).not.toBeNull();
    jest.advanceTimersByTime(7000);
    fixture.detectChanges();
    expect(document.querySelector('.flip-notice')).toBeNull();
    fixture.destroy();
  });

  it('does not announce a flip that was already done when the board first looked', async () => {
    start();
    finishSelection();
    const state = full();
    gameService.showState({ ...state, seats: state.seats.map((s) => (s.role === 'lubu' ? { ...s, marks: { [LUBU_FLIPPED_MARK]: 1 } } : s)) });
    const fixture = await board();
    expect(document.querySelector('.flip-notice')).toBeNull();
    expect(document.querySelector('img[src*="/hulao-lu-bu-enraged.webp"]')).not.toBeNull();
    fixture.destroy();
  });
});
