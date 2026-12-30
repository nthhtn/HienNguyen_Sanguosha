import type { AbilityOwner, Effect, GameState } from 'engine';
import { packCardData } from '../../packs';
import { isShaDamage } from '../../shared/abilities';
import { handOf } from '../../shared/queries';
import { handZoneId, ownCards } from '../../shared/skills';
import { abilityKey, actedOn, askAtStep, atStep } from '../../shared/steps';
import { lastDropDamage } from '../../shared/survivedDamage';
import { SHA_MOVED_STEP } from '../sha';
import { makeEquipmentCard } from './index';

const ID = 'dragon-phoenix';
type Dying = Extract<Effect, { kind: 'DyingEffect' }>;

// Whether `owner`'s Sha brought `seatId` to dying: its own damage, to the seat it was aimed at, not one passed along a chain.
function felledBySha(state: GameState, seatId: string, owner: AbilityOwner): boolean {
  const damage = lastDropDamage(state, seatId);
  return !!damage && isShaDamage(damage) && damage.source?.kind === 'seat' && damage.source.seatId === owner.seatId && damage.cause?.aimedAt === seatId;
}

// Dragon Phoenix (Formation):
// - When its wearer's Sha targets a seat that has a hand or worn card, the wearer may make that seat discard one of its choice.
//   Asked for each target on its own, and for the new target of a moved Sha.
// - Compulsory: When its wearer's Sha brings its target to dying, the wearer takes one of the target's hand cards, picked
//   unseen, before the target's own skills and before anyone is asked for a Peach.
export const dragonPhoenixCard = makeEquipmentCard(ID, 'Dragon Phoenix', 'weapon', packCardData(ID)?.range ?? 2, {
  abilities: {
    triggers: [
      atStep(['sha-targeted', SHA_MOVED_STEP], {
        condition: (state, step, owner) => step.userSeatId === owner.seatId && ownCards(state, step.target.seatId, true).length > 0,
        effect: (state, step, owner) => [
          askAtStep(owner, ID, step, [
            {
              kind: 'OpenSelectionEffect',
              selection: {
                id: `${ID}-${step.target.seatId}-${state.log.length}`,
                seatId: step.target.seatId,
                reason: { kind: 'ability', owner, abilityId: ID },
                of: 'cards',
                eligibleIds: ownCards(state, step.target.seatId, true).map((c) => c.instanceId),
                min: 1,
                max: 1,
                then: { kind: 'discard' },
              },
            },
            actedOn(step, owner),
          ]),
        ],
      }),
      {
        point: 'before:DyingEffect',
        beforeSkills: true,
        condition: (state, subject, owner) => {
          const dying = subject as Dying;
          return !!owner && dying.entering === true && !(dying.acted ?? []).includes(abilityKey(owner)) && handOf(state, dying.seatId).length > 0 && felledBySha(state, dying.seatId, owner);
        },
        effect: (state, subject, owner) => {
          const dying = subject as Dying;
          return [
            { kind: 'AbilityUsedEffect', owner: owner!, abilityId: ID, outcome: 'took-hand-card', targetSeatId: dying.seatId },
            { kind: 'MoveRandomCardEffect', fromZoneId: handZoneId(state, dying.seatId), toZoneId: handZoneId(state, owner!.seatId) },
            { ...dying, acted: [...(dying.acted ?? []), abilityKey(owner!)] },
          ];
        },
      },
    ],
  },
});
