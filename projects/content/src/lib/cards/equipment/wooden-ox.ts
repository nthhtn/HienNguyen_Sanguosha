import type { AbilityOwner, CardInstance, Effect, GameState, PendingSelection } from 'engine';
import { requireZoneOfKind, usedCardOf } from 'engine';
import { equipSlotOf, makeEquipmentCard } from './index';
import { isWornBy, ownerCard } from '../../shared/abilities';
import { handOf, otherLivingSeatTargets } from '../../shared/queries';
import { cardStep } from '../../shared/steps';
import type { CardStep } from '../../shared/steps';

type EquipmentOwner = Extract<AbilityOwner, { kind: 'equipment' }>;

// How many cards may lie under it.
export const OX_CAPACITY = 5;

const seatOf = (state: GameState, seatId: string) => state.seats.find((s) => s.id === seatId);
const cardsIn = (state: GameState, zoneId: string | undefined): CardInstance[] => state.zones.find((z) => z.id === zoneId)?.cards ?? [];
// The cards under `seatId`'s Treasure.
const underOf = (state: GameState, seatId: string) => cardsIn(state, seatOf(state, seatId)?.underTreasure?.zoneId);

// Whether `owner` may put a card under it now: a seat that has the pile, with room in it.
const hasRoom = (state: GameState, { seatId }: EquipmentOwner) => !!seatOf(state, seatId)?.underTreasure && underOf(state, seatId).length < OX_CAPACITY;

// The seats it may move to: the other living seats that wear no Treasure.
const receivers = (state: GameState, seatId: string): string[] =>
  otherLivingSeatTargets(state, seatId)
    .flatMap(([target]) => (target.kind === 'seat' ? [target.seatId] : []))
    .filter((id) => !cardsIn(state, seatOf(state, id)?.equipped.zoneId).some((c) => equipSlotOf(c.definitionId) === 'treasure'));

const move = (cardInstanceId: string, toZoneId: string): Effect => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId });

// One pick for its wearer, which may be cancelled; the picked id goes on to `step`.
const pickOne = (state: GameState, owner: EquipmentOwner, of: PendingSelection['of'], eligibleIds: string[], step: CardStep): Effect => ({
  kind: 'OpenSelectionEffect',
  selection: {
    id: `${step.step}-${owner.seatId}-${state.log.length}`,
    seatId: owner.seatId,
    reason: { kind: 'ability', owner, abilityId: 'wooden-ox' },
    of,
    eligibleIds,
    min: 1,
    max: 1,
    then: { kind: 'card-step', step },
    onCancel: [],
  },
});

// Wooden Ox: once per Play Phase its wearer may put a hand card under it (five at most), then may move it to another
// seat's equipment. The cards under it lie in the wearer's `underTreasure` pile: used as if in hand, but no hand cards.
// - Moved by its own ability, its cards go along: they move before it does.
// - Lost in any other way, whatever still lies in the former wearer's pile is discarded (onUnequip, the only place).
export const woodenOxCard = makeEquipmentCard('wooden-ox', 'Wooden Ox', 'treasure', undefined, {
  wornActive: {
    usesPerPlayPhase: 1,
    canUse: (state, { seatId, owner }) => hasRoom(state, owner) && handOf(state, seatId).length > 0,
    start: (state, { seatId, owner }) => [
      pickOne(state, owner, 'cards', handOf(state, seatId).map((c) => c.instanceId), cardStep('wooden-ox-store', usedCardOf(ownerCard(state, owner)!), seatId, { kind: 'seat', seatId })),
    ],
  },
  onStep: (state, step) => {
    const seatId = step.userSeatId;
    const ox = step.card.physical[0].instanceId;
    const owner: EquipmentOwner = { kind: 'equipment', seatId, cardInstanceId: ox };
    // A skill may have acted since the question opened: without the Ox there is nothing to do.
    if (!isWornBy(state, owner)) return [];
    const [picked] = (step.data?.['picked'] as string[] | undefined) ?? [];
    switch (step.step) {
      case 'wooden-ox-store':
        if (!hasRoom(state, owner) || !handOf(state, seatId).some((c) => c.instanceId === picked)) return [];
        // The offer to move it is its own step: skills that act on the card leaving the hand come first.
        return [move(picked, seatOf(state, seatId)!.underTreasure!.zoneId), { ...step, step: 'wooden-ox-offer' }];
      case 'wooden-ox-offer': {
        const eligibleIds = receivers(state, seatId);
        return eligibleIds.length > 0 ? [pickOne(state, owner, 'seats', eligibleIds, { ...step, step: 'wooden-ox-pass' })] : [];
      }
      case 'wooden-ox-pass': {
        const to = receivers(state, seatId).includes(picked) ? seatOf(state, picked) : undefined;
        if (!to?.underTreasure) return [];
        const pileId = to.underTreasure.zoneId;
        return [
          ...underOf(state, seatId).map((c) => move(c.instanceId, pileId)),
          { kind: 'AbilityUsedEffect', owner, abilityId: 'wooden-ox', outcome: 'passed', targetSeatId: to.id },
          move(ox, to.equipped.zoneId),
        ];
      }
      default:
        throw new Error(`Wooden Ox has no step ${step.step}`);
    }
  },
  onUnequip: (state, { seatId }) => {
    const discardPileId = requireZoneOfKind(state.zones, 'discardPile').id;
    return underOf(state, seatId).map((c) => move(c.instanceId, discardPileId));
  },
});
