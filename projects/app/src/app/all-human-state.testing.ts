import { ContentRegistry, GameRules, GameState, createGame } from 'engine';
import { modeForDeck } from 'content';
import { rulesFor } from './game.service';

// A fresh game whose every seat is a person, for service tests that drive more than one seat by hand
// (start it with `GameService.startFromState`). The local app itself always seats bots beside Seat 0.
export function allHumanState(registry: ContentRegistry, seatCount: number, seed: number, rules?: GameRules): GameState {
  const mode = modeForDeck(rules?.deck);
  const seatIds = Array.from({ length: seatCount }, (_, i) => `seat-${i}`);
  const created = createGame(mode, registry, seatIds, seed, rulesFor(mode, rules));
  return { ...created, players: created.players.map((p) => ({ ...p, kind: 'human' as const })) };
}
