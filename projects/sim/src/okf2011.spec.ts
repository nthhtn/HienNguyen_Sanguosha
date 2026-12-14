import { createGame } from 'engine';
import { OKF_2011_GENERAL_IDS, buildContentRegistry, identityMode, identityPool } from 'content';
import { runGame } from './runGame';
import { checkInvariants, checkRestingState } from './invariants';
import { firedSkills } from './forcedPairing';

const registry = buildContentRegistry();
const ctx = { registry, mode: identityMode };
const rules = { addOnPackIds: ['okf'], deck: 'identity', judgmentNotice: true, logPasses: true };
const seatIds = (n: number) => Array.from({ length: n }, (_, i) => `seat-${i}`);

describe('simulated Identity games with the OKF 2011 Generals', () => {
  it('the pool grows by the OKF Generals only when the pack is on', () => {
    expect(identityPool(registry)).toHaveLength(65);
    expect(identityPool(registry, ['okf'])).toHaveLength(65 + OKF_2011_GENERAL_IDS.length);
    for (const id of OKF_2011_GENERAL_IDS) expect(identityPool(registry, ['okf'])).toContain(id);
  });

  it('8 seats, rule-based bots: games finish with no invariant broken, and Cao Zhi, once chosen, fires Fallen Bloom', () => {
    const failures: string[] = [];
    let sawCaoZhi = false;
    let bloom = false;
    for (let seed = 1; seed <= 120 && !(sawCaoZhi && bloom); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const resting = new Set<string>();
      const { finalState } = runGame(initial, ctx, seed * 11 + 3, 30000, 'rule-based', (s) => checkRestingState(s).forEach((v) => resting.add(v)));
      const label = `seed ${seed}`;
      if (resting.size > 0) failures.push(`${label}: ${[...resting].join('; ')}`);
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`${label}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`${label}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'cao-zhi') continue;
        sawCaoZhi = true;
        if (firedSkills(finalState, seat.id).has('fallen-bloom')) bloom = true;
      }
    }
    expect(failures).toEqual([]);
    expect(sawCaoZhi).toBe(true);
    expect(bloom).toBe(true);
  }, 600000);

  it('rule-based bots: Zhang Chunhua, once chosen, turns her damage into HP loss and draws with Mourning', () => {
    const failures: string[] = [];
    let unfeeling = false;
    let mourning = false;
    for (let seed = 1; seed <= 600 && !(unfeeling && mourning); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 19 + 7, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'zhang-chunhua') continue;
        if (finalState.log.some((e) => e.kind === 'HpLostEvent' && e.abilityId === 'unfeeling')) unfeeling = true;
        if (firedSkills(finalState, seat.id).has('mourning')) mourning = true;
      }
    }
    expect(failures).toEqual([]);
    expect(unfeeling).toBe(true);
    expect(mourning).toBe(true);
  }, 600000);

  it('rule-based bots: Fa Zheng, once chosen, collects on Grudge and uses Dazzle', () => {
    const failures: string[] = [];
    let grudge = false;
    let dazzle = false;
    for (let seed = 1; seed <= 900 && !(grudge && dazzle); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 23 + 1, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'fa-zheng') continue;
        const fired = firedSkills(finalState, seat.id);
        if (fired.has('grudge')) grudge = true;
        if (fired.has('dazzle')) dazzle = true;
      }
    }
    expect(failures).toEqual([]);
    expect(grudge).toBe(true);
    expect(dazzle).toBe(true);
  }, 900000);

  it('rule-based bots: Ma Su, once chosen, takes hearts with Winning Hearts and makes his killer discard with Bottomless Tears', () => {
    const failures: string[] = [];
    let hearts = false;
    let tears = false;
    for (let seed = 1; seed <= 400 && !(hearts && tears); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 23 + 9, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'ma-su') continue;
        const fired = firedSkills(finalState, seat.id);
        if (fired.has('winning-hearts')) hearts = true;
        if (fired.has('bottomless-tears')) tears = true;
      }
    }
    expect(failures).toEqual([]);
    expect(hearts).toBe(true);
    expect(tears).toBe(true);
  }, 1200000);

  it('rule-based bots: Xu Shu, once chosen, has Tools cancelled with Speechless and recommends a seat, with no invariant broken', () => {
    const failures: string[] = [];
    let speechless = false;
    let recommended = false;
    for (let seed = 1; seed <= 500 && !(speechless && recommended); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 29 + 11, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'xu-shu') continue;
        const fired = firedSkills(finalState, seat.id);
        if (fired.has('speechless')) speechless = true;
        if (fired.has('recommendation')) recommended = true;
      }
    }
    expect(failures).toEqual([]);
    expect(speechless).toBe(true);
    expect(recommended).toBe(true);
  }, 1200000);

  it('rule-based bots: Ling Tong, once chosen, fires Whirlwind when he loses equipment, with no invariant broken', () => {
    const failures: string[] = [];
    let whirlwind = false;
    for (let seed = 1; seed <= 500 && !whirlwind; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 31 + 13, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'ling-tong' && firedSkills(finalState, seat.id).has('whirlwind')) whirlwind = true;
      }
    }
    expect(failures).toEqual([]);
    expect(whirlwind).toBe(true);
  }, 1200000);

  it('rule-based bots: Xu Sheng, once chosen, fires Broken Arms with no invariant broken', () => {
    const failures: string[] = [];
    let broken = false;
    for (let seed = 1; seed <= 500 && !broken; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 37 + 17, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'xu-sheng' && firedSkills(finalState, seat.id).has('broken-arms')) broken = true;
      }
    }
    expect(failures).toEqual([]);
    expect(broken).toBe(true);
  }, 1200000);

  it('rule-based bots: Wu Guotai, once chosen, uses Exposure and Amend with no invariant broken', () => {
    const failures: string[] = [];
    let exposure = false;
    let amend = false;
    for (let seed = 1; seed <= 600 && !(exposure && amend); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 41 + 19, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'wu-guotai') continue;
        const fired = firedSkills(finalState, seat.id);
        if (fired.has('exposure')) exposure = true;
        if (fired.has('amend')) amend = true;
      }
    }
    expect(failures).toEqual([]);
    expect(exposure).toBe(true);
    expect(amend).toBe(true);
  }, 1500000);

  it('rule-based bots: Chen Gong, once chosen, uses Brilliant Scheme and fires Delayed Wisdom with no invariant broken', () => {
    const failures: string[] = [];
    let scheme = false;
    let wisdom = false;
    for (let seed = 1; seed <= 2000 && !(scheme && wisdom); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 43 + 23, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'chen-gong') continue;
        const fired = firedSkills(finalState, seat.id);
        if (fired.has('brilliant-scheme')) scheme = true;
        if (finalState.log.some((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === 'delayed-wisdom')) wisdom = true;
      }
    }
    expect(failures).toEqual([]);
    expect(scheme).toBe(true);
    expect(wisdom).toBe(true);
  }, 1500000);

  it('rule-based bots: Gao Shun, once chosen, competes with Ambush and plays Wine as a Sha, with no invariant broken', () => {
    const failures: string[] = [];
    let ambush = false;
    let wine = false;
    for (let seed = 1; seed <= 600 && !(ambush && wine); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 47 + 29, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'gao-shun') continue;
        if (firedSkills(finalState, seat.id).has('ambush')) ambush = true;
        if (finalState.log.some((e) => e.kind === 'CardPlayedEvent' && e.seatId === seat.id && e.card.as === 'sha' && e.card.physical.some((c) => c.definitionId === 'wine'))) wine = true;
      }
    }
    expect(failures).toEqual([]);
    expect(ambush).toBe(true);
    expect(wine).toBe(true);
  }, 1500000);

  it('random bots: Yu Jin, once chosen, has black Sha stopped by Heavy Resolve, with no invariant broken', () => {
    const failures: string[] = [];
    let heavy = false;
    for (let seed = 1; seed <= 150 && !heavy; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 17 + 5, 6000, 'random');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'yu-jin' && firedSkills(finalState, seat.id).has('heavy-resolve')) heavy = true;
      }
    }
    expect(failures).toEqual([]);
    expect(heavy).toBe(true);
  }, 600000);

  it('without the pack no game ever deals an OKF General', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const state = createGame(identityMode, registry, seatIds(8), seed);
      for (const id of OKF_2011_GENERAL_IDS) expect(Object.values(state.generalSelection!.candidates).flat()).not.toContain(id);
    }
  });
});
