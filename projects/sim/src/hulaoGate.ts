import { createGame } from 'engine';
import { buildContentRegistry, hulaoGateMode, HULAO_GATE_SEATS } from 'content';
import { runGame } from './runGame';
import type { BotKind, RunGameResult } from './runGame';

// Hulao Gate runs: one bot plays every seat of a Hulao Gate game (Lü Bu and the three Allies).

const MAX_ACTIONS = 20000;
const registry = buildContentRegistry();

// One Hulao Gate game, every seat played by `policy`, seats `seat-0..seat-3`; Lü Bu is `lubuSeatId`, else drawn from the seed.
export function playHulaoGateGame(seed: number, policy: BotKind = 'rule-based', lubuSeatId?: string): RunGameResult {
  const seatIds = Array.from({ length: HULAO_GATE_SEATS }, (_, i) => `seat-${i}`);
  const initialState = createGame(hulaoGateMode, registry, seatIds, seed, { deck: 'identity', ...(lubuSeatId ? { lubuSeatId } : {}) });
  return runGame(initialState, { registry, mode: hulaoGateMode }, seed, MAX_ACTIONS, policy);
}
