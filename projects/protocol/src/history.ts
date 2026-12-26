import type { Action, GameResult, GameRules } from 'engine';
import type { ChatMessage } from './chat';
import type { ActionSource } from './game';
import type { MemberKind } from './rooms';

export interface GameSummaryPlayer {
  seatId: string;
  name: string;
  kind: MemberKind;
  botNameId?: string;
}

// One row of My Games: a finished game you played in.
export interface GameSummary {
  gameId: string;
  // When the game ended, in epoch milliseconds.
  finishedAt: number;
  players: GameSummaryPlayer[];
  result: GameResult | null;
  // The seat you played.
  yourSeat: string;
  // The mode and content packs it was played with; absent on an older game that did not store them.
  setup?: { modeId: string; contentPackIds: string[] };
}

// GET /api/me/games: your finished games, newest first.
export interface MyGames {
  games: GameSummary[];
}

export interface ReplaySeat {
  seatId: string;
  roomPlayerId: string;
  name: string;
  kind: MemberKind;
  botNameId?: string;
}

export interface ReplayAction {
  seq: number;
  seatId: string;
  source: ActionSource;
  action: Action;
  stateHash: string;
}

// GET /api/games/:id/replay: enough to rebuild a finished game exactly. The
// seed is safe to reveal because the game is over.
export interface GameReplay {
  seed: number;
  seats: ReplaySeat[];
  rules: GameRules;
  // The mode and content packs the game ran under, so it rebuilds with the right engine.
  modeId: string;
  contentPackIds: string[];
  buildId: string;
  actions: ReplayAction[];
  // Only the messages sent while this game ran.
  chat: ChatMessage[];
}
