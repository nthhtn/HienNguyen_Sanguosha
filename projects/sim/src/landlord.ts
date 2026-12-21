import { createGame } from 'engine';
import { buildContentRegistry, landlordMode, LANDLORD_SEATS } from 'content';
import { runGame } from './runGame';
import type { BotKind, RunGameResult } from './runGame';

// Landlord runs: one bot plays every seat of a Landlord game (the Landlord and 2 Peasants).

const MAX_ACTIONS = 20000;
const registry = buildContentRegistry();

// One Landlord game, every seat played by `policy`, seats `seat-0..seat-2`; the Landlord is `landlordSeatId`, else drawn from the seed.
export function playLandlordGame(seed: number, policy: BotKind = 'rule-based', landlordSeatId?: string): RunGameResult {
  const seatIds = Array.from({ length: LANDLORD_SEATS }, (_, i) => `seat-${i}`);
  const initialState = createGame(landlordMode, registry, seatIds, seed, { deck: 'identity', ...(landlordSeatId ? { landlordSeatId } : {}) });
  return runGame(initialState, { registry, mode: landlordMode }, seed, MAX_ACTIONS, policy);
}
