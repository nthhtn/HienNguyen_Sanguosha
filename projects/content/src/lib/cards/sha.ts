import type { CardDefinition, ContentRegistry, Effect, GameState, Target, TargetPick, UsedCard } from 'engine';
import { livingSeatOrderFrom, usedCardKey, isInPlay } from 'engine';
import { inAttackRange, AMBUSH_PLAYS, ambushTarget, handOf, isPhysicallyNear, SHA_FLAGS, shaFlag, shaLimit, shaPlayRevealOwner, shaPlaysCounted } from '../shared/queries';
import { shaTargetIds } from '../shared/shaRules';
import { activeAbilities } from '../shared/abilities';
import { exposedGroup } from '../shared/kingdom';
import { CardStep, cardStep } from '../shared/steps';
import { SHA_AIMED_STEP } from '../shared/cancel';
import { answersNeededAgainst } from '../shared/abilities';
import { WINE_FLAG } from './wine';

// What a Sha's steps carry. `extra`: damage added to a hit (Wine, Ancient
// Scimitar). `picked`: the other targets chosen with the first. `needed`/`provided`:
// Shan asked for and given so far. `unblockable`: no Shan is asked for (Iron
// Cavalry). `acted`: abilities that had their say.
export interface ShaStepData {
  extra?: number;
  picked?: string[];
  needed?: number;
  provided?: number;
  unblockable?: boolean;
  acted?: string[];
  logFrom?: number; // `sha-damage` time: where in the log this Sha's damage would start
  then?: string; // `sha-aimed`: the step it goes on to (default 'sha-targeted'). A moved Sha has 'sha-armor', and passes SHA_MOVED_STEP on the way
  stopFlag?: string; // the turn flag a dodge sets, to end the Sha for the targets after it (Sky Scorcher)
  left?: string[]; // `sha-next`: the seats the Sha has yet to reach, in order
  blockKey?: string; // the reveal block this Sha put on its targets (Green Dragon Blade)
}

// Where a moved Sha has its new target, before the armour check: it stands in for `sha-targeted`, whose skills had their say at
// the first target. Only a skill that counts each target anew listens here.
// Never write it into a step's `then`: Displace's pick is stored with 'sha-armor', and running games are checked by the hash of their states.
export const SHA_MOVED_STEP = 'sha-moved';

export const shaData = (step: CardStep) => (step.data ?? {}) as ShaStepData;

// The next step of the same Sha at the same target, keeping its extra damage,
// whether it can be dodged, its reveal block and what a dodge would stop.
export function shaStep(from: CardStep, step: string, more: ShaStepData = {}): CardStep {
  const { extra = 0, unblockable, blockKey, stopFlag } = shaData(from);
  return cardStep(step, from.card, from.userSeatId, from.target, { extra, ...(unblockable ? { unblockable } : {}), ...(blockKey ? { blockKey } : {}), ...(stopFlag ? { stopFlag } : {}), ...more });
}

// The same Sha moved onto another seat (Displace): aimed at it, so a skill there may cancel it, then on to the
// armour check, by way of SHA_MOVED_STEP. Iron Cavalry's red judgment was about the first target, so it doesn't follow the Sha; a reveal block does.
export function movedSha(from: CardStep, seatId: string): Effect[] {
  const { blockKey } = shaData(from);
  const { unblockable: _ironCavalry, ...data } = shaStep(from, SHA_AIMED_STEP, { then: 'sha-armor' }).data ?? {};
  const block: Effect[] = blockKey ? [{ kind: 'BlockRevealsEffect', key: blockKey, seatIds: [seatId] }] : [];
  return [...block, cardStep(SHA_AIMED_STEP, from.card, from.userSeatId, { kind: 'seat', seatId }, data)];
}

// The card `seatId` wears whose modifier `key` is on, if any.
function wornWith(state: GameState, registry: ContentRegistry, seatId: string, key: 'shaBlocksReveals' | 'shaDistinctKingdoms') {
  const zoneId = state.seats.find((s) => s.id === seatId)?.equipped.zoneId;
  return state.zones.find((z) => z.id === zoneId)?.cards.find((c) => registry.cards.get(c.definitionId)?.abilities?.modifiers?.[key]);
}

