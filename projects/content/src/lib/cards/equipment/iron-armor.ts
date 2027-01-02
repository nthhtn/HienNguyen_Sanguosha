import type { AbilityModifiers, Effect, SkillTrigger } from 'engine';
import { makeEquipmentCard } from './index';
import { stopsSha } from '../../shared/armor';
import { kingdomSize } from '../../shared/kingdom';

type ToolOnTarget = Extract<Effect, { kind: 'ToolOnTargetEffect' }>;
type SetChained = Extract<Effect, { kind: 'SetChainedEffect' }>;

// The Tools that have no effect on the wearer.
const isFireTool = (as: string) => as === 'blaze' || as === 'burning-camps';

// Blaze and Burning Camps are cancelled at the wearer before the Wuxie check, the wearer's own included.
const stopsFireTools: SkillTrigger = {
  point: 'before:ToolOnTargetEffect',
  condition: (_state, subject, owner) => {
    const { tool, target } = subject as ToolOnTarget;
    return owner?.kind === 'equipment' && target.kind === 'seat' && target.seatId === owner.seatId && isFireTool(tool.as);
  },
  effect: (_state, subject, owner) => {
    const { tool, userSeatId } = subject as ToolOnTarget;
    return [{ kind: 'AbilityUsedEffect', owner: owner!, abilityId: 'iron-armor', outcome: 'no-effect', targetSeatId: userSeatId, cardId: tool.as }];
  },
  // Declared for bots (rule A2): the same test as the condition above.
  stops: (_state, use, ownerSeatId) => use.targetSeatId === ownerSeatId && isFireTool(use.card.as),
};

// A wearer of a small Kingdom can't be chained. One chained already stays so until something unchains it.
const refusesChain: NonNullable<AbilityModifiers['refusesChain']> = (state, seatId, registry) => kingdomSize(state, seatId, registry) === 'small';
const stopsChain: SkillTrigger = {
  point: 'before:SetChainedEffect',
  condition: (state, subject, owner, registry) => {
    const { seatId, chained } = subject as SetChained;
    return (
      owner?.kind === 'equipment' &&
      !!registry &&
      chained &&
      seatId === owner.seatId &&
      !state.seats.find((s) => s.id === seatId)?.chained &&
      refusesChain(state, seatId, registry)
    );
  },
  effect: (_state, _subject, owner) => [{ kind: 'AbilityUsedEffect', owner: owner!, abilityId: 'iron-armor', outcome: 'not-chained' }],
};

// Iron Armor: a fire Sha, a Blaze and Burning Camps have no effect on its wearer, who can't be chained
// while of a small Kingdom. A Sha whose user ignores armour is not stopped.
export const ironArmorCard = makeEquipmentCard('iron-armor', 'Iron Armor', 'armor', undefined, {
  abilities: {
    triggers: [stopsSha('iron-armor', (card) => card.nature === 'fire' || card.as === 'fire-attack'), stopsFireTools, stopsChain],
    modifiers: { refusesChain },
  },
});
