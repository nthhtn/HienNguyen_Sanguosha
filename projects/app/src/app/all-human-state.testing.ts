import { Action, ContentRegistry, GameRules, GameState, createGame } from 'engine';
import { botViewOf, ruleBasedPolicy } from 'bots';
import { modeById } from 'content';
import { GameService, rulesFor } from './game.service';
import { cardDefinitionId } from './labels';

// A fresh game whose every seat is a person, for service tests that drive more than one seat by hand
// (start it with `GameService.startFromState`). The local app itself always seats bots beside Seat 0.
export function allHumanState(registry: ContentRegistry, seatCount: number, seed: number, rules?: GameRules, modeId = rules?.deck === 'identity' ? 'identity' : 'guozhan'): GameState {
  const mode = modeById(modeId);
  const seatIds = Array.from({ length: seatCount }, (_, i) => `seat-${i}`);
  const created = createGame(mode, registry, seatIds, seed, rulesFor(mode, rules));
  return { ...created, players: created.players.map((p) => ({ ...p, kind: 'human' as const })) };
}

// An aimed Slash or Duel among the active seat's legal actions, at `target`.
export function aimedAt(gameService: GameService, target: string): Action | undefined {
  return gameService
    .legalActions()
    .find(
      (a) =>
        a.kind === 'PlayCardAction' &&
        a.targets.length === 1 &&
        a.targets[0].kind === 'seat' &&
        a.targets[0].seatId === target &&
        ['sha', 'duel'].includes(cardDefinitionId(gameService.state()!, a.cardInstanceId) ?? '')
    );
}

// Plays on to Seat 1's own Play phase: Seat 0 ends its turn, discarding what it owes, and Seat 1 confirms its
// Start window.
export function toPlayPhaseOfSeat1(gameService: GameService): void {
  for (let guard = 0; guard < 100; guard++) {
    const state = gameService.state()!;
    if (state.turn.ownerSeatId === 'seat-1' && state.phase === 'Play' && gameService.activeSeatId() === 'seat-1' && !state.pendingResponse && !state.pendingChoice) return;
    const legal = gameService.legalActions();
    const pick = (kind: Action['kind']) => legal.find((a) => a.kind === kind);
    // Anything else (a Start-phase skill's choice, an arrangement) is the bot policy's call, so it is always a valid move.
    const seatId = gameService.activeSeatId()!;
    gameService.submit(
      pick('ConfirmRevealsAction') ??
        pick('EndPhaseAction') ??
        pick('DiscardCardAction') ??
        pick('PassAction') ??
        ruleBasedPolicy.decide(botViewOf(state, seatId), seatId, legal, gameService.registry, null).action
    );
  }
  throw new Error('Seat 1 never reached its Play phase');
}
