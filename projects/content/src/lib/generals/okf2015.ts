import { cardBarredAsSelf, type ContentRegistry, type Effect, type GameState, type SkillDefinition } from 'engine';
import { seatCardOptions } from '../shared/choices';
import type { GeneralSkillSet } from './types';
import { choiceOf, discardMoves, draw, skillDamage, equipZoneId, handZoneId, isLiving, otherLivingSeatIds, selectionOf, skillStep, used } from '../shared/skills';
import { attackRange, handOf, isShaCard, seatDistance } from '../shared/queries';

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

// Determination (Zhang Yi, compulsory): while he has exactly 1 HP, each Shan in his hand is only a Sha.
const determined = (state: GameState, seatId: string) => state.seats.find((s) => s.id === seatId)?.combinedHp === 1;
export const determination: SkillDefinition = {
  id: 'determination',
  compulsory: true,
  modifiers: { cardOnlyAs: (state, seatId, card) => (card.definitionId === 'shan' && determined(state, seatId) ? 'sha' : undefined) },
  conversions: [{ id: 'shan-as-sha', as: 'sha', cards: 1, accepts: (card, state, seatId) => card.definitionId === 'shan' && determined(state, seatId), when: 'both' }],
};

// Warrior's Regret (Zhang Yi, active, once per Play Phase): he and another seat each pick a hand card unseen, then both are
// shown. His Sha against anything but a Shan: the Sha is discarded and he deals 1 damage. Anything but a Sha against a Shan:
// his card is discarded and he takes 1 of that seat's cards (hand or equipment).
const findCard = (state: GameState, id: unknown) => state.zones.flatMap((z) => z.cards).find((c) => c.instanceId === id);
export const warriorsRegret: SkillDefinition = {
  id: 'warriors-regret',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => isLiving(state, seatId) && handOf(state, seatId).length > 0 && otherLivingSeatIds(state, seatId).some((id) => handOf(state, id).length > 0),
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, { of: 'seats', eligibleIds: otherLivingSeatIds(state, seatId).filter((id) => handOf(state, id).length > 0), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'mine') }, onCancel: [] }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    const picked = (step.data?.['picked'] as string[] | undefined) ?? [];
    const hand = (seatId: string) => handOf(state, seatId).map((c) => c.instanceId);
    if (step.step === 'mine') {
      const target = picked[0];
      if (!target || hand(owner.seatId).length === 0) return [];
      return [selectionOf(state, owner, { of: 'cards', eligibleIds: hand(owner.seatId), min: 1, max: 1, targetSeatId: target, then: { kind: 'skill-step', step: skillStep(owner, 'theirs', { target }) }, onCancel: [] })];
    }
    const target = step.data?.['target'] as string;
    if (step.step === 'theirs') {
      const mine = picked[0];
      if (!mine || !isLiving(state, target) || hand(target).length === 0) return [];
      return [selectionOf(state, owner, { seatId: target, targetSeatId: target, of: 'cards', eligibleIds: hand(target), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'show', { target, mine }) } })];
    }
    if (step.step === 'show') {
      const mine = findCard(state, step.data?.['mine']);
      const theirs = findCard(state, picked[0]);
      if (!mine || !theirs || !isLiving(state, owner.seatId) || !isLiving(state, target)) return [];
      const shown: Effect[] = [
        used(owner, 'showed', target),
        { kind: 'ShowCardEffect', seatId: owner.seatId, cardInstanceId: mine.instanceId, abilityId: owner.skillId },
        { kind: 'ShowCardEffect', seatId: target, cardInstanceId: theirs.instanceId, abilityId: owner.skillId },
      ];
      const isSha = (mine.definitionId === 'shan' && determined(state, owner.seatId)) || (isShaCard(registry!, mine.definitionId) && !cardBarredAsSelf(state, owner.seatId, mine, registry!));
      const isShan = theirs.definitionId === 'shan' && !cardBarredAsSelf(state, target, theirs, registry!);
      if (isSha === isShan) return shown;
      const discard = discardMoves(state, [mine.instanceId]);
      return isSha ? [...shown, ...discard, skillDamage(owner, target)] : [...shown, ...discard, skillStep(owner, 'take', { target })];
    }
    // 'take': his card is in the discard pile.
    if (!isLiving(state, owner.seatId) || !isLiving(state, target)) return [];
    const options = seatCardOptions(state, target, handZoneId(state, owner.seatId), { judgment: false });
    return options.length === 0 ? [] : [choiceOf(state, owner, { verb: 'take', targetSeatId: target, options })];
  },
};

export const OKF_2015_GENERALS: GeneralSkillSet[] = [{ id: 'zhu-zhi', skills: [stabilizeTheNation] }, { id: 'zhang-yi', skills: [warriorsRegret, determination] }];
