import { createGame } from 'engine';
import { OKF_2013_GENERAL_IDS, buildContentRegistry, identityMode, identityPool } from 'content';
import { runGame } from './runGame';
import { checkInvariants } from './invariants';
import { firedSkills } from './forcedPairing';

const registry = buildContentRegistry();
const ctx = { registry, mode: identityMode };
const rules = { addOnPackIds: ['okf'], deck: 'identity', judgmentNotice: true, logPasses: true };
const seatIds = (n: number) => Array.from({ length: n }, (_, i) => `seat-${i}`);

describe('simulated Identity games with the OKF 2013 Generals', () => {
  it('the OKF 2013 Generals join the pool only with okf ticked', () => {
    for (const id of OKF_2013_GENERAL_IDS) {
      expect(identityPool(registry, ['okf'])).toContain(id);
      expect(identityPool(registry, [])).not.toContain(id);
    }
  });

  it('rule-based bots: Cao Chong, once chosen, fires Weigh the Elephant with no invariant broken', () => {
    const failures: string[] = [];
    let fired = false;
    for (let seed = 1; seed <= 1500 && !fired; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 71 + 3, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'cao-chong' && firedSkills(finalState, seat.id).has('weigh-the-elephant')) fired = true;
      }
    }
    expect(failures).toEqual([]);
    expect(fired).toBe(true);
  }, 2400000);

  it('rule-based bots: Guo Huai, once chosen, fires Refined Strategy with no invariant broken', () => {
    const failures: string[] = [];
    let fired = false;
    for (let seed = 1; seed <= 1500 && !fired; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 73 + 1, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'guo-huai' && firedSkills(finalState, seat.id).has('refined-strategy')) fired = true;
      }
    }
    expect(failures).toEqual([]);
    expect(fired).toBe(true);
  }, 2400000);

  it('rule-based bots: Man Chong, once chosen, fires Corporal Punishment and Defense Strategy with no invariant broken', () => {
    const failures: string[] = [];
    const seen = new Set<string>();
    for (let seed = 1; seed <= 3000 && seen.size < 2; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 79 + 7, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'man-chong') continue;
        const fired = firedSkills(finalState, seat.id);
        for (const id of ['corporal-punishment', 'defense-strategy']) if (fired.has(id)) seen.add(id);
      }
    }
    expect(failures).toEqual([]);
    expect([...seen].sort()).toEqual(['corporal-punishment', 'defense-strategy']);
  }, 2400000);

  it('rule-based bots: Guan Ping, once chosen, fires Dragon Roar with no invariant broken', () => {
    const failures: string[] = [];
    let fired = false;
    for (let seed = 1; seed <= 2000 && !fired; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 83 + 11, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'guan-ping' && firedSkills(finalState, seat.id).has('dragon-roar')) fired = true;
      }
    }
    expect(failures).toEqual([]);
    expect(fired).toBe(true);
  }, 2400000);

  it('rule-based bots: Liu Feng, once chosen, takes Betrayals with no invariant broken', () => {
    const failures: string[] = [];
    let fired = false;
    for (let seed = 1; seed <= 2000 && !fired; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 89 + 13, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'liu-feng' && firedSkills(finalState, seat.id).has('fallen-heir')) fired = true;
      }
    }
    expect(failures).toEqual([]);
    expect(fired).toBe(true);
  }, 2400000);

  it('rule-based bots: Jian Yong, once chosen, fires Persuade with no invariant broken', () => {
    const failures: string[] = [];
    let fired = false;
    for (let seed = 1; seed <= 2000 && !fired; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 97 + 5, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'jian-yong' && firedSkills(finalState, seat.id).has('persuade')) fired = true;
      }
    }
    expect(failures).toEqual([]);
    expect(fired).toBe(true);
  }, 2400000);

  it('rule-based bots: Pan Zhang and Ma Zhong, once chosen, fire Silent Arrow with no invariant broken', () => {
    const failures: string[] = [];
    let fired = false;
    for (let seed = 1; seed <= 2000 && !fired; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 101 + 9, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'pan-zhang-and-ma-zhong' && firedSkills(finalState, seat.id).has('silent-arrow')) fired = true;
      }
    }
    expect(failures).toEqual([]);
    expect(fired).toBe(true);
  }, 2400000);

  it('rule-based bots: Zhu Ran, once chosen, ends turns with Nerves of Steel with no invariant broken', () => {
    const failures: string[] = [];
    let fired = false;
    for (let seed = 1; seed <= 2000 && !fired; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 103 + 3, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'zhu-ran' && firedSkills(finalState, seat.id).has('nerves-of-steel')) fired = true;
      }
    }
    expect(failures).toEqual([]);
    expect(fired).toBe(true);
  }, 2400000);

  it('rule-based bots: Yu Fan, once chosen, fires Blunt Words with no invariant broken', () => {
    const failures: string[] = [];
    let fired = false;
    for (let seed = 1; seed <= 2000 && !fired; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 107 + 11, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'yu-fan' && firedSkills(finalState, seat.id).has('blunt-words')) fired = true;
      }
    }
    expect(failures).toEqual([]);
    expect(fired).toBe(true);
  }, 2400000);

  it('rule-based bots: Empress Fu, once chosen, fires her skills with no invariant broken', () => {
    const failures: string[] = [];
    const seen = new Set<string>();
    for (let seed = 1; seed <= 3000 && seen.size < 1; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 109 + 13, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'empress-fu') continue;
        const fired = firedSkills(finalState, seat.id);
        for (const id of ['anxious-fear', 'plead']) if (fired.has(id)) seen.add(id);
      }
    }
    expect(failures).toEqual([]);
    expect(seen.size).toBeGreaterThan(0);
  }, 2400000);

  it('rule-based bots: Li Ru, once chosen, fires a skill with no invariant broken', () => {
    const failures: string[] = [];
    let fired = false;
    for (let seed = 1; seed <= 2500 && !fired; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 113 + 7, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'li-ru') continue;
        const f = firedSkills(finalState, seat.id);
        if (f.has('vanishing-act') || f.has('extermination')) fired = true;
      }
    }
    expect(failures).toEqual([]);
    expect(fired).toBe(true);
  }, 2400000);
});
