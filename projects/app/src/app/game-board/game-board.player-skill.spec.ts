import { WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GameState } from 'engine';
import { allHumanState } from '../all-human-state.testing';
import { GameService } from '../game.service';
import { PlaybackSpeed } from '../playback-speed.service';
import { GameBoard } from './game-board';

describe('GameBoard: a skill a player holds', () => {
  const overlay = () => document.querySelector('.cdk-overlay-container') as HTMLElement;
  beforeEach(async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 });
    await TestBed.configureTestingModule({ imports: [GameBoard], providers: [provideRouter([{ path: 'setup', children: [] }])] }).compileComponents();
    TestBed.inject(PlaybackSpeed).speed.set('instant');
  });
  afterEach(() => {
    overlay()?.replaceChildren();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
  });

  it.each([['seat-0', '.your-seat'], ['seat-1', 'app-round-table']])('its badge on %s opens that seat’s details, where its text is; leaving the board closes them', async (holder, place) => {
    const game = TestBed.inject(GameService);
    game.startFromState(allHumanState(game.registry, 2, 1));
    while (game.state()!.phase === 'GeneralSelection') game.submit(game.legalActions()[0]);
    (game as unknown as { _state: WritableSignal<GameState> })._state.update((s) => ({
      ...s, seats: s.seats.map((x) => (x.id === holder ? { ...x, gainedSkills: [{ slot: 'main' as const, skillId: 'kingdomWars:bold-resolve', ofPlayer: true as const }] } : x)),
    }));
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(`${place} button.player-skill`)!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const details = () => overlay().querySelector('app-seat-details-dialog .player-skills');
    expect(details()!.textContent).toContain('they may take it back');
    fixture.destroy();
    await new Promise((r) => setTimeout(r, 250)); // the window's closing animation
    expect(details()).toBeNull();
  });
});
