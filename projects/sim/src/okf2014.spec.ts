import { OKF_2014_GENERAL_IDS, buildContentRegistry, identityMode, identityPool } from 'content';
import { describeSkillPass } from './identitySkillPass';
import type { WantedGeneral } from './identitySkillPass';

const registry = buildContentRegistry();
const ctx = { registry, mode: identityMode };

const GENERALS: WantedGeneral[] = [
  { name: 'Gu Yong', id: 'gu-yong', does: 'fires Uphold Unity', wanted: ['uphold-unity'] },
  { name: 'Ju Shou', id: 'ju-shou', does: 'fires both skills', wanted: ['progressive-strategy', 'arrow-of-the-north'] },
  { name: 'Zhu Huan', id: 'zhu-huan', does: 'fires Lure', wanted: ['lure'] },
  { name: 'Zhou Cang', id: 'zhou-cang', does: 'fires Loyal Bravery', wanted: ['loyal-bravery'] },
  { name: 'Zhang Song', id: 'zhang-song', does: 'fires both skills', wanted: ['keen-insight', 'image-offering'] },
  { name: 'Chen Qun', id: 'chen-qun', does: 'fires both skills', wanted: ['production', 'justice-and-mercy'] },
  { name: 'Cao Zhen', id: 'cao-zhen', does: 'fires Enemy Foresight', wanted: ['enemy-foresight'] },
  { name: 'Sun Luban', id: 'sun-luban', does: 'fires both skills', wanted: ['ruin-with-slander', 'pride'] },
  { name: 'Han Hao & Shi Huan', id: 'han-hao-shi-huan', does: 'fire both skills', wanted: ['reckless-abandon', 'bold-strategy'] },
  { name: 'Lady Cai', id: 'lady-cai', does: 'fires both skills', wanted: ['eavesdrop', 'surrender'] },
  { name: 'Wu Yi', id: 'wu-yi', does: 'fires Distant Charge', wanted: ['distant-charge'] },
];

// Lady Cai's Surrender needs her badly hurt, and she is seldom dealt: it fires once in the first 2600 games, at seed 1686.
// Where this file's rare skills fire close together; the other OKF specs start at other seeds.
const FIRST_SEED = 1634;

describe('simulated Identity games with the OKF 2014 Generals', () => {
  it('the OKF 2014 Generals join the pool only with okf ticked', () => {
    for (const id of OKF_2014_GENERAL_IDS) {
      expect(identityPool(registry, ['okf'])).toContain(id);
      expect(identityPool(registry, [])).not.toContain(id);
    }
  });

  describeSkillPass(ctx, 'okf', GENERALS, { firstSeed: FIRST_SEED });
});
