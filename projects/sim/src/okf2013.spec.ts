import { OKF_2013_GENERAL_IDS, buildContentRegistry, identityMode, identityPool } from 'content';
import { describeSkillPass } from './identitySkillPass';
import type { WantedGeneral } from './identitySkillPass';

const registry = buildContentRegistry();
const ctx = { registry, mode: identityMode };

const GENERALS: WantedGeneral[] = [
  { name: 'Cao Chong', id: 'cao-chong', does: 'fires Weigh the Elephant', wanted: ['weigh-the-elephant'] },
  { name: 'Guo Huai', id: 'guo-huai', does: 'fires Refined Strategy', wanted: ['refined-strategy'] },
  { name: 'Man Chong', id: 'man-chong', does: 'fires Corporal Punishment and Defense Strategy', wanted: ['corporal-punishment', 'defense-strategy'] },
  { name: 'Guan Ping', id: 'guan-ping', does: 'fires Dragon Roar', wanted: ['dragon-roar'] },
  { name: 'Liu Feng', id: 'liu-feng', does: 'takes Betrayals', wanted: ['fallen-heir'] },
  { name: 'Jian Yong', id: 'jian-yong', does: 'fires Persuade', wanted: ['persuade'] },
  { name: 'Pan Zhang and Ma Zhong', id: 'pan-zhang-and-ma-zhong', does: 'fire Silent Arrow', wanted: ['silent-arrow'] },
  { name: 'Zhu Ran', id: 'zhu-ran', does: 'ends turns with Nerves of Steel', wanted: ['nerves-of-steel'] },
  { name: 'Yu Fan', id: 'yu-fan', does: 'fires Blunt Words', wanted: ['blunt-words'] },
  { name: 'Empress Fu', id: 'empress-fu', does: 'fires one of her skills', wanted: [{ name: 'anxious-fear or plead', seen: (_state, _seat, fired) => fired.has('anxious-fear') || fired.has('plead') }] },
  { name: 'Li Ru', id: 'li-ru', does: 'fires a skill', wanted: [{ name: 'vanishing-act or extermination', seen: (_state, _seat, fired) => fired.has('vanishing-act') || fired.has('extermination') }] },
];

// Where this file's rare skills fire close together; the other OKF specs start at other seeds.
const FIRST_SEED = 2193;

describe('simulated Identity games with the OKF 2013 Generals', () => {
  it('the OKF 2013 Generals join the pool only with okf ticked', () => {
    for (const id of OKF_2013_GENERAL_IDS) {
      expect(identityPool(registry, ['okf'])).toContain(id);
      expect(identityPool(registry, [])).not.toContain(id);
    }
  });

  describeSkillPass(ctx, 'okf', GENERALS, { firstSeed: FIRST_SEED });
});
