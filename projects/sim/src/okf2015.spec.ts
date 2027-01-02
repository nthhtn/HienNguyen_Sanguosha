import { OKF_2015_GENERAL_IDS, buildContentRegistry, identityMode, identityPool } from 'content';
import { describeSkillPass } from './identitySkillPass';
import type { WantedGeneral } from './identitySkillPass';

const registry = buildContentRegistry();
const ctx = { registry, mode: identityMode };

const GENERALS: WantedGeneral[] = [
  { name: 'Zhu Zhi', id: 'zhu-zhi', does: 'fires Stabilize the Nation', wanted: ['stabilize-the-nation'] },
  { name: 'Zhang Yi', id: 'zhang-yi', does: "fires Warrior's Regret", wanted: ['warriors-regret'] },
  { name: 'Lady Xiahou', id: 'lady-xiahou', does: 'fires both skills', wanted: ['collect-firewood', 'bird-song'] },
  { name: 'Gongsun Yuan', id: 'gongsun-yuan', does: 'fires Harbor Suspicion', wanted: ['harbor-suspicion'] },
  { name: 'Liu Chen', id: 'liu-chen', does: "fires Battle's End", wanted: ['battles-end'] },
  { name: 'Cao Rui', id: 'cao-rui', does: 'fires Expand and Recover and Clear Insight', wanted: ['expand-and-recover', 'clear-insight'] },
  { name: 'Sun Xiu', id: 'sun-xiu', does: 'fires Banquet of Treachery and Promote Learning', wanted: ['banquet-of-treachery', 'promote-learning'] },
  { name: 'Quan Cong', id: 'quan-cong', does: 'fires Inspire Courage', wanted: ['inspire-courage'] },
  { name: 'Cao Xiu', id: 'cao-xiu', does: 'fires Trap', wanted: ['trap'] },
  { name: 'Zhong Yao', id: 'zhong-yao', does: 'fires Living Ink and Secure', wanted: ['living-ink', 'secure'] },
  { name: 'Guo Tu and Pang Ji', id: 'guo-tu-and-pang-ji', does: 'fire Fierce Assault and Feign Innocence', wanted: ['fierce-assault', 'feign-innocence'] },
];

// Where this file's rare skills fire close together; the other OKF specs start at other seeds.
const FIRST_SEED = 412;

describe('simulated Identity games with the OKF 2015 Generals', () => {
  it('the OKF 2015 Generals join the pool only with okf ticked', () => {
    for (const id of OKF_2015_GENERAL_IDS) {
      expect(identityPool(registry, ['okf'])).toContain(id);
      expect(identityPool(registry, [])).not.toContain(id);
    }
  });

  describeSkillPass(ctx, 'okf', GENERALS, { firstSeed: FIRST_SEED });
});
