import { createGame } from 'engine';
import { OKF_2015_GENERAL_IDS, buildContentRegistry, identityMode, identityPool } from 'content';
import { runGame } from './runGame';
import { checkInvariants } from './invariants';
import { firedSkills } from './forcedPairing';

const registry = buildContentRegistry();
const ctx = { registry, mode: identityMode };
const rules = { addOnPackIds: ['okf'], deck: 'identity', judgmentNotice: true, logPasses: true };
const seatIds = (n: number) => Array.from({ length: n }, (_, i) => `seat-${i}`);

// Plays seeded 8-seat games until the General has fired every listed skill, checking the invariants on the way.
function playUntilFired(generalId: string, skillIds: string[]) {
  const failures: string[] = [];
  const fired = new Set<string>();
  for (let seed = 1; seed <= 1500 && fired.size < skillIds.length; seed++) {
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

describe('simulated Identity games with the OKF 2015 Generals', () => {
  it('the OKF 2015 Generals join the pool only with okf ticked', () => {
    for (const id of OKF_2015_GENERAL_IDS) {
      expect(identityPool(registry, ['okf'])).toContain(id);
      expect(identityPool(registry, [])).not.toContain(id);
    }
  });

  it('rule-based bots: Zhu Zhi, once chosen, fires Stabilize the Nation with no invariant broken', () => {
    playUntilFired('zhu-zhi', ['stabilize-the-nation']);
  }, 2400000);

  it('rule-based bots: Zhang Yi, once chosen, fires Warrior\'s Regret with no invariant broken', () => {
    playUntilFired('zhang-yi', ['warriors-regret']);
  }, 2400000);


  it('rule-based bots: Lady Xiahou, once chosen, fires both skills with no invariant broken', () => {
    playUntilFired('lady-xiahou', ['collect-firewood', 'bird-song']);
  }, 2400000);


  it('rule-based bots: Gongsun Yuan, once chosen, fires Harbor Suspicion with no invariant broken', () => {
    playUntilFired('gongsun-yuan', ['harbor-suspicion']);
  }, 2400000);


  it("rule-based bots: Liu Chen, once chosen, fires Battle's End with no invariant broken", () => {
    playUntilFired('liu-chen', ['battles-end']);
  }, 2400000);


  it('rule-based bots: Cao Rui, once chosen, fires Expand and Recover and Clear Insight with no invariant broken', () => {
    playUntilFired('cao-rui', ['expand-and-recover', 'clear-insight']);
  }, 2400000);

  it('rule-based bots: Sun Xiu, once chosen, fires Banquet of Treachery and Promote Learning with no invariant broken', () => {
    playUntilFired('sun-xiu', ['banquet-of-treachery', 'promote-learning']);
  }, 2400000);

  it('rule-based bots: Quan Cong, once chosen, fires Inspire Courage with no invariant broken', () => {
    playUntilFired('quan-cong', ['inspire-courage']);
  }, 2400000);

  it('rule-based bots: Cao Xiu, once chosen, fires Trap with no invariant broken', () => {
    playUntilFired('cao-xiu', ['trap']);
  }, 2400000);

  it('rule-based bots: Zhong Yao, once chosen, fires Living Ink and Secure with no invariant broken', () => {
    playUntilFired('zhong-yao', ['living-ink', 'secure']);
  }, 2400000);

  it('rule-based bots: Guo Tu and Pang Ji, once chosen, fire Fierce Assault and Feign Innocence with no invariant broken', () => {
    playUntilFired('guo-tu-and-pang-ji', ['fierce-assault', 'feign-innocence']);
  }, 2400000);
});
