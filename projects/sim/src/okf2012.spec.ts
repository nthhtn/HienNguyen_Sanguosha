import { createGame } from 'engine';
import { OKF_2012_GENERAL_IDS, buildContentRegistry, identityMode, identityPool } from 'content';
import { runGame } from './runGame';
import { checkInvariants } from './invariants';
import { firedSkills } from './forcedPairing';

const registry = buildContentRegistry();
const ctx = { registry, mode: identityMode };
const rules = { addOnPackIds: ['okf'], deck: 'identity', judgmentNotice: true, logPasses: true };
const seatIds = (n: number) => Array.from({ length: n }, (_, i) => `seat-${i}`);

describe('simulated Identity games with the OKF 2012 Generals', () => {
  it('the OKF 2012 Generals join the pool only with okf ticked', () => {
    for (const id of OKF_2012_GENERAL_IDS) {
      expect(identityPool(registry, ['okf'])).toContain(id);
      expect(identityPool(registry, [])).not.toContain(id);
    }
  });

  it('rule-based bots: Cao Zhang, once chosen, fires Galloping General with no invariant broken', () => {
    const failures: string[] = [];
    let fired = false;
    for (let seed = 1; seed <= 500 && !fired; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 17 + 5, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'cao-zhang' && firedSkills(finalState, seat.id).has('galloping-general')) fired = true;
      }
    }
    expect(failures).toEqual([]);
    expect(fired).toBe(true);
  }, 1200000);

  it('rule-based bots: Xun You, once chosen, fires Element of Surprise and Wisdom and Foolishness with no invariant broken', () => {
    const failures: string[] = [];
    let surprise = false;
    let wisdom = false;
    for (let seed = 1; seed <= 1500 && !(surprise && wisdom); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 23 + 11, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'xun-you') continue;
        const fired = firedSkills(finalState, seat.id);
        if (fired.has('element-of-surprise')) surprise = true;
        if (fired.has('wisdom-and-foolishness')) wisdom = true;
      }
    }
    expect(failures).toEqual([]);
    expect(surprise).toBe(true);
    expect(wisdom).toBe(true);
  }, 1800000);

  it('rule-based bots: Wang Yi, once chosen, fires Secret Plan and Chastity with no invariant broken', () => {
    const failures: string[] = [];
    let plan = false;
    let chastity = false;
    for (let seed = 1; seed <= 1500 && !(plan && chastity); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 29 + 3, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'wang-yi') continue;
        const fired = firedSkills(finalState, seat.id);
        if (fired.has('secret-plan')) plan = true;
        if (finalState.log.some((e) => e.kind === 'JudgmentChangedEvent' && e.abilityId === 'chastity')) chastity = true;
      }
    }
    expect(failures).toEqual([]);
    expect(plan).toBe(true);
    expect(chastity).toBe(true);
  }, 1800000);

  it('rule-based bots: Ma Dai, once chosen, fires Sneak Attack with no invariant broken', () => {
    const failures: string[] = [];
    let cut = false;
    for (let seed = 1; seed <= 1500 && !cut; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 31 + 7, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'ma-dai' && firedSkills(finalState, seat.id).has('sneak-attack')) cut = true;
      }
    }
    expect(failures).toEqual([]);
    expect(cut).toBe(true);
  }, 1800000);

  it('rule-based bots: Liao Hua, once chosen, gets his extra Play Phase, and Aspiration fires, with no invariant broken', () => {
    const failures: string[] = [];
    let extra = false;
    let aspiration = false;
    for (let seed = 1; seed <= 2000 && !(extra && aspiration); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 37 + 1, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'liao-hua') continue;
        const fired = firedSkills(finalState, seat.id);
        if (fired.has('vanguard')) extra = true;
        if (fired.has('aspiration')) aspiration = true;
      }
    }
    expect(failures).toEqual([]);
    expect(extra).toBe(true);
    expect(aspiration).toBe(true);
  }, 2400000);

  it('rule-based bots: Guan Xing and Zhang Bao, once chosen, fire Paternal Souls with no invariant broken', () => {
    const failures: string[] = [];
    let fired = false;
    for (let seed = 1; seed <= 2000 && !fired; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 41 + 9, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'guan-xing-and-zhang-bao' && firedSkills(finalState, seat.id).has('paternal-souls')) fired = true;
      }
    }
    expect(failures).toEqual([]);
    expect(fired).toBe(true);
  }, 2400000);

  it('rule-based bots: Bu Lianshi, once chosen, fires Pity and Memory with no invariant broken', () => {
    const failures: string[] = [];
    let pity = false;
    let memory = false;
    for (let seed = 1; seed <= 2500 && !(pity && memory); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 43 + 5, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'bu-lianshi') continue;
        const fired = firedSkills(finalState, seat.id);
        if (fired.has('pity')) pity = true;
        if (finalState.log.some((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === 'memory')) memory = true;
      }
    }
    expect(failures).toEqual([]);
    expect(pity).toBe(true);
    expect(memory).toBe(true);
  }, 3000000);

  it('rule-based bots: Cheng Pu, once chosen, fires Fierce Fire and Strong Wine with no invariant broken', () => {
    const failures: string[] = [];
    let fire = false;
    let wine = false;
    for (let seed = 1; seed <= 2500 && !(fire && wine); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 47 + 3, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'cheng-pu') continue;
        if (finalState.log.some((e) => e.kind === 'HpLostEvent' && e.abilityId === 'fierce-fire')) fire = true;
        if (firedSkills(finalState, seat.id).has('strong-wine')) wine = true;
      }
    }
    expect(failures).toEqual([]);
    expect(fire).toBe(true);
    expect(wine).toBe(true);
  }, 3000000);

  it('rule-based bots: Han Dang, once chosen, fires Horsebow and Relief with no invariant broken', () => {
    const failures: string[] = [];
    let horsebow = false;
    let relief = false;
    for (let seed = 1; seed <= 2500 && !(horsebow && relief); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 53 + 7, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'han-dang') continue;
        const fired = firedSkills(finalState, seat.id);
        if (fired.has('horsebow')) horsebow = true;
        if (fired.has('relief')) relief = true;
      }
    }
    expect(failures).toEqual([]);
    expect(horsebow).toBe(true);
    expect(relief).toBe(true);
  }, 3000000);

  it('rule-based bots: Hua Xiong, once chosen, loses maximum HP to red and Wine Sha with no invariant broken', () => {
    const failures: string[] = [];
    let reduced = false;
    for (let seed = 1; seed <= 1500 && !reduced; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 59 + 1, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'hua-xiong' && firedSkills(finalState, seat.id).has('reliant-on-valor')) reduced = true;
      }
    }
    expect(failures).toEqual([]);
    expect(reduced).toBe(true);
  }, 2400000);

  it('rule-based bots: Liu Biao, once chosen, fires Self Defense with no invariant broken', () => {
    const failures: string[] = [];
    let fired = false;
    for (let seed = 1; seed <= 2000 && !fired; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 61 + 5, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'liu-biao' && firedSkills(finalState, seat.id).has('self-defense')) fired = true;
      }
    }
    expect(failures).toEqual([]);
    expect(fired).toBe(true);
  }, 2400000);

  it('rule-based bots: Zhong Hui, once chosen, sets Rites aside, awakens and uses Rejection with no invariant broken', () => {
    const failures: string[] = [];
    const seen = new Set<string>();
    for (let seed = 1; seed <= 3000 && seen.size < 3; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 67 + 9, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'zhong-hui') continue;
        const fired = firedSkills(finalState, seat.id);
        for (const id of ['plotting-for-power', 'insurrection', 'rejection']) if (fired.has(id)) seen.add(id);
      }
    }
    expect(failures).toEqual([]);
    expect([...seen].sort()).toEqual(['insurrection', 'plotting-for-power', 'rejection']);
  }, 2400000);
});
