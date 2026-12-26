import { WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CardInstance, GameState } from 'engine';
import { allHumanState } from '../all-human-state.testing';
import { GameService } from '../game.service';
import { PlaybackSpeed } from '../playback-speed.service';
import { GameBoard } from './game-board';

const card = (instanceId: string, definitionId: string): CardInstance => ({ instanceId, definitionId, suit: 'spade', rank: 7 });

// Seat 0 is the viewer, in a real game of 4 with the pack.
describe('GameBoard: Lure Tiger', () => {
  let gameService: GameService;
  const update = (change: (state: GameState) => GameState) => (gameService as unknown as { _state: WritableSignal<GameState> })._state.update(change);
  const overlay = () => document.querySelector('.cdk-overlay-container') as HTMLElement;

  beforeEach(async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 });
    await TestBed.configureTestingModule({ imports: [GameBoard], providers: [provideRouter([{ path: 'setup', children: [] }])] }).compileComponents();
    TestBed.inject(PlaybackSpeed).speed.set('instant');
    gameService = TestBed.inject(GameService);
    gameService.startFromState(allHumanState(gameService.registry, 4, 1, { addOnPackIds: ['strategicAdvantage'] }));
    while (gameService.state()!.phase === 'GeneralSelection') gameService.submit(gameService.legalActions()[0]);
    if (gameService.state()!.turn.startWindow) gameService.submit(gameService.legalActions().find((a) => a.kind === 'ConfirmRevealsAction')!);
    update((state) => ({ ...state, zones: state.zones.map((z) => (z.kind === 'hand' && z.ownerSeatId === 'seat-0' ? { ...z, cards: [card('lt', 'lure-tiger'), card('p', 'wine')] } : z)) }));
  });
  afterEach(() => {
    overlay()?.replaceChildren();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
  });
  function show() {
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('opens the Choose Targets window, for at most 2 players', async () => {
    const { fixture, el } = show();
    (el.querySelector('app-hand-view .hand-card button.play') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const offer = gameService.legalActions().find((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 'lt');
    expect(offer).toMatchObject({ pickTargets: { min: 1, max: 2, eligibleIds: ['seat-1', 'seat-2', 'seat-3'] } });
    expect(overlay().querySelector('app-targets-dialog')).not.toBeNull();
  });

  it('marks each lured player on the table, and only them', () => {
    update((state) => ({ ...state, turn: { ...state.turn, away: ['seat-2'] } }));
    const { el } = show();
    expect(el.querySelectorAll('.tile.lured')).toHaveLength(1);
    expect(el.querySelector('app-round-table .tile.lured .status')!.textContent).toContain('Lured Away');
  });

  it('a lured viewer still sees their hand, with Info and no Play', () => {
    update((state) => ({ ...state, turn: { ...state.turn, away: ['seat-0'] } }));
    const { el } = show();
    expect(el.querySelectorAll('app-hand-view .hand-card')).toHaveLength(2);
    expect(el.querySelectorAll('app-hand-view button.info')).toHaveLength(2);
    expect(el.querySelector('app-hand-view button.play')).toBeNull();
    expect(el.querySelector('.your-seat .tile.lured')).not.toBeNull();
  });
});
