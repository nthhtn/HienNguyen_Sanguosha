import type { SkillDefinition } from 'engine';
import { registry } from '../generals/skills.testing';
import { formationMates } from './formation';
import { besiegersOf } from './kingdom';

// Stand-in formation skills for the specs (not exported from the package): Crane Wing's effect, and one for a siege.

// Every player outside: +1 distance to the others in its owner's formation.
export const wing: SkillDefinition = {
  id: 'wing', formation: 'row',
  modifiers: { distanceTo: (s, owner, from, to) => (from !== to && formationMates(s, owner).includes(to) ? 1 : 0) },
};
// A Sha of either besieger needs two Shan from the player besieged by its owner.
export const birds: SkillDefinition = {
  id: 'birds', formation: 'siege',
  modifiers: {
    doubleShanFor: (s, owner, attacker, target) => {
      const by = besiegersOf(s, target);
      return !!by && by.includes(owner) && by.includes(attacker);
    },
  },
};

// Seats the stand-ins in the specs' registry, as the Generals `t-wing` and `t-birds`.
export function addFormationGenerals(): void {
  registry.generals.set('t-wing', { id: 't-wing', kingdom: 'Wei', maxHp: 4, skills: [wing] });
  registry.generals.set('t-birds', { id: 't-birds', kingdom: 'Wei', maxHp: 4, skills: [birds] });
}
