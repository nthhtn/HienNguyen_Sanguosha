import type { AbilityOwner, ContentRegistry, Effect, GameState, PhaseChangedEvent } from 'engine';
import { anyRevealed, isInPlay, usedCardOf } from 'engine';
import { ascertainCard } from '../ascertain';
import { makeEquipmentCard } from './index';
import { ownerCard } from '../../shared/abilities';
import { abilityKey, cardStep } from '../../shared/steps';

type DrawPhase = Extract<Effect, { kind: 'DrawPhaseEffect' }>;
type EquipmentOwner = Extract<AbilityOwner, { kind: 'equipment' }>;

// Whether the Seal works for its wearer: living, still wearing it, with a face-up General.
function works(state: GameState, { seatId, cardInstanceId }: EquipmentOwner): boolean {
  const wearer = state.seats.find((s) => s.id === seatId);
  const worn = !!wearer && !!state.zones.find((z) => z.id === wearer.equipped.zoneId)?.cards.some((c) => c.instanceId === cardInstanceId);
  return worn && isInPlay(wearer) && !!wearer.generals && anyRevealed(wearer.generals);
}

const used = (owner: EquipmentOwner): Effect => ({ kind: 'AbilityUsedEffect', owner, abilityId: 'jade-seal', outcome: 'used' });

// An Ascertain with no physical card, used by `userSeatId` at `seatId`.
const ascertainAt = (userSeatId: string, seatId: string): Effect => ({
  kind: 'UseCardEffect', seatId: userSeatId, card: { as: 'ascertain', colour: 'none', physical: [] }, targets: [{ kind: 'seat', seatId }],
});

// The seats its Ascertain may target: that card's own rule, asked as a conversion of no cards, which leaves Recast out.
function ascertainSeats(state: GameState, seatId: string, registry: ContentRegistry): string[] {
  const plays = ascertainCard.legalPlayTargets!(state, { seatId, cardInstanceId: '', via: { cards: 0, fromHandOnly: false } }, registry);
  return plays.flatMap(([target]) => (target?.kind === 'seat' ? [target.seatId] : []));
}

// Jade Seal (compulsory). While its wearer has a face-up General:
// - its Kingdom is the only big one (`onlyBigKingdom`, read by bigKingdoms);
// - its Draw Phase draws 1 more;
// - at the start of its Play Phase it counts as using Ascertain, skipped when no one can be targeted.
// Skills at the start of the same Play Phase act first, so the Ascertain is worked out when its step comes.
export const jadeSealCard = makeEquipmentCard('jade-seal', 'Jade Seal', 'treasure', undefined, {
  abilities: {
    modifiers: { onlyBigKingdom: true },
    triggers: [
      {
        point: 'before:DrawPhaseEffect',
        condition: (state, subject, owner) => {
          const draw = subject as DrawPhase;
          return owner?.kind === 'equipment' && draw.seatId === owner.seatId && !(draw.acted ?? []).includes(abilityKey(owner)) && works(state, owner);
        },
        effect: (_state, subject, owner) => {
          const draw = subject as DrawPhase;
          return [used(owner as EquipmentOwner), { ...draw, count: draw.count + 1, acted: [...(draw.acted ?? []), abilityKey(owner!)] }];
        },
      },
      {
        point: 'after:PhaseChangedEvent',
        condition: (state, subject, owner) => {
          const event = subject as PhaseChangedEvent;
          return owner?.kind === 'equipment' && event.phase === 'Play' && event.seatId === owner.seatId && works(state, owner);
        },
        effect: (state, _subject, owner) => [cardStep('jade-seal-ascertain', usedCardOf(ownerCard(state, owner!)!), owner!.seatId, { kind: 'seat', seatId: owner!.seatId })],
      },
    ],
  },
  onStep: (state, step, registry) => {
    const owner: EquipmentOwner = { kind: 'equipment', seatId: step.userSeatId, cardInstanceId: step.card.physical[0].instanceId };
    if (step.step === 'jade-seal-ascertain') {
      const eligibleIds = works(state, owner) ? ascertainSeats(state, owner.seatId, registry) : [];
      if (eligibleIds.length === 0) return [];
      if (eligibleIds.length === 1) return [used(owner), ascertainAt(owner.seatId, eligibleIds[0])];
      const pick: Effect = {
        kind: 'OpenSelectionEffect',
        selection: {
          id: `jade-seal-${owner.seatId}-${state.log.length}`,
          seatId: owner.seatId,
          reason: { kind: 'ability', owner, abilityId: 'jade-seal' },
          of: 'seats',
          eligibleIds,
          min: 1,
          max: 1,
          then: { kind: 'card-step', step: { ...step, step: 'jade-seal-target' } },
        },
      };
      return [used(owner), pick];
    }
    if (step.step === 'jade-seal-target') {
      const [picked] = step.data?.['picked'] as string[];
      return [ascertainAt(owner.seatId, picked)];
    }
    throw new Error(`Jade Seal has no step ${step.step}`);
  },
});
