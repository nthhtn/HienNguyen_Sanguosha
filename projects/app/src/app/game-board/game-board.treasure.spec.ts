import { WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CardInstance, GameState } from 'engine';
import { aimedAt, allHumanState, toPlayPhaseOfSeat1 } from '../all-human-state.testing';
import { GameService } from '../game.service';
import { PlaybackSpeed } from '../playback-speed.service';
import { GameBoard } from './game-board';

const card = (instanceId: string, definitionId: string, suit: CardInstance['suit'] = 'spade', rank = 7): CardInstance => ({ instanceId, definitionId, suit, rank });

// Seat 0 is the viewer. The table is a real game with the pack, its zones filled by hand.
describe('GameBoard: cards under a Treasure', () => {
  let gameService: GameService;
  const overlay = () => document.querySelector('.cdk-overlay-container') as HTMLElement;

  beforeEach(async () => {
    // The large layout: the viewer's own seat tile and the hand lie below the table.
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 });
    await TestBed.configureTestingModule({ imports: [GameBoard], providers: [provideRouter([{ path: 'setup', children: [] }])] }).compileComponents();
    TestBed.inject(PlaybackSpeed).speed.set('instant');
    gameService = TestBed.inject(GameService);
    gameService.startFromState(allHumanState(gameService.registry, 2, 1, { addOnPackIds: ['strategicAdvantage'] }));
    while (gameService.state()!.phase === 'GeneralSelection') gameService.submit(gameService.legalActions()[0]);
    if (gameService.state()!.turn.startWindow) gameService.submit(gameService.legalActions().find((a) => a.kind === 'ConfirmRevealsAction')!);
  });
  afterEach(() => {
    overlay()?.replaceChildren();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
  });

  // `wearer` wears the Ox over `under`; hands as given.
  function deal(wearer: string, under: CardInstance[], hands: Record<string, CardInstance[]>): void {
    const writable = (gameService as unknown as { _state: WritableSignal<GameState> })._state;
    writable.update((state) => {
      const cards = new Map(Object.entries(hands).map(([id, held]) => [state.seats.find((s) => s.id === id)!.hand.zoneId, held]));
      const seat = state.seats.find((s) => s.id === wearer)!;
      cards.set(seat.equipped.zoneId, [card('ox', 'wooden-ox', 'diamond', 5)]);
      cards.set(seat.underTreasure!.zoneId, under);
      return { ...state, zones: state.zones.map((z) => (cards.has(z.id) ? { ...z, cards: cards.get(z.id)! } : z)) };
    });
  }
  function show() {
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }
  const three = [card('u1', 'peach', 'heart', 3), card('u2', 'sha'), card('u3', 'shan', 'diamond', 2)];

  it('the wearer sees them in the hand row, not in the hand count, and the number opens their names', async () => {
    deal('seat-0', three, { 'seat-0': [card('h1', 'shan'), card('h2', 'shan')] });
    const { fixture, el } = show();
    expect(el.querySelectorAll('app-hand-view .hand-card')).toHaveLength(5);
    expect(el.querySelector('.under-divider')!.textContent!.trim()).toBe('Under Wooden Ox (3)');
    expect(el.querySelector('.your-seat .hand-count')!.getAttribute('aria-label')).toBe('Cards in Hand: 2');
    (el.querySelector('.your-seat button.under-count') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const names = [...overlay().querySelectorAll('app-treasure-cards-dialog button.card')].map((b) => b.textContent!.trim());
    expect(names).toEqual(['Peach (3 ♥)', 'Slash (7 ♠)', 'Dodge (2 ♦)']);
  });

  it('another seat’s are a number only: no divider, no names, nothing to open', () => {
    deal('seat-1', three, { 'seat-0': [card('h1', 'shan')] });
    const { el } = show();
    const count = el.querySelector('app-round-table .under-count')!;
    expect(count.textContent!.trim()).toBe('3');
    expect(count.tagName).toBe('SPAN');
    expect(el.querySelector('.under-divider')).toBeNull();
    expect(el.textContent).not.toContain('Peach');
  });

  it('Use Wooden Ox asks for a hand card, and the picked card moves behind the divider', async () => {
    deal('seat-0', [], { 'seat-0': [card('h1', 'peach', 'heart', 3), card('h2', 'shan')] });
    const { fixture, el } = show();
    const use = [...el.querySelectorAll<HTMLButtonElement>('app-action-list button')].find((b) => b.textContent!.trim() === 'Use Wooden Ox')!;
    use.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(gameService.lastError()).toBeNull();
    expect(overlay().querySelector('app-selection-dialog')).not.toBeNull();
    const select = gameService.legalActions().find((a) => a.kind === 'SelectAction')!;
    gameService.submit({ ...select, ids: ['h1'] } as typeof select);
    fixture.detectChanges();
    expect(gameService.lastError()).toBeNull();
    expect(el.querySelector('.under-divider')!.textContent!.trim()).toBe('Under Wooden Ox (1)');
    const history = el.querySelector('app-action-history')!.textContent;
    expect(history).toContain('put Peach (3 ♥) under Wooden Ox');
    expect(history).not.toContain('used Wooden Ox');
  });

  it('a Dodge under the Ox is among the cards to answer with', async () => {
    toPlayPhaseOfSeat1(gameService);
    deal('seat-0', [card('u-dodge', 'shan', 'diamond', 2)], { 'seat-0': [], 'seat-1': [card('s', 'sha')] });
    gameService.submit(aimedAt(gameService, 'seat-0')!);
    expect(gameService.lastError()).toBeNull();
    const { fixture } = show();
    await fixture.whenStable();
    const options = [...overlay().querySelectorAll('app-response-dialog .card-option')].map((o) => o.textContent);
    expect(options).toEqual([expect.stringContaining('Dodge')]);
  });
});