// Whether `userSeatId`'s Sha bars its targets from revealing a General while it resolves (Green Dragon Blade).
export const shaBarsReveals = (state: GameState, registry: ContentRegistry, userSeatId: string): boolean => !!wornWith(state, registry, userSeatId, 'shaBlocksReveals');

// The Sha's steps at the first of `seatIds`, then `sha-next` for the rest: a dodge on the way sets `stopFlag`, and the rest
// are left alone. The last one has nothing after it to stop.
function shaInTurn(card: UsedCard, userSeatId: string, seatIds: string[], stopFlag: string, data: ShaStepData): Effect[] {
  const [first, ...left] = seatIds;
  const at = (step: string, seatId: string, more: ShaStepData) => cardStep(step, card, userSeatId, { kind: 'seat', seatId }, { ...data, ...more });
  if (left.length === 0) return [at(SHA_AIMED_STEP, first, {})];
  return [at(SHA_AIMED_STEP, first, { stopFlag }), at('sha-next', left[0], { stopFlag, left })];
}

// A Sha's steps from where it is aimed at each target, in seat order from its user. With a weapon that blocks reveals
// (Green Dragon Blade) every target is blocked first and let go once the last one's steps are done.
export function shaAt(state: GameState, registry: ContentRegistry, card: UsedCard, userSeatId: string, targets: Target[], extra = 0): Effect[] {
  const order = livingSeatOrderFrom(state, userSeatId);
  const sorted = [...targets].sort((a, b) => order.indexOf(a.seatId) - order.indexOf(b.seatId));
  const inTurn = targets.length > 1 && !!wornWith(state, registry, userSeatId, 'shaDistinctKingdoms');
  const steps = (more: ShaStepData = {}): Effect[] =>
    inTurn
      ? shaInTurn(card, userSeatId, sorted.map((t) => t.seatId), `sha-dodged:${state.log.length}`, { extra, ...more })
      : sorted.map((target) => cardStep(SHA_AIMED_STEP, card, userSeatId, target, { extra, ...more }));
  const blocker = wornWith(state, registry, userSeatId, 'shaBlocksReveals');
  if (!blocker) return steps();
  const key = `sha:${state.log.length}`;
  return [
    { kind: 'AbilityUsedEffect', owner: { kind: 'equipment', seatId: userSeatId, cardInstanceId: blocker.instanceId }, abilityId: blocker.definitionId, outcome: 'used' },
    { kind: 'BlockRevealsEffect', key, seatIds: targets.map((t) => t.seatId) },
    ...steps({ blockKey: key }),
    { kind: 'UnblockRevealsEffect', key },
  ];
}

// The nature of the elemental Sha cards by id: a card converted into one (Fierce Fire) carries no `nature` of its own.
const ELEMENTAL_NATURE: Record<string, 'fire' | 'thunder'> = { 'fire-attack': 'fire', 'lightning-attack': 'thunder' };

function damageOf(step: CardStep): Effect {
  const first = step.card.physical[0]?.instanceId;
  return {
    kind: 'DamageEffect',
    damage: {
      source: { kind: 'seat', seatId: step.userSeatId },
      target: step.target,
      amount: 1 + (shaData(step).extra ?? 0),
      nature: step.card.nature ?? ELEMENTAL_NATURE[step.card.as] ?? 'normal',
      cause: { ...(first ? { cardInstanceId: first } : {}), card: step.card, aimedAt: step.target.seatId, ...((shaData(step).extra ?? 0) > 0 ? { wine: true as const } : {}) },
    },
  };
}

