import { createGame } from 'engine';
import { OKF_2014_GENERAL_IDS, buildContentRegistry, identityMode, identityPool } from 'content';
import { runGame } from './runGame';
import { checkInvariants } from './invariants';
import { firedSkills } from './forcedPairing';

const registry = buildContentRegistry();
const ctx = { registry, mode: identityMode };
const rules = { addOnPackIds: ['okf'], deck: 'identity', judgmentNotice: true, logPasses: true };
const seatIds = (n: number) => Array.from({ length: n }, (_, i) => `seat-${i}`);

// Plays seeded 8-seat games until the General has fired every listed skill, checking the invariants on the way.
function playUntilFired(generalId: string, skillIds: string[], maxSeeds = 1500) {
  const failures: string[] = [];
  const fired = new Set<string>();
  for (let seed = 1; seed <= maxSeeds && fired.size < skillIds.length; seed++) {
    const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
    const { finalState } = runGame(initial, ctx, seed * 71 + 3, 30000, 'rule-based');
    const violations = checkInvariants(finalState, registry);
    if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
    if (!finalState.result) failures.push(`seed ${seed}: did not terminate`);
    for (const seat of finalState.seats) {
      if (seat.generals?.main.generalDefinitionId !== generalId) continue;
      const used = firedSkills(finalState, seat.id);
      for (const id of skillIds) if (used.has(id)) fired.add(id);
    }
  }
  expect(failures).toEqual([]);
  expect([...fired].sort()).toEqual([...skillIds].sort());
}

describe('simulated Identity games with the OKF 2014 Generals', () => {
  it('the OKF 2014 Generals join the pool only with okf ticked', () => {
    for (const id of OKF_2014_GENERAL_IDS) {
      expect(identityPool(registry, ['okf'])).toContain(id);
      expect(identityPool(registry, [])).not.toContain(id);
    }
  });

  it('rule-based bots: Gu Yong, once chosen, fires Uphold Unity with no invariant broken', () => {
    playUntilFired('gu-yong', ['uphold-unity']);
  }, 2400000);

  it('rule-based bots: Ju Shou, once chosen, fires both skills with no invariant broken', () => {
    playUntilFired('ju-shou', ['progressive-strategy', 'arrow-of-the-north']);
  }, 2400000);

  it('rule-based bots: Zhu Huan, once chosen, fires Lure with no invariant broken', () => {
    playUntilFired('zhu-huan', ['lure']);
  }, 2400000);

  it('rule-based bots: Zhou Cang, once chosen, fires Loyal Bravery with no invariant broken', () => {
    playUntilFired('zhou-cang', ['loyal-bravery']);
  }, 2400000);

  it('rule-based bots: Zhang Song, once chosen, fires both skills with no invariant broken', () => {
    playUntilFired('zhang-song', ['keen-insight', 'image-offering']);
  }, 2400000);

  it('rule-based bots: Chen Qun, once chosen, fires both skills with no invariant broken', () => {
    playUntilFired('chen-qun', ['production', 'justice-and-mercy']);
  }, 2400000);

  it('rule-based bots: Cao Zhen, once chosen, fires Enemy Foresight with no invariant broken', () => {
    playUntilFired('cao-zhen', ['enemy-foresight']);
  }, 2400000);

  it('rule-based bots: Sun Luban, once chosen, fires both skills with no invariant broken', () => {
    playUntilFired('sun-luban', ['ruin-with-slander', 'pride']);
  }, 2400000);

  it('rule-based bots: Han Hao & Shi Huan, once chosen, fires both skills with no invariant broken', () => {
    playUntilFired('han-hao-shi-huan', ['reckless-abandon', 'bold-strategy']);
  }, 2400000);

  it('rule-based bots: Lady Cai, once chosen, fires both skills with no invariant broken', () => {
    // Surrender needs her badly hurt, and she is seldom dealt: with the 2015 pool it first fires at game 1686.
    playUntilFired('lady-cai', ['eavesdrop', 'surrender'], 2500);
  }, 2400000);

  it('rule-based bots: Wu Yi, once chosen, fires Distant Charge with no invariant broken', () => {
    playUntilFired('wu-yi', ['distant-charge']);
  }, 2400000);
});
