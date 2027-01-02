import { OKF_2012_GENERAL_IDS, buildContentRegistry, identityMode, identityPool } from 'content';
import { describeSkillPass, logged } from './identitySkillPass';
import type { WantedGeneral } from './identitySkillPass';

const registry = buildContentRegistry();
const ctx = { registry, mode: identityMode };

const GENERALS: WantedGeneral[] = [
  { name: 'Cao Zhang', id: 'cao-zhang', does: 'fires Galloping General', wanted: ['galloping-general'] },
  { name: 'Xun You', id: 'xun-you', does: 'fires Element of Surprise and Wisdom and Foolishness', wanted: ['element-of-surprise', 'wisdom-and-foolishness'] },
  { name: 'Wang Yi', id: 'wang-yi', does: 'fires Secret Plan and Chastity', wanted: ['secret-plan', { name: 'chastity', seen: (state) => logged(state, 'JudgmentChangedEvent', 'chastity') }] },
  { name: 'Ma Dai', id: 'ma-dai', does: 'fires Sneak Attack', wanted: ['sneak-attack'] },
  { name: 'Liao Hua', id: 'liao-hua', does: 'gets his extra Play Phase, and Aspiration fires', wanted: ['vanguard', 'aspiration'] },
  { name: 'Guan Xing and Zhang Bao', id: 'guan-xing-and-zhang-bao', does: 'fire Paternal Souls', wanted: ['paternal-souls'] },
  { name: 'Bu Lianshi', id: 'bu-lianshi', does: 'fires Pity and Memory', wanted: ['pity', { name: 'memory', seen: (state) => logged(state, 'AbilityUsedEvent', 'memory') }] },
  { name: 'Cheng Pu', id: 'cheng-pu', does: 'fires Fierce Fire and Strong Wine', wanted: [{ name: 'fierce-fire', seen: (state) => logged(state, 'HpLostEvent', 'fierce-fire') }, 'strong-wine'] },
  { name: 'Han Dang', id: 'han-dang', does: 'fires Horsebow and Relief', wanted: ['horsebow', 'relief'] },
  { name: 'Hua Xiong', id: 'hua-xiong', does: 'loses maximum HP to red and Wine Sha', wanted: ['reliant-on-valor'] },
  { name: 'Liu Biao', id: 'liu-biao', does: 'fires Self Defense', wanted: ['self-defense'] },
  { name: 'Zhong Hui', id: 'zhong-hui', does: 'sets Rites aside, awakens and uses Rejection', wanted: ['plotting-for-power', 'insurrection', 'rejection'] },
];

// Where this file's rare skills fire close together; the other OKF specs start at other seeds.
const FIRST_SEED = 1043;

describe('simulated Identity games with the OKF 2012 Generals', () => {
  it('the OKF 2012 Generals join the pool only with okf ticked', () => {
    for (const id of OKF_2012_GENERAL_IDS) {
      expect(identityPool(registry, ['okf'])).toContain(id);
      expect(identityPool(registry, [])).not.toContain(id);
    }
  });

  describeSkillPass(ctx, 'okf', GENERALS, { firstSeed: FIRST_SEED });
});