// Step 3: the target plays a Shan (one more provided), or the Sha hits.
function shanWindow(step: CardStep): Effect {
  const { needed = 1, provided = 0 } = shaData(step);
  return {
    kind: 'OpenResponseEffect',
    pendingResponse: {
      id: `sha-response-${usedCardKey(step.card)}-${step.target.seatId}-${provided}`,
      respondingSeatId: step.target.seatId,
      allowedActionKinds: ['RespondAction', 'PassAction'],
      announcePass: true,
      allowedCardIds: ['shan'],
      reason: { kind: 'card-effect', card: step.card, userSeatId: step.userSeatId },
      context: { effect: shaStep(step, 'sha-hit') },
      onAnswer: [shaStep(step, 'sha-shan', { needed, provided: provided + 1 })],
      outcome: damageOf(step),
    },
  };
}

// Any number of targets whose Kingdoms all differ, a player with none shown always differing. `bonus`: how many may repeat a
// Kingdom by other rules' extra targets; `near`: how many more may, if not among the `far` seats (Close Combat).
function distinctKingdoms(state: GameState, eligibleIds: string[], bonus: number, near: number, far: string[]): TargetPick | null {
  const of = Object.fromEntries(eligibleIds.map((id) => [id, exposedGroup(state, id) ?? `none:${id}`]));
  const kingdoms = [...new Set(Object.values(of))];
  const farRepeats = kingdoms.reduce((n, k) => n + Math.max(0, far.filter((id) => of[id] === k).length - 1), 0);
  const nearRepeats = eligibleIds.length - kingdoms.length - farRepeats;
  const max = kingdoms.length + Math.min(bonus + near, Math.min(bonus, farRepeats) + nearRepeats);
  return max > 1 ? { eligibleIds, min: 1, max, groups: { of, extra: bonus + near, ...(near > 0 ? { far: { ids: far, extra: bonus } } : {}) } } : null;
}

const isLiving = (state: GameState, seatId: string) => state.seats.some((s) => s.id === seatId && isInPlay(s));

// Whether `seatId` may play a Sha now: under its limit (a hidden General's Roar counts: playing the Sha
// reveals it), and not barred this turn (a lost Heaven's Justice).
const shaPlayable = (state: GameState, seatId: string, registry: Parameters<typeof shaLimit>[2]) =>
  !shaFlag(state, seatId, SHA_FLAGS.none) && shaPlaysCounted(state) < shaLimit(state, seatId, registry, true);
// At `targetId` in particular: a Sha at an Ambush opponent is never held back by the limit.
const shaPlayableAt = (state: GameState, seatId: string, targetId: string, registry: Parameters<typeof shaLimit>[2]) =>
  !shaFlag(state, seatId, SHA_FLAGS.none) && (ambushTarget(state, seatId, targetId) || shaPlaysCounted(state) < shaLimit(state, seatId, registry, true));

