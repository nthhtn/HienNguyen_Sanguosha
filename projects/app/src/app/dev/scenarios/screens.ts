import { BoardScenario, ScreenScenario } from '../scenario';
import { freshGame, identityGameWhereSeat0Is } from '../recipe';
import { getActiveSeatId } from 'engine';

// General selection is a phase of the real board, so it opens the board on a game that has not chosen yet.
const generalSelection: BoardScenario = {
  kind: 'board',
  id: 'general-selection',
  group: 'Other Screens',
  title: 'preview.general-selection.title',
  description: 'preview.general-selection.description',
  seatCount: 4,
  build: (registry) => freshGame(registry, 7, 4),
  reaches: (s) => s.phase === 'GeneralSelection' && getActiveSeatId(s) === 'seat-0',
};

// The Identity single pick, as the Lord: five seats, so the Lord's candidates show the seated HP (printed plus 1).
const identitySelection: BoardScenario = {
  kind: 'board',
  id: 'identity-selection',
  group: 'Other Screens',
  title: 'preview.identity-selection.title',
  description: 'preview.identity-selection.description',
  seatCount: 5,
  build: (registry) => identityGameWhereSeat0Is(registry, 'lord', 5),
  reaches: (s) => s.phase === 'GeneralSelection' && getActiveSeatId(s) === 'seat-0' && s.seats[0].role === 'lord',
};

// One page for every ending: the page itself carries the switcher.
const gameOver: ScreenScenario = {
  kind: 'screen',
  id: 'game-over',
  group: 'Other Screens',
  title: 'preview.game-over.title',
  description: 'preview.game-over.description',
  component: () => import('../game-over-preview').then((m) => m.GameOverPreview),
};

export const SCREEN_SCENARIOS: (BoardScenario | ScreenScenario)[] = [generalSelection, identitySelection, gameOver];
