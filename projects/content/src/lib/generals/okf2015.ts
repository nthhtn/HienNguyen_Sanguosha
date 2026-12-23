import type { ContentRegistry, Effect, GameState, SkillDefinition } from 'engine';
import type { GeneralSkillSet } from './types';
import { choiceOf, draw, equipZoneId, handZoneId, isLiving, otherLivingSeatIds, selectionOf, skillStep, used } from '../shared/skills';
import { attackRange, seatDistance } from '../shared/queries';

// The OKF 2015 Generals' skills (OKF 2015 rules specs in docs/superpowers/specs/). Every skill acts for the `owner`
// the engine passes in, as the earlier OKF ones do.

const wornBy = (state: GameState, seatId: string) => state.zones.find((z) => z.id === equipZoneId(state, seatId))?.cards ?? [];
const inRangeCount = (state: GameState, seatId: string, registry: ContentRegistry) =>
  otherLivingSeatIds(state, seatId).filter((id) => seatDistance(state, seatId, id, registry) <= attackRange(state, seatId, registry)).length;

// Stabilize the Nation (Zhu Zhi, active, once per Play Phase): another seat takes 1 of the cards it wears back into its hand.
// If that leaves fewer players in that seat's attack range, he draws 1.
export const stabilizeTheNation: SkillDefinition = {
  id: 'stabilize-the-nation',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => isLiving(state, seatId) && otherLivingSeatIds(state, seatId).some((id) => wornBy(state, id).length > 0),
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, { of: 'seats', eligibleIds: otherLivingSeatIds(state, seatId).filter((id) => wornBy(state, id).length > 0), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'pick') }, onCancel: [] }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (step.step === 'pick') {
      const target = (step.data?.['picked'] as string[] | undefined)?.[0];
      if (!target) return [];
      const before = inRangeCount(state, target, registry!);
      const hand = handZoneId(state, target);
      return [
        choiceOf(state, owner, {
          verb: 'pick',
          targetSeatId: target,
          options: wornBy(state, target).map((card) => ({
            id: card.instanceId,
            shows: { kind: 'card' as const, card },
            effects: [used(owner, 'returned', target, card.instanceId), { kind: 'MoveCardEffect', cardInstanceId: card.instanceId, toZoneId: hand } as Effect, skillStep(owner, 'check', { target, before })],
          })),
        }),
      ];
    }
    // 'check': the card is back in its owner's hand.
    const target = step.data?.['target'] as string;
    const before = step.data?.['before'] as number;
    return isLiving(state, target) && inRangeCount(state, target, registry!) < before ? [draw(owner.seatId, 1)] : [];
  },
};

export const OKF_2015_GENERALS: GeneralSkillSet[] = [{ id: 'zhu-zhi', skills: [stabilizeTheNation] }];
