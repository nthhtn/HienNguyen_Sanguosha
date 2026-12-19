import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GameState } from 'engine';
import { GameBoard } from './game-board';
import { GameService } from '../game.service';
import { PlaybackSpeed } from '../playback-speed.service';
import { roleDisplayName } from '../labels';
import { setWindowSize } from '../layout.testing';

// An Identity game against bots: Seat 0's own role shows on its board, with the Lord's (public); no other living
// seat's role is ever in the DOM, its attributes or the Action History.
describe('GameBoard: Identity roles against bots', () => {
  let gameService: GameService;

  beforeEach(async () => {
    jest.useFakeTimers();
    // The large layout: the Action History tile sits beside the table.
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
  const roleOfSeat = (seatId: string) => full().seats.find((s) => s.id === seatId)!.role!;
  const roleName = (seatId: string) => roleDisplayName(roleOfSeat(seatId));
  // The whole page, overlays (dialogs) included.
  const pageText = () => document.body.textContent ?? '';
  const badges = () => [...document.querySelectorAll('app-role-badge .role-badge')].map((b) => b.getAttribute('data-role'));
  // Every attribute a screen reader or a tooltip may read, so a role cannot hide there either.
  const attributeText = () =>
    [...document.querySelectorAll('[title], [aria-label], [aria-description], [alt]')]
      .map((el) => ['title', 'aria-label', 'aria-description', 'alt'].map((a) => el.getAttribute(a) ?? '').join(' '))
      .join(' ');
  // Seat 0 and the bots choose their Generals; the bots play on until Seat 0 must act.
  const finishSelection = () => {
    for (let guard = 0; full().phase === 'GeneralSelection' && guard < 100; guard++) {
      if (gameService.activeSeatId() === 'seat-0') gameService.submit(gameService.legalActions()[0]);
      else jest.runOnlyPendingTimers();
    }
    for (let guard = 0; gameService.botThinkingSeatId() && guard < 5000; guard++) jest.runOnlyPendingTimers();
  };
  // The first seed whose Seat 0 holds a role no other seat holds (the Loyalist or the Traitor), so its name on the page
  // can only be Seat 0's.
  const startWithUniqueSeat0 = () => {
    for (let seed = 1; seed < 200; seed++) {
      gameService.startGame(5, seed, [], { deck: 'identity' }, 'identity');
      if (roleOfSeat('seat-0') !== 'lord' && full().seats.filter((s) => s.role === roleOfSeat('seat-0')).length === 1) return;
    }
    throw new Error('no seed found');
  };
  // The full Action History, opened from its tile.
  const historyText = async (fixture: { detectChanges(): void; whenStable(): Promise<unknown> }) => {
    (document.querySelector('app-action-history button.latest') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const dialog = document.querySelector('app-action-history-dialog');
    expect(dialog).not.toBeNull();
    const entries = [...dialog!.querySelectorAll('app-action-history-list li')];
    expect(entries.length).toBeGreaterThan(0);
    return dialog!.textContent!;
  };

  it("Seat 0 sees its own role and the Lord's, never another seat's", async () => {
    startWithUniqueSeat0();
    finishSelection();
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(badges().sort()).toEqual([roleOfSeat('seat-0'), 'lord'].sort());
    const others = full().seats.filter((s) => s.id !== 'seat-0' && s.role !== 'lord' && !s.eliminated);
    expect(others.length).toBeGreaterThan(0);
    const history = await historyText(fixture);
    for (const other of others) {
      const name = roleName(other.id);
      expect(name).not.toBe(roleName('seat-0'));
      expect(pageText()).not.toContain(name);
      expect(attributeText()).not.toContain(name);
      expect(history).not.toContain(name);
    }
  });

  it('Landlord: while the Landlord chooses alone, a Peasant sees the waiting line and its own role badge', async () => {
    gameService.startGame(3, 1, [], { deck: 'identity', landlordSeatId: 'seat-1' }, 'landlord');
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(full().phase).toBe('GeneralSelection');
    expect(document.querySelector('.waiting-line')).not.toBeNull();
    expect(badges()).toEqual(['peasant']);
    expect(document.querySelector('app-role-badge .role-badge')!.textContent).toContain('Your Role: Peasant');
  });
});
