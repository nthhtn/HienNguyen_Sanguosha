#!/usr/bin/env node
// projects/sim/src/cli.ts
import { createGame } from 'engine';
import { buildContentRegistry, candidatePairs, guozhanMode } from 'content';
import { parseBotKind, runGame } from './runGame';
import { formatReport, runTournament } from './tournament';
import { collectSamples, fitPairs, fitValues, forceLifts, formatDeckTable, formatTable } from './fitGenerals';
import type { FitDeck, PickSample } from './fitGenerals';
import { checkInvariants } from './invariants';
import { compareBalance, formatBalanceReport, formatComparison, runBalance } from './balance';
import { formatIdentityBalance, runIdentityBalance, IDENTITY_SIDES } from './identity';
import { formatIdentityVersus, runIdentityVersus } from './identityVersus';

const registry = buildContentRegistry();

function playOneGame(seed: number, numSeats: number) {
  const seatIds = Array.from({ length: numSeats }, (_, i) => `seat-${i}`);
  const initialState = createGame(guozhanMode, registry, seatIds, seed);
  return runGame(initialState, { registry, mode: guozhanMode }, seed);
}

function runSingle(seed: number, numSeats: number): void {
  const { finalState, actionsSubmitted } = playOneGame(seed, numSeats);
  console.log(`Actions submitted: ${actionsSubmitted}`);
  console.log(`Result: ${JSON.stringify(finalState.result)}`);
  console.log('Event log:');
  for (const event of finalState.log) {
    console.log(JSON.stringify(event));
  }
  const violations = checkInvariants(finalState, registry);
  if (violations.length > 0) {
    console.error('Invariant violations:', violations);
    process.exitCode = 1;
  }
}

function runBatch(numGames: number, numSeats: number): void {
  let failures = 0;
  for (let seed = 0; seed < numGames; seed++) {
    const { finalState, actionsSubmitted } = playOneGame(seed, numSeats);
    const violations = checkInvariants(finalState, registry);
    if (violations.length > 0 || !finalState.result) {
      failures++;
      console.error(
        `Seed ${seed} FAILED (actions: ${actionsSubmitted}):`,
        violations.length > 0 ? violations : 'game did not terminate'
      );
    }
  }
  console.log(`${numGames - failures}/${numGames} games passed invariant checks.`);
  if (failures > 0) process.exitCode = 1;
}

function parseMirrored(option: string | undefined): boolean {
  if (option === undefined || option === 'mirrored') return true;
  if (option === 'unmirrored') return false;
  throw new Error(`Unknown option "${option}". Use mirrored or unmirrored`);
}

function runTournamentCommand(games: number, numSeats: number, challenger: string, baseline: string, firstSeed: number, option: string | undefined): void {
  const mirrored = parseMirrored(option);
  const report = runTournament({ games, seats: numSeats, challenger: parseBotKind(challenger), baseline: parseBotKind(baseline), firstSeed, mirrored });
  console.log(formatReport(report));
}

// R1: each seat count in the range plays `games` games on its own consecutive block of seeds.
function runFitGenerals(games: number, range: string, first: number, deck: string): void {
  // A bare seat count N means the range N-N.
  const match = /^(\d+)(?:-(\d+))?$/.exec(range);
  if (!match) throw new Error(`Seat range must look like 4-8 or 4, got "${range}"`);
  const [minSeats, maxSeats] = [Number(match[1]), Number(match[2] ?? match[1])];
  if (minSeats > maxSeats) throw new Error(`Seat range ${range} is empty`);
  if (deck !== 'identity' && deck !== 'kingdomWars') throw new Error(`Deck must be identity or kingdomWars, got "${deck}"`);
  const fitDeck: FitDeck = deck;
  const samples: PickSample[] = [];
  for (let seats = minSeats; seats <= maxSeats; seats++) samples.push(...collectSamples(games, seats, first + (seats - minSeats) * games, fitDeck));
  const command = `npm run sim -- fit-generals ${games} ${range} ${first} ${deck}`;
  const fit = fitValues(samples);
  process.stdout.write(fitDeck === 'kingdomWars' ? formatDeckTable(fit, fitPairs(samples, fit.values, candidatePairs()), forceLifts(samples), command) : formatTable(fit, command));
}

