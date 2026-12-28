import type { Effect } from 'engine';
import { makeEquipmentCard } from './index';
import { armorIgnored, ownerCard } from '../../shared/abilities';
import { abilityKey } from '../../shared/steps';
import { discardMoves } from '../../shared/skills';

type DamageStep = Extract<Effect, { kind: 'DamageEffect' }>;

// Breastplate: damage that would take all its wearer's HP may be prevented by discarding it, unless armour is
// ignored for it. Worn cards act after Generals' skills, so the amount is the final one.
export const breastplateCard = makeEquipmentCard('breastplate', 'Breastplate', 'armor', undefined, {
  abilities: {
    triggers: [
      {
        point: 'before:DamageEffect',
        // The amount is not tested here: triggers are gathered on the damage as first dealt, and a later
        // increase must still be asked about.
        condition: (state, subject, owner, registry) => {
          const { damage, acted } = subject as DamageStep;
          return (
            owner?.kind === 'equipment' &&
            damage.target.kind === 'seat' &&
            damage.target.seatId === owner.seatId &&
            damage.amount > 0 &&
            !(acted ?? []).includes(abilityKey(owner)) &&
            !(registry && armorIgnored(state, damage, registry))
          );
        },
        effect: (state, subject, owner) => {
          const step = subject as DamageStep;
          const card = ownerCard(state, owner!);
          const wearer = state.seats.find((s) => s.id === owner!.seatId);
          if (!card || !wearer || step.damage.amount < wearer.combinedHp) return [step];
          return [
            {
              kind: 'AskUseEffect',
              owner: owner!,
              abilityId: 'breastplate',
              effects: [...discardMoves(state, [card.instanceId]), { kind: 'AbilityUsedEffect', owner: owner!, abilityId: 'breastplate', outcome: 'prevented-damage' }],
              otherwise: [{ ...step, acted: [...(step.acted ?? []), abilityKey(owner!)] }],
            },
          ];
        },
      },
    ],
  },
});
