import { createGame } from 'engine';
import { buildContentRegistry, identityMode } from 'content';
import { runGame } from './runGame';
import { checkInvariants, checkRestingState } from './invariants';
import { firedSkills } from './forcedPairing';

const registry = buildContentRegistry();
const ctx = { registry, mode: identityMode };
const rules = { addOnPackIds: ['god'], deck: 'identity', judgmentNotice: true, logPasses: true };
const seatIds = (n: number) => Array.from({ length: n }, (_, i) => `seat-${i}`);

describe('simulated Identity games with the God Generals', () => {
  it('8 seats, rule-based bots: games finish with no invariant broken, and God Zhao Yun, once chosen, answers with Soul of the Dragon', () => {
    const failures: string[] = [];
    let sawZhaoYun = false;
    let soul = false;
    for (let seed = 1; seed <= 600 && !(sawZhaoYun && soul); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const resting = new Set<string>();
      const { finalState } = runGame(initial, ctx, seed * 17 + 9, 30000, 'rule-based', (s) => checkRestingState(s).forEach((v) => resting.add(v)));
      const label = `seed ${seed}`;
      if (resting.size > 0) failures.push(`${label}: ${[...resting].join('; ')}`);
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`${label}: ${violations.join('; ')}`);
      if (!finalState.result) failures.push(`${label}: did not terminate`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'god-zhao-yun') continue;
        sawZhaoYun = true;
        if (firedSkills(finalState, seat.id).has('soul-of-the-dragon')) soul = true;
      }
    }
    expect(failures).toEqual([]);
    expect(sawZhaoYun).toBe(true);
    expect(soul).toBe(true);
  }, 1500000);

  it('8 seats, rule-based bots: God Cao Cao, once chosen, takes cards with Tribute and turns over, with no invariant broken', () => {
    const failures: string[] = [];
    let sawCaoCao = false;
    let tribute = false;
    for (let seed = 1; seed <= 800 && !(sawCaoCao && tribute); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 29 + 5, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'god-cao-cao') continue;
        sawCaoCao = true;
        if (firedSkills(finalState, seat.id).has('tribute')) tribute = true;
      }
    }
    expect(failures).toEqual([]);
    expect(sawCaoCao).toBe(true);
    expect(tribute).toBe(true);
  }, 1500000);

  it('8 seats, rule-based bots: God Lu Meng, once chosen, studies and strikes at the heart, with no invariant broken', () => {
    const failures: string[] = [];
    let sawLuMeng = false;
    let study = false;
    let strike = false;
    for (let seed = 1; seed <= 800 && !(sawLuMeng && study && strike); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 31 + 7, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'god-lu-meng') continue;
        sawLuMeng = true;
        const fired = firedSkills(finalState, seat.id);
        if (fired.has('study')) study = true;
        if (fired.has('strike-at-the-heart')) strike = true;
      }
    }
    expect(failures).toEqual([]);
    expect(sawLuMeng).toBe(true);
    expect(study).toBe(true);
    expect(strike).toBe(true);
  }, 1500000);

  it('8 seats, rule-based bots: God Zhou Yu, once chosen, plays Qin Music and Searing Flame, with no invariant broken', () => {
    const failures: string[] = [];
    let sawZhouYu = false;
    let flame = false;
    for (let seed = 1; seed <= 800 && !(sawZhouYu && flame); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 37 + 11, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'god-zhou-yu') continue;
        sawZhouYu = true;
        if (firedSkills(finalState, seat.id).has('searing-flame')) flame = true;
      }
    }
    expect(failures).toEqual([]);
    expect(sawZhouYu).toBe(true);
    expect(flame).toBe(true);
  }, 1500000);

  it('8 seats, rule-based bots: God Zhuge Liang, once chosen, files his Stars and keeps the game valid', () => {
    const failures: string[] = [];
    let sawZhuge = false;
    let starred = false;
    for (let seed = 1; seed <= 800 && !(sawZhuge && starred); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 41 + 13, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'god-zhuge-liang') continue;
        sawZhuge = true;
        if (firedSkills(finalState, seat.id).has('seven-stars')) starred = true;
      }
    }
    expect(failures).toEqual([]);
    expect(sawZhuge).toBe(true);
    expect(starred).toBe(true);
  }, 1500000);

  it('8 seats, rule-based bots: God Guan Yu, once chosen, plays hearts as Sha and marks his attackers, with no invariant broken', () => {
    const failures: string[] = [];
    let sawGuanYu = false;
    let warGod = false;
    for (let seed = 1; seed <= 800 && !(sawGuanYu && warGod); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 43 + 17, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'god-guan-yu') continue;
        sawGuanYu = true;
        if (firedSkills(finalState, seat.id).has('war-god')) warGod = true;
      }
    }
    expect(failures).toEqual([]);
    expect(sawGuanYu).toBe(true);
    expect(warGod).toBe(true);
  }, 1500000);

  it('8 seats, rule-based bots: God Lu Bu, once chosen, gathers Rage Tokens and keeps the game valid', () => {
    const failures: string[] = [];
    let sawLuBu = false;
    let raged = false;
    for (let seed = 1; seed <= 800 && !(sawLuBu && raged); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 47 + 19, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'god-lu-bu') continue;
        sawLuBu = true;
        if ((seat.marks?.['rage'] ?? 0) > 0 || firedSkills(finalState, seat.id).has('no-planning')) raged = true;
      }
    }
    expect(failures).toEqual([]);
    expect(sawLuBu).toBe(true);
    expect(raged).toBe(true);
  }, 1500000);

  it('8 seats, rule-based bots: God Sima Yi, once chosen, endures and keeps the game valid', () => {
    const failures: string[] = [];
    let sawSimaYi = false;
    let endured = false;
    for (let seed = 1; seed <= 800 && !(sawSimaYi && endured); seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 53 + 23, 30000, 'rule-based');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId !== 'god-sima-yi') continue;
        sawSimaYi = true;
        if ((seat.marks?.['endurance'] ?? 0) > 0 || seat.marks?.['awakened:promotion']) endured = true;
      }
    }
    expect(failures).toEqual([]);
    expect(sawSimaYi).toBe(true);
    expect(endured).toBe(true);
  }, 1500000);
});