function parseSeatRange(range: string): [number, number] {
  // A bare seat count N means the range N-N.
  const match = /^(\d+)(?:-(\d+))?$/.exec(range);
  if (!match) throw new Error(`Seat range must look like 5-8 or 5, got "${range}"`);
  const [minSeats, maxSeats] = [Number(match[1]), Number(match[2] ?? match[1])];
  if (minSeats > maxSeats) throw new Error(`Seat range ${range} is empty`);
  return [minSeats, maxSeats];
}

// Each seat count in the range plays `games` Identity games on seeds firstSeed onward.
function runIdentityBalanceCommand(games: number, range: string, policy: string, first: number): void {
  console.log(formatIdentityBalance(runIdentityBalance({ games, seats: parseSeatRange(range), policy: parseBotKind(policy), firstSeed: first })));
}

// The challenger on one side at a time, the baseline on the others; all three sides without `side`.
function runIdentityVersusCommand(games: number, range: string, challenger: string, baseline: string, first: number, side: string | undefined): void {
  const sides = IDENTITY_SIDES.filter((s) => side === undefined || s === side);
  if (sides.length === 0) throw new Error(`Side must be lord, rebel or traitor, got "${side}"`);
  console.log(formatIdentityVersus(runIdentityVersus({ games, seats: parseSeatRange(range), challenger: parseBotKind(challenger), baseline: parseBotKind(baseline), firstSeed: first, sides })));
}

const [, , mode, arg1, arg2, arg3, arg4, arg5, arg6] = process.argv;
if (mode === 'single') {
  runSingle(Number(arg1 ?? 1), Number(arg2 ?? 4));
} else if (mode === 'batch') {
  runBatch(Number(arg1 ?? 100), Number(arg2 ?? 4));
} else if (mode === 'tournament') {
  try {
    runTournamentCommand(Number(arg1 ?? 100), Number(arg2 ?? 4), arg3 ?? 'rule-based', arg4 ?? 'rule-based-v1', Number(arg5 ?? 0), arg6);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
} else if (mode === 'balance') {
  try {
    const [games, seats, first] = [Number(arg1 ?? 100), Number(arg2 ?? 6), Number(arg5 ?? 0)];
    const a = runBalance({ games, seats, policy: parseBotKind(arg3 ?? 'rule-based'), firstSeed: first });
    const b = runBalance({ games, seats, policy: parseBotKind(arg4 ?? 'rule-based-v4'), firstSeed: first });
    console.log(`${formatBalanceReport(a)}\n${formatBalanceReport(b)}\n${formatComparison(compareBalance(a, b))}`);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
} else if (mode === 'fit-generals') {
  try {
    runFitGenerals(Number(arg1 ?? 1000), arg2 ?? '4-4', Number(arg3 ?? 0), arg4 ?? 'identity');
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
} else if (mode === 'identity-balance') {
  try {
    runIdentityBalanceCommand(Number(arg1 ?? 100), arg2 ?? '5-8', arg3 ?? 'rule-based', Number(arg4 ?? 0));
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
} else if (mode === 'identity-versus') {
  try {
    runIdentityVersusCommand(Number(arg1 ?? 100), arg2 ?? '5-8', arg3 ?? 'rule-based', arg4 ?? 'rule-based-v7', Number(arg5 ?? 0), arg6);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
} else {
  console.error(
    'Usage: sim single <seed> <numSeats> | sim batch <numGames> <numSeats> | sim balance <games> <numSeats> <policyA> <policyB> <firstSeed> | sim tournament <games> <numSeats> <challenger> <baseline> [firstSeed] [mirrored|unmirrored] | sim fit-generals <games-per-seat-count> <seats>|<minSeats>-<maxSeats> <firstSeed> [identity|kingdomWars] | sim identity-balance <games> <seats>|<minSeats>-<maxSeats> [policy] [firstSeed] | sim identity-versus <games> <seats>|<minSeats>-<maxSeats> [challenger] [baseline] [firstSeed] [lord|rebel|traitor]'
  );
  process.exitCode = 1;
}