// Sha: see the Sha-Equipment spec's steps. Played in the Play Phase it counts
// toward the limit and spends Wine at once, whatever its steps bring.
// `nature`: an elemental Sha (Fire Attack, Lightning Attack). It plays as a Sha
// (UsedCard.as 'sha', so Sha's play and steps below run for it), carrying its
// nature, which its damage takes (damageOf). Converted to Sha, it is plain.
function shaDefinition(id: string, name: string, nature?: 'fire' | 'thunder'): CardDefinition {
  return {
    id,
    name,
    category: 'basic',
    ...(nature ? { playsAs: 'sha', nature } : {}),
    // A seat that may not answer with a Sha this turn (Galloping General, option 1) cannot, however the Sha is made.
    answerCondition: (state, _pending, seatId) => !shaFlag(state, seatId, SHA_FLAGS.noAnswer),
    legalPlayTargets: (state, ctx, registry) => {
      return shaTargetIds(state, ctx.seatId, registry, !!ctx.via?.ignoresRange).filter((id) => shaPlayableAt(state, ctx.seatId, id, registry)).map((seatId) => [{ kind: 'seat' as const, seatId }]);
    },
    // Several targets at once (stage 9 spec, "Several equal targets"): Sky
    // Scorcher's +2 when it is the user's last hand card (for a conversion: hand
    // cards alone, and all of them), +1 after a won Heaven's Justice. Null when
    // only one target is allowed.
    targetPick: (state, ctx, registry) => {
      const reachable = shaTargetIds(state, ctx.seatId, registry, !!ctx.via?.ignoresRange).filter((id) => shaPlayableAt(state, ctx.seatId, id, registry));
      if (reachable.length === 0 || (!shaPlayable(state, ctx.seatId, registry) && reachable.length <= 1)) return null;
      const hand = handOf(state, ctx.seatId);
      const lastCard = ctx.via ? ctx.via.fromHandOnly && hand.length === ctx.via.cards : hand.length === 1 && hand[0].instanceId === ctx.cardInstanceId;
      const scorcher = lastCard ? Math.max(0, ...activeAbilities(state, ctx.seatId, registry).map((a) => a.modifiers?.extraTargetsWhenLastCard?.['sha'] ?? 0)) : 0;
      // No weapon in the equipment zone when the Sha is declared: the unarmed bonus applies (targets stay within range below).
      const armed = (state.zones.find((z) => z.id === state.seats.find((s) => s.id === ctx.seatId)?.equipped.zoneId)?.cards ?? []).some((c) => registry.cards.get(c.definitionId)?.equipSlot === 'weapon');
      const unarmed = armed ? 0 : Math.max(0, ...activeAbilities(state, ctx.seatId, registry).map((a) => a.modifiers?.extraTargetsWhenUnarmed?.['sha'] ?? 0));
      const extra = (shaFlag(state, ctx.seatId, SHA_FLAGS.extraTarget) ? 1 : 0) + unarmed;
      const eligibleIds = shaPlayable(state, ctx.seatId, registry) ? shaTargetIds(state, ctx.seatId, registry, !!ctx.via?.ignoresRange) : reachable;
      // Extra targets that must be near the user (Close Combat) come on top: the first target, and those the
      // other bonuses add, may be anywhere in range, so at most 1 + those may be far ones.
      const near = Math.max(0, ...activeAbilities(state, ctx.seatId, registry).map((a) => a.modifiers?.extraShaTargets ?? 0));
      // A Fire Attack may take more (Fierce Fire): the first target and these may be anywhere in range.
      const fireExtra = nature === 'fire' ? Math.max(0, ...activeAbilities(state, ctx.seatId, registry).map((a) => a.modifiers?.extraFireShaTargets ?? 0)) : 0;
      const bonus = scorcher + extra + fireExtra;
      const anywhere = 1 + bonus;
      const max = Math.min(anywhere + near, eligibleIds.length);
      // A "near" seat is within physical distance 1 AND within attack range, even when range is lifted for this Sha (Heaven's Justice).
      const far = eligibleIds.filter((id) => !(isPhysicallyNear(state, ctx.seatId, id) && inAttackRange(state, ctx.seatId, id, registry)));
      if (activeAbilities(state, ctx.seatId, registry).some((a) => a.modifiers?.shaDistinctKingdoms)) return distinctKingdoms(state, eligibleIds, bonus, near, far);
      return max > 1 ? { eligibleIds, min: 1, max, ...(near > 0 && far.length > anywhere ? { capped: { ids: far, max: anywhere } } : {}) } : null;
    },
    play: (state, ctx, registry) => {
      if (ctx.respondingTo) return []; // played as an answer (a Duel, Barbarians, Coerce): the window decides what it does
      if (ctx.targets.length === 0) return []; // no target chosen: a no-op rather than a crash
      // A Sha only a hidden General's compulsory skill allows reveals that General first (Roar).
      const owner = ctx.free ? null : shaPlayRevealOwner(state, ctx.seatId, registry);
      const reveal: Effect[] = owner ? [{ kind: 'RevealGeneralEffect', seatId: owner.seatId, slot: owner.slot, forAbilityId: owner.skillId }] : [];
      const boosted = !ctx.free && !!state.turn.flags?.[WINE_FLAG];
      const spend: Effect[] = boosted ? [{ kind: 'SetTurnFlagEffect', flag: WINE_FLAG, value: false }] : [];
      const picked = ctx.targets.slice(1).map((t) => t.seatId);
      // A Sha at an Ambush opponent is tallied apart from the one-a-turn limit.
      const ambush: Effect[] = !ctx.free && ambushTarget(state, ctx.seatId, ctx.targets[0].seatId) ? [{ kind: 'IncrementEffect', scope: 'turn', key: AMBUSH_PLAYS, by: 1 }] : [];
      return [...reveal, ...spend, ...ambush, cardStep('sha-use', ctx.card, ctx.seatId, ctx.targets[0], { extra: boosted ? 1 : 0, ...(picked.length > 0 ? { picked } : {}) })];
    },
    onStep: (state, step, registry) => {
      const data = shaData(step);
      if (step.step === 'sha-use') {
        const extraTargets: Target[] = (data.picked ?? []).map((seatId) => ({ kind: 'seat', seatId }));
        return shaAt(state, registry, step.card, step.userSeatId, [step.target, ...extraTargets], data.extra ?? 0);
      }
      if (step.step === 'sha-next') {
        const { left = [], stopFlag = '', ...rest } = data;
        if (!state.turn.flags?.[stopFlag]) return shaInTurn(step.card, step.userSeatId, left, stopFlag, rest);
        const weapon = wornWith(state, registry, step.userSeatId, 'shaDistinctKingdoms');
        return [
          { kind: 'SetTurnFlagEffect', flag: stopFlag, value: false },
          ...(weapon ? [{ kind: 'AbilityUsedEffect' as const, owner: { kind: 'equipment' as const, seatId: step.userSeatId, cardInstanceId: weapon.instanceId }, abilityId: weapon.definitionId, outcome: 'sha-stopped' }] : []),
        ];
      }
      // A target gone before its turn comes is simply skipped.
      if (!isLiving(state, step.target.seatId)) return [];
      switch (step.step) {
        case SHA_AIMED_STEP:
          // Aimed at the target: a skill that cancels the Sha for its seat stops it here (shared/cancel.ts).
          return [shaStep(step, data.then === 'sha-armor' ? SHA_MOVED_STEP : (data.then ?? 'sha-targeted'))];
        case 'sha-targeted':
        case SHA_MOVED_STEP:
          return [shaStep(step, 'sha-armor')];
        case 'sha-armor':
          // An unblockable Sha hits; otherwise the target owes 1 Shan (2 against Matchless, Garden of Lust or a siege).
          return shaData(step).unblockable
            ? [shaStep(step, 'sha-hit')]
            : [shaStep(step, 'sha-shan', { needed: answersNeededAgainst(state, step.userSeatId, registry, step.target.seatId), provided: 0 })];
        case 'sha-shan':
          return (data.provided ?? 0) >= (data.needed ?? 1) ? [shaStep(step, 'sha-dodged')] : [shanWindow(step)];
        case 'sha-dodged':
          return data.stopFlag ? [{ kind: 'SetTurnFlagEffect', flag: data.stopFlag }] : [];
        case 'sha-hit':
          return [shaStep(step, 'sha-damage')];
        case 'sha-damage':
          return [damageOf(step), shaStep(step, 'sha-damaged', { logFrom: state.log.length })];
        case 'sha-damaged':
          // Triggers fire on a step before it runs, so the gate is its own step:
          // 'sha-after-damage' is only queued (and only seen by triggers) when the
          // target took damage (not cancelled, not redirected to another seat).
          return state.log.slice(data.logFrom ?? 0).some((e) => e.kind === 'DamageDealtEvent' && e.damage.target.kind === 'seat' && e.damage.target.seatId === step.target.seatId)
            ? [shaStep(step, 'sha-after-damage')]
            : [];
        case 'sha-after-damage':
          return [];
        default:
          throw new Error(`Slash has no step ${step.step}`);
      }
    },
  };
}

export const shaCard = shaDefinition('sha', 'Slash');
export const fireAttackCard = shaDefinition('fire-attack', 'Fire Attack', 'fire');
export const lightningAttackCard = shaDefinition('lightning-attack', 'Lightning Attack', 'thunder');
