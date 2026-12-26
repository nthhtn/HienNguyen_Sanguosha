import type { CardMovedEvent, GeneralOwner, Target, UsedCard, SeatEliminatedEvent, ContentRegistry, GameState, CardInstance, CardPlayedEvent, CardsTurnedUpEvent, DamageDealtEvent, Effect, PhaseChangedEvent, SkillDefinition } from 'engine';
import { NO_TOOLS_FLAG, REWRITE_TARGETS_FLAG, requireZoneOfKind, skipFlagOf, isInPlay } from 'engine';
import { competeStart, competeStep } from '../shared/compete';
import type { GeneralSkillSet } from './types';
import { ask, choiceOf, discardMoves, draw, skillDamage, equipZoneId, handZoneId, heal, isHurt, isLiving, on, otherLivingSeatIds, ownCards, selectionOf, skillStep, used } from '../shared/skills';
import { abilityKey } from '../shared/steps';
import { AMBUSH_PLAYS, attackRange, distanceOneFlag, handOf, isShaCard, seatDistance, shaLimit, shaPlaysCounted } from '../shared/queries';
import { CardStep, actedOn, askAtStep, atStep } from '../shared/steps';
import { shaAt, shaData } from '../cards/sha';
import { stashZoneOf } from '../shared/farm';
import { equipSlotOf } from '../cards/equipment';
import { seatCardOptions } from '../shared/choices';
import { untargetableBy } from '../shared/abilities';

// The OKF 2013 Generals' skills (OKF 2013 rules specs in docs/superpowers/specs/). Every skill acts for the `owner`
// the engine passes in, as the OKF 2011 and 2012 ones do.

type Dying = Extract<Effect, { kind: 'DyingEffect' }>;

// Weigh the Elephant (Cao Chong, may, once per damage event): after he is damaged he turns up the top 4 cards for everyone and
// picks cards one at a time whose ranks (A is 1 up to K is 13) sum to less than 13; a card that would bring the sum to 13 or
// more is greyed, and Done ends the picks. The picked cards go to his hand and the rest are discarded.
const WEIGH_LIMIT = 13;
export const weighTheElephant: SkillDefinition = {
  id: 'weigh-the-elephant',
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => event.damage.target.kind === 'seat' && event.damage.target.seatId === owner.seatId && isLiving(state, owner.seatId),
      effect: (_state, _event, owner) => [ask(owner, [{ kind: 'RevealToProcessingEffect', count: 4 }, skillStep(owner, 'pick', { sum: 0 })])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const processing = requireZoneOfKind(state.zones, 'processing');
    const turnedUp = [...state.log].reverse().find((e): e is CardsTurnedUpEvent => e.kind === 'CardsTurnedUpEvent');
    const here = new Set(processing.cards.map((c) => c.instanceId));
    const left = (turnedUp?.cards ?? []).filter((c) => here.has(c.instanceId));
    if (left.length === 0) return [];
    const sum = (step.data?.['sum'] as number | undefined) ?? 0;
    const toHand = (c: CardInstance): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId: handZoneId(state, owner.seatId), onlyFrom: processing.id });
    const fits = (c: CardInstance) => sum + c.rank < WEIGH_LIMIT;
    if (!isLiving(state, owner.seatId) || !left.some(fits)) return [used(owner, sum > 0 ? 'weighed' : 'none'), ...discardMoves(state, left.map((c) => c.instanceId))];
    const cards = left.map((c) => ({
      id: c.instanceId,
      shows: { kind: 'card' as const, card: c },
      ...(fits(c) ? {} : { disabled: true as const }),
      effects: fits(c) ? [toHand(c), skillStep(owner, 'pick', { sum: sum + c.rank })] : [],
    }));
    const done = { id: 'done', shows: { kind: 'label' as const, text: 'Done' }, effects: [used(owner, sum > 0 ? 'weighed' : 'none'), ...discardMoves(state, left.map((c) => c.instanceId))] };
    return [choiceOf(state, owner, { verb: 'pick', options: [...cards, done] })];
  },
};

// Benevolence (Cao Chong, may): as another seat's dying round starts, if he holds at least 1 hand card, he may give that seat his
// entire hand (equipment stays); he then turns over (a face-down Cao Chong turns face up) and the seat recovers 1 HP. The dying
// round goes on if it is still at 0 HP or below.
export const benevolence: SkillDefinition = {
  id: 'benevolence',
  triggers: [
    on<Dying>('before:DyingEffect', {
      condition: (state, dying, owner) =>
        dying.entering === true && dying.seatId !== owner.seatId && isLiving(state, owner.seatId) && isLiving(state, dying.seatId) && !(dying.acted ?? []).includes(abilityKey(owner)) && handOf(state, owner.seatId).length > 0,
      effect: (_state, dying, owner) => {
        const passed: Dying = { ...dying, acted: [...(dying.acted ?? []), abilityKey(owner)] };
        return [ask(owner, [skillStep(owner, 'give', { dying: passed })], [passed], dying.seatId)];
      },
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const dying = step.data?.['dying'] as Dying;
    const hand = handOf(state, owner.seatId);
    if (hand.length === 0 || !isLiving(state, dying.seatId)) return [dying];
    const flip: Effect = state.seats.find((s) => s.id === owner.seatId)?.faceDown ? { kind: 'TurnFaceUpEffect', seatId: owner.seatId } : { kind: 'TurnFaceDownEffect', seatId: owner.seatId };
    return [
      used(owner, 'gave', dying.seatId),
      ...hand.map((c): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId: handZoneId(state, dying.seatId), onlyFrom: handZoneId(state, owner.seatId) })),
      flip,
      heal(dying.seatId, 1, owner.seatId),
      dying,
    ];
  },
};

// Refined Strategy (Guo Huai, may, once per turn): at the start of his Discard Phase, if he has used at least X cards this turn,
// X being his HP now, he may draw 2. Every card he played this turn counts, responses too (a converted card once): his
// `CardPlayedEvent`s in the log since the Start Phase of this turn.
const cardsUsedThisTurn = (state: GameState, seatId: string): number => {
  let count = 0;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i];
    if (e.kind === 'PhaseChangedEvent' && e.phase === 'Start' && e.seatId === seatId) break;
    if (e.kind === 'CardPlayedEvent' && (e as CardPlayedEvent).seatId === seatId) count++;
  }
  return count;
};
export const refinedStrategy: SkillDefinition = {
  id: 'refined-strategy',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => {
        if (event.phase !== 'Discard' || event.seatId !== owner.seatId || !isLiving(state, owner.seatId)) return false;
        const hp = state.seats.find((s) => s.id === owner.seatId)!.combinedHp;
        return cardsUsedThisTurn(state, owner.seatId) >= Math.max(1, hp);
      },
      effect: (_state, _event, owner) => [ask(owner, [used(owner, 'drew'), draw(owner.seatId, 2)])],
    }),
  ],
};

// Corporal Punishment (Man Chong, may, once per turn, Play Phase): he picks another seat, then discards at least 1 hand card
// (X is how many). That seat chooses: discard a hand card whose type (Basic, Tool, Equipment) differs from every type he
// discarded, or turn over and draw X cards. The discard option is offered only when it holds such a card. A turn mark spends
// the use when the discard is confirmed, so Cancel costs nothing.
const corporalKey = (seatId: string) => `${seatId}:corporal-punishment`;
const categoryOf = (card: CardInstance, registry: ContentRegistry) => registry.cards.get(card.definitionId)?.category;
const turnOver = (state: GameState, seatId: string): Effect => (state.seats.find((s) => s.id === seatId)?.faceDown ? { kind: 'TurnFaceUpEffect', seatId } : { kind: 'TurnFaceDownEffect', seatId });
export const corporalPunishment: SkillDefinition = {
  id: 'corporal-punishment',
  active: {
    canUse: (state, { seatId }) => !state.turn.abilityUses?.[corporalKey(seatId)] && handOf(state, seatId).length > 0 && otherLivingSeatIds(state, seatId).length > 0,
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, { of: 'seats', eligibleIds: otherLivingSeatIds(state, seatId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'cards') }, onCancel: [] }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (step.step === 'cards') {
      const target = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
      const hand = handOf(state, owner.seatId);
      if (!target || !isLiving(state, target) || hand.length === 0) return [];
      return [
        selectionOf(state, owner, {
          of: 'cards', eligibleIds: hand.map((c) => c.instanceId), min: 1, max: hand.length, targetSeatId: target,
          then: { kind: 'skill-step', step: skillStep(owner, 'discard', { target }) }, onCancel: [],
        }),
      ];
    }
    if (step.step === 'discard') {
      const target = step.data?.['target'] as string;
      const hand = new Map(handOf(state, owner.seatId).map((c) => [c.instanceId, c]));
      const picked = ((step.data?.['picked'] as string[] | undefined) ?? []).filter((id) => hand.has(id));
      if (picked.length === 0 || !isLiving(state, target)) return [];
      const types = [...new Set(picked.map((id) => categoryOf(hand.get(id)!, registry!)).filter((t): t is NonNullable<typeof t> => !!t))];
      return [
        { kind: 'IncrementEffect', scope: 'turn', key: corporalKey(owner.seatId), by: 1 },
        used(owner, 'discarded', target),
        ...discardMoves(state, picked),
        skillStep(owner, 'respond', { target, types, count: picked.length }),
      ];
    }
    // 'respond': the target's choice.
    const target = step.data?.['target'] as string;
    const types = step.data?.['types'] as string[];
    const count = step.data?.['count'] as number;
    if (!isLiving(state, target)) return [];
    const flip: Effect[] = [turnOver(state, target), draw(target, count)];
    const fresh = handOf(state, target).filter((c) => !types.includes(categoryOf(c, registry!) ?? ''));
    if (fresh.length === 0) return [used(owner, 'failed', target), ...flip];
    return [
      choiceOf(state, owner, {
        seatId: target, targetSeatId: target, verb: 'pick',
        options: [
          {
            id: 'corporal-discard', shows: { kind: 'label', text: 'Discard 1 Card of Another Type' },
            effects: [selectionOf(state, owner, { seatId: target, targetSeatId: target, of: 'cards', eligibleIds: fresh.map((c) => c.instanceId), min: 1, max: 1, then: { kind: 'discard' } })],
          },
          { id: 'corporal-flip', shows: { kind: 'label', text: `Turn Over and Draw ${count} Cards` }, effects: [used(owner, 'flipped', target), ...flip] },
        ],
      }),
    ];
  },
};

// Defense Strategy (Man Chong, may): after he is damaged by another living seat, if he holds a hand card he may show 1 of them.
// The damage source chooses: discard 1 card of another type from hand or equipment, or let Man Chong recover 1 HP. With no such
// card it only recovers. Damage with no source, or his own, does not trigger it.
export const defenseStrategy: SkillDefinition = {
  id: 'defense-strategy',
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => {
        const source = event.damage.source;
        return event.damage.target.kind === 'seat' && event.damage.target.seatId === owner.seatId && isLiving(state, owner.seatId) && handOf(state, owner.seatId).length > 0
          && source?.kind === 'seat' && source.seatId !== owner.seatId && isLiving(state, source.seatId);
      },
      effect: (_state, event, owner) => {
        const source = (event.damage.source as { seatId: string }).seatId;
        return [ask(owner, [skillStep(owner, 'show', { source })], [], source)];
      },
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    const source = step.data?.['source'] as string;
    if (step.step === 'show') {
      const hand = handOf(state, owner.seatId);
      if (hand.length === 0) return [];
      return [selectionOf(state, owner, { of: 'cards', eligibleIds: hand.map((c) => c.instanceId), min: 1, max: 1, targetSeatId: source, then: { kind: 'skill-step', step: skillStep(owner, 'decide', { source }) }, onCancel: [] })];
    }
    // 'decide': the shown card, then the source's choice.
    const shownId = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
    const shown = handOf(state, owner.seatId).find((c) => c.instanceId === shownId);
    if (!shown) return [];
    const type = categoryOf(shown, registry!);
    const recover: Effect[] = isLiving(state, owner.seatId) ? [heal(owner.seatId, 1)] : [];
    const reveal: Effect = { kind: 'ShowCardEffect', seatId: owner.seatId, cardInstanceId: shown.instanceId, abilityId: owner.skillId };
    const fresh = isLiving(state, source) ? ownCards(state, source, true).filter((c) => categoryOf(c, registry!) !== type) : [];
    if (fresh.length === 0) return [reveal, used(owner, 'recovered', source), ...recover];
    return [
      reveal,
      choiceOf(state, owner, {
        seatId: source, targetSeatId: source, verb: 'pick',
        options: [
          {
            id: 'defense-discard', shows: { kind: 'label', text: 'Discard 1 Card of Another Type' },
            effects: [selectionOf(state, owner, { seatId: source, targetSeatId: source, of: 'cards', eligibleIds: fresh.map((c) => c.instanceId), min: 1, max: 1, then: { kind: 'discard' } })],
          },
          { id: 'defense-recover', shows: { kind: 'label', text: 'Let Man Chong Recover 1 HP' }, effects: [used(owner, 'recovered', source), ...recover] },
        ],
      }),
    ];
  },
};

// Dragon Roar (Guan Ping, may): after a seat plays a Sha in its own Play Phase (not as an answer), he may discard any 1 card, hand
// or equipment; that seat may use 1 more Sha this turn, and if the Sha was red as its user used it, he draws 1. The extra Sha is made
// by not counting the triggering Sha toward the limit, with Ambush's uncounted-plays tally (AMBUSH_PLAYS), so uses stack.
export const dragonRoar: SkillDefinition = {
  id: 'dragon-roar',
  triggers: [
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (state, event, owner, registry) =>
        !event.inResponseTo && state.phase === 'Play' && state.turn.ownerSeatId === event.seatId && isShaCard(registry, event.card.as) && isLiving(state, owner.seatId) && ownCards(state, owner.seatId, true).length > 0,
      effect: (_state, event, owner) => [ask(owner, [skillStep(owner, 'discard', { user: event.seatId, red: event.card.colour === 'red' })], [], event.seatId)],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const user = step.data?.['user'] as string;
    const red = step.data?.['red'] === true;
    const cards = ownCards(state, owner.seatId, true);
    if (cards.length === 0 || !isLiving(state, owner.seatId)) return [];
    return [
      selectionOf(state, owner, {
        of: 'cards', eligibleIds: cards.map((c) => c.instanceId), min: 1, max: 1, targetSeatId: user,
        then: { kind: 'discard', then: [used(owner, red ? 'red' : 'extra', user), { kind: 'IncrementEffect', scope: 'turn', key: AMBUSH_PLAYS, by: 1 }, ...(red ? [draw(owner.seatId, 1)] : [])] },
        onCancel: [],
      }),
    ];
  },
};

// Fallen Heir (Liu Feng, may). At the start of his Start Phase he picks up to 2 other seats holding a card and takes 1 card from
// each (a hand card at random, or a worn card he picks) into his stash, face up, as Betrayals (never his pile: a seat with
// cards in its pile does not die at 0 HP). Another seat may, in its own Play Phase, discard 2 of his Betrayals (it picks which)
// and use a Sha on him: no physical card, at normal attack range, counted toward its Sha limit (the active part is
// `forOthers`, as Amber Sky). He never uses the Betrayals; they go to the Discard Pile when he is eliminated.
const BETRAYAL_SHA: UsedCard = { as: 'sha', colour: 'none', physical: [] };
const betrayals = (state: GameState, seatId: string): CardInstance[] => stashZoneOf(state, seatId)?.cards ?? [];
const betrayalTargets = (state: GameState, userSeatId: string, ownerSeatId: string, registry: ContentRegistry) =>
  isLiving(state, ownerSeatId) && isLiving(state, userSeatId) && seatDistance(state, userSeatId, ownerSeatId, registry) <= attackRange(state, userSeatId, registry) && !untargetableBy(state, ownerSeatId, 'sha', registry);
export const fallenHeir: SkillDefinition = {
  id: 'fallen-heir',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) =>
        event.phase === 'Start' && event.seatId === owner.seatId && isLiving(state, owner.seatId) && !!stashZoneOf(state, owner.seatId)
        && otherLivingSeatIds(state, owner.seatId).some((id) => ownCards(state, id, true).length > 0),
      effect: (state, _event, owner) => [
        ask(owner, [
          selectionOf(state, owner, {
            of: 'seats', eligibleIds: otherLivingSeatIds(state, owner.seatId).filter((id) => ownCards(state, id, true).length > 0), min: 1, max: 2,
            then: { kind: 'skill-step', step: skillStep(owner, 'take') }, onCancel: [],
          }),
        ]),
      ],
    }),
    on<SeatEliminatedEvent>('after:SeatEliminatedEvent', {
      condition: (state, event, owner) => event.seatId === owner.seatId && betrayals(state, owner.seatId).length > 0,
      effect: (state, _event, owner) => discardMoves(state, betrayals(state, owner.seatId).map((c) => c.instanceId)),
    }),
  ],
  afterDeath: true,
  // 'take': one chosen seat at a time; the card he picks goes to his stash.
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (step.step === 'attack') {
      const user = step.data?.['user'] as string;
      const picked = ((step.data?.['picked'] as string[] | undefined) ?? []).filter((id) => betrayals(state, owner.seatId).some((c) => c.instanceId === id));
      if (picked.length < 2 || !betrayalTargets(state, user, owner.seatId, registry!)) return [];
      return [
        used(owner, 'attacked', user),
        ...discardMoves(state, picked),
        { kind: 'UseCardEffect', seatId: user, card: BETRAYAL_SHA, targets: [{ kind: 'seat', seatId: owner.seatId }], counted: true },
      ];
    }
    const queue = ((step.data?.['queue'] as string[] | undefined) ?? (step.data?.['picked'] as string[] | undefined) ?? []).filter((id) => isLiving(state, id));
    const stash = stashZoneOf(state, owner.seatId);
    if (!stash || !isLiving(state, owner.seatId)) return [];
    for (let i = 0; i < queue.length; i++) {
      const options = seatCardOptions(state, queue[i], stash.id, { judgment: false });
      if (options.length === 0) continue;
      const next = skillStep(owner, 'take', { queue: queue.slice(i + 1) });
      return [choiceOf(state, owner, { verb: 'take', targetSeatId: queue[i], options: options.map((o) => ({ ...o, effects: [...o.effects, next] })) })];
    }
    return [used(owner, 'took')];
  },
  active: {
    forOthers: true,
    canUse: (state, { seatId, owner }, registry) =>
      seatId !== owner.seatId && betrayals(state, owner.seatId).length >= 2 && betrayalTargets(state, seatId, owner.seatId, registry) && shaPlaysCounted(state) < shaLimit(state, seatId, registry),
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, {
        seatId, targetSeatId: owner.seatId, of: 'cards', eligibleIds: betrayals(state, owner.seatId).map((c) => c.instanceId), min: 2, max: 2,
        then: { kind: 'skill-step', step: skillStep(owner, 'attack', { user: seatId }) }, onCancel: [],
      }),
    ],
  },
};

// Persuade (Jian Yong, may, at the start of his Play Phase): he competes with another seat. Win: the next Basic or non-delay Tool
// card with chosen targets that he uses this turn may take 1 target more (any seat, no range limit) or 1 target fewer (the
// rewrite is a trigger on that card's play, after which it resolves at the new targets; the engine holds the card back with
// REWRITE_TARGETS_FLAG). Lose (a tie loses): he cannot use a Tool for the rest of the turn (NO_TOOLS_FLAG).
const persuadable = (state: GameState, seatId: string) => otherLivingSeatIds(state, seatId).filter((id) => handOf(state, id).length > 0);
const seatTargets = (targets: { kind: string }[]): string[] => (targets.every((t) => t.kind === 'seat') ? (targets as { kind: 'seat'; seatId: string }[]).map((t) => t.seatId) : []);
export const persuade: SkillDefinition = {
  id: 'persuade',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Play' && event.seatId === owner.seatId && isLiving(state, owner.seatId) && handOf(state, owner.seatId).length > 0 && persuadable(state, owner.seatId).length > 0,
      effect: (state, _event, owner) => [
        ask(owner, [selectionOf(state, owner, { of: 'seats', eligibleIds: persuadable(state, owner.seatId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'chosen') }, onCancel: [] })]),
      ],
    }),
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (state, event, owner, registry) => {
        const definition = registry.cards.get(event.card.as);
        return (
          event.seatId === owner.seatId && !event.inResponseTo && state.turn.ownerSeatId === owner.seatId && !!state.turn.flags?.[REWRITE_TARGETS_FLAG] && isLiving(state, owner.seatId) &&
          event.targets.length > 0 && seatTargets(event.targets).length === event.targets.length &&
          (definition?.category === 'basic' || (definition?.category === 'tool' && !definition.delayed)) && event.card.as !== 'coerce'
        );
      },
      effect: (state, event, owner, registry) => {
        const current = seatTargets(event.targets);
        const more = state.seats.filter((s) => isInPlay(s) && s.id !== event.seatId && !current.includes(s.id) && !untargetableBy(state, s.id, event.card.as, registry, event.card.colour)).map((s) => s.id);
        const data = { targets: event.targets, card: event.card.as };
        return [
          { kind: 'SetTurnFlagEffect', flag: REWRITE_TARGETS_FLAG, value: false },
          choiceOf(state, owner, {
            verb: 'pick',
            options: [
              ...(more.length > 0
                ? [{ id: 'persuade-add', shows: { kind: 'label' as const, text: 'Add 1 Target' }, effects: [selectionOf(state, owner, { of: 'seats', eligibleIds: more, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'add', data) }, onCancel: [] })] }]
                : []),
              ...(current.length >= 2
                ? [{ id: 'persuade-remove', shows: { kind: 'label' as const, text: 'Remove 1 Target' }, effects: [selectionOf(state, owner, { of: 'seats', eligibleIds: current, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'remove', data) }, onCancel: [] })] }]
                : []),
              { id: 'decline', shows: { kind: 'decline' as const }, effects: [] },
            ],
          }),
        ];
      },
    }),
  ],
  onStep: (state, step, registry) => {
    const competing = competeStep(state, step, registry);
    if (competing) return competing;
    const { owner } = step;
    const picked = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
    if (step.step === 'chosen') return picked ? competeStart(state, owner, picked, 'result') : [];
    if (step.step === 'result') return [{ kind: 'SetTurnFlagEffect', flag: step.data?.['won'] ? REWRITE_TARGETS_FLAG : NO_TOOLS_FLAG }];
    const targets = step.data?.['targets'] as Target[];
    if (!picked || !targets) return [];
    if (step.step === 'add') return [used(owner, 'added', picked), { kind: 'SetCardTargetsEffect', targets: [...targets, { kind: 'seat', seatId: picked }] }];
    return [used(owner, 'removed', picked), { kind: 'SetCardTargetsEffect', targets: targets.filter((t) => !(t.kind === 'seat' && t.seatId === picked)) }];
  },
};

// Ignore Formalities (Jian Yong, may): whenever he competes, as the user or the target, he may keep the loser's competition card
// instead of it being discarded. The shared compete code asks him (COMPETE_KEEPER_SKILL), so the skill itself has no rule.
export const ignoreFormalities: SkillDefinition = { id: 'ignore-formalities' };

// Seize Weapon (Pan Zhang and Ma Zhong, may): after a living seat damages them with a Sha and wears a Weapon, they may discard
// any 1 card (hand or equipment) to take that Weapon into their hand.
type DamageStep = Extract<Effect, { kind: 'DamageEffect' }>;
const weaponOf = (state: GameState, seatId: string, registry: ContentRegistry): CardInstance | undefined =>
  (state.zones.find((z) => z.id === equipZoneId(state, seatId))?.cards ?? []).find((c) => registry.cards.get(c.definitionId)?.equipSlot === 'weapon');
export const seizeWeapon: SkillDefinition = {
  id: 'seize-weapon',
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner, registry) => {
        const { source, target, cause } = event.damage;
        return (
          target.kind === 'seat' && target.seatId === owner.seatId && isLiving(state, owner.seatId) && !!cause?.card && isShaCard(registry, cause.card.as) &&
          source?.kind === 'seat' && source.seatId !== owner.seatId && isLiving(state, source.seatId) && !!weaponOf(state, source.seatId, registry) && ownCards(state, owner.seatId, true).length > 0
        );
      },
      effect: (_state, event, owner) => [ask(owner, [skillStep(owner, 'discard', { source: (event.damage.source as { seatId: string }).seatId })], [], (event.damage.source as { seatId: string }).seatId)],
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    const source = step.data?.['source'] as string;
    const weapon = isLiving(state, source) ? weaponOf(state, source, registry!) : undefined;
    const cards = ownCards(state, owner.seatId, true);
    if (!weapon || cards.length === 0 || !isLiving(state, owner.seatId)) return [];
    return [
      selectionOf(state, owner, {
        of: 'cards', eligibleIds: cards.map((c) => c.instanceId), min: 1, max: 1, targetSeatId: source,
        then: { kind: 'discard', then: [used(owner, 'seized', source), { kind: 'MoveCardEffect', cardInstanceId: weapon.instanceId, toZoneId: handZoneId(state, owner.seatId), onlyFrom: equipZoneId(state, source) }] },
        onCancel: [],
      }),
    ];
  },
};

// Silent Arrow (Pan Zhang and Ma Zhong, compulsory): any damage they deal to a seat whose attack range does not reach them is
// 1 more (once per damage: `acted`). A seat reaches them when its distance to them is within its attack range.
export const silentArrow: SkillDefinition = {
  id: 'silent-arrow',
  compulsory: true,
  triggers: [
    on<DamageStep>('before:DamageEffect', {
      condition: (state, step, owner, registry) => {
        const { damage, acted } = step;
        if (damage.source?.kind !== 'seat' || damage.source.seatId !== owner.seatId || damage.target.kind !== 'seat' || damage.target.seatId === owner.seatId) return false;
        const victim = damage.target.seatId;
        return !(acted ?? []).includes(abilityKey(owner)) && isLiving(state, victim) && seatDistance(state, victim, owner.seatId, registry) > attackRange(state, victim, registry);
      },
      effect: (_state, step, owner): Effect[] => [
        { ...step, damage: { ...step.damage, amount: step.damage.amount + 1 }, acted: [...(step.acted ?? []), abilityKey(owner)] },
        used(owner, 'arrow', (step.damage.target as { seatId: string }).seatId),
      ],
    }),
  ],
};

// Nerves of Steel (Zhu Ran, may): whenever he deals damage to another seat, in any turn, he may draw 1 card and end the current
// turn at once (EndTurnEffect: the dying rounds the damage caused are finished first, then the rest of what was queued is
// dropped and no later phase of that turn runs). Once per damage: the first use ends the turn.
export const nervesOfSteel: SkillDefinition = {
  id: 'nerves-of-steel',
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => {
        const { source, target, amount } = event.damage;
        return amount > 0 && source?.kind === 'seat' && source.seatId === owner.seatId && target.kind === 'seat' && target.seatId !== owner.seatId && isLiving(state, owner.seatId);
      },
      effect: (_state, event, owner) => [ask(owner, [used(owner, 'ended', (event.damage.target as { seatId: string }).seatId), draw(owner.seatId, 1), { kind: 'EndTurnEffect' }], [], (event.damage.target as { seatId: string }).seatId)],
    }),
  ],
};

// Release Into Abyss (Yu Fan, may): whenever a card of his is discarded from his hand or equipment (a cost, the Discard Phase, or a
// seat's Tool; MoveCardEffect.discard marks a discard), he may put it on top of the Draw Pile instead. One ask per card. The
// declined move is re-queued without the marker so it is not asked again.
type MoveStep = Extract<Effect, { kind: 'MoveCardEffect' }>;
export const releaseIntoAbyss: SkillDefinition = {
  id: 'release-into-abyss',
  triggers: [
    on<MoveStep>('before:MoveCardEffect', {
      condition: (state, move, owner) => {
        if (!move.discard || move.toTop || !isLiving(state, owner.seatId)) return false;
        const from = state.zones.find((z) => z.cards.some((c) => c.instanceId === move.cardInstanceId));
        return !!from && from.ownerSeatId === owner.seatId && (from.kind === 'hand' || from.kind === 'equip') && state.zones.find((z) => z.id === move.toZoneId)?.kind === 'discardPile';
      },
      effect: (state, move, owner): Effect[] => {
        const { discard: _marked, ...plain } = move;
        return [ask(owner, [used(owner, 'released'), { ...plain, toZoneId: requireZoneOfKind(state.zones, 'drawPile').id, toTop: true }], [plain])];
      },
    }),
  ],
};

// Blunt Words (Yu Fan, may): when his End Phase begins he picks any living seat (himself too). That seat turns up the top card of the
// Draw Pile: an Equipment card is equipped at once (what it replaces is discarded) and the seat recovers 1 HP if it is hurt; any
// other card goes to its hand.
export const bluntWords: SkillDefinition = {
  id: 'blunt-words',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'End' && event.seatId === owner.seatId && isLiving(state, owner.seatId),
      effect: (state, _event, owner) => [
        ask(owner, [selectionOf(state, owner, { of: 'seats', eligibleIds: state.seats.filter(isInPlay).map((s) => s.id), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'reveal') }, onCancel: [] })]),
      ],
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (step.step === 'reveal') {
      const target = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
      return target && isLiving(state, target) ? [{ kind: 'RevealToProcessingEffect', count: 1 }, skillStep(owner, 'resolve', { target })] : [];
    }
    const target = step.data?.['target'] as string;
    const processing = requireZoneOfKind(state.zones, 'processing');
    const turnedUp = [...state.log].reverse().find((e): e is CardsTurnedUpEvent => e.kind === 'CardsTurnedUpEvent');
    const card = turnedUp?.cards.find((c) => processing.cards.some((p) => p.instanceId === c.instanceId));
    if (!card) return [];
    if (!isLiving(state, target)) return discardMoves(state, [card.instanceId]);
    const slot = registry!.cards.get(card.definitionId)?.category === 'equipment' ? equipSlotOf(card.definitionId) : null;
    if (!slot) return [used(owner, 'dealt', target), { kind: 'MoveCardEffect', cardInstanceId: card.instanceId, toZoneId: handZoneId(state, target), onlyFrom: processing.id }];
    const worn = state.zones.find((z) => z.id === equipZoneId(state, target))?.cards ?? [];
    const replaced = worn.filter((c) => equipSlotOf(c.definitionId) === slot);
    return [
      used(owner, 'equipped', target),
      ...discardMoves(state, replaced.map((c) => c.instanceId)),
      { kind: 'MoveCardEffect', cardInstanceId: card.instanceId, toZoneId: equipZoneId(state, target), onlyFrom: processing.id },
      ...(isHurt(state, target) ? [heal(target, 1, owner.seatId)] : []),
    ];
  },
};

// Anxious Fear (Empress Fu, may): while she is hurt, as another living seat's Start Phase begins, she may compete with it (both need
// a hand card). Win: that seat skips its Play Phase. Lose (a tie loses): that seat's distance to her counts as 1 until the turn ends.
// Plead (Empress Fu, may): when a Sha is aimed at her she may pick a third seat (not the Sha's user) holding a hand card. It
// picks 1 hand card, shows it and gives it to her; unless it is a Shan, it also becomes a target of that Sha.
export const anxiousFear: SkillDefinition = {
  id: 'anxious-fear',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) =>
        event.phase === 'Start' && event.seatId !== owner.seatId && isLiving(state, owner.seatId) && isLiving(state, event.seatId) && isHurt(state, owner.seatId) && handOf(state, owner.seatId).length > 0 && handOf(state, event.seatId).length > 0,
      effect: (state, event, owner) => [ask(owner, competeStart(state, owner, event.seatId, 'result'), [], event.seatId)],
    }),
  ],
  onStep: (state, step, registry) => {
    const competing = competeStep(state, step, registry);
    if (competing) return competing;
    const target = step.data?.['target'] as string;
    return [{ kind: 'SetTurnFlagEffect', flag: step.data?.['won'] ? skipFlagOf('Play') : distanceOneFlag(target, step.owner.seatId) }];
  },
};

const pleadSeats = (state: GameState, ownerSeatId: string, userSeatId: string) => otherLivingSeatIds(state, ownerSeatId).filter((id) => id !== userSeatId && handOf(state, id).length > 0);
export const plead: SkillDefinition = {
  id: 'plead',
  triggers: [
    atStep(['sha-targeted'], {
      condition: (state, step, owner) => owner.kind === 'general' && step.target.seatId === owner.seatId && isLiving(state, owner.seatId) && pleadSeats(state, owner.seatId, step.userSeatId).length > 0,
      effect: (state, step, owner) => {
        const passed = actedOn(step, owner);
        const general = owner as GeneralOwner;
        return [askAtStep(owner, 'plead', step, [selectionOf(state, general, { of: 'seats', eligibleIds: pleadSeats(state, general.seatId, step.userSeatId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(general, 'pick', { step: passed }) }, onCancel: [passed] })], null)];
      },
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    const passed = step.data?.['step'] as CardStep;
    if (step.step === 'pick') {
      const third = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
      if (!third || !isLiving(state, third) || handOf(state, third).length === 0) return [passed];
      return [selectionOf(state, owner, { seatId: third, targetSeatId: owner.seatId, of: 'cards', eligibleIds: handOf(state, third).map((c) => c.instanceId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'give', { step: passed, third }) } })];
    }
    // 'give': the card is shown and goes to Empress Fu; unless it is a Shan its giver is a target too.
    const third = step.data?.['third'] as string;
    const cardId = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
    const card = handOf(state, third).find((c) => c.instanceId === cardId);
    if (!card) return [passed];
    const more: Effect[] = card.definitionId !== 'shan' && isLiving(state, third) ? shaAt(state, registry, passed.card, passed.userSeatId, [{ kind: 'seat', seatId: third }], shaData(passed).extra ?? 0) : [];
    return [
      { kind: 'ShowCardEffect', seatId: third, cardInstanceId: card.instanceId, abilityId: owner.skillId },
      used(owner, card.definitionId === 'shan' ? 'given' : 'dragged', third),
      ...(isLiving(state, owner.seatId) ? [{ kind: 'MoveCardEffect' as const, cardInstanceId: card.instanceId, toZoneId: handZoneId(state, owner.seatId) }] : []),
      passed,
      ...more,
    ];
  },
};

// Vanishing Act (Li Ru, may): during his own turn, when another living seat loses its last hand card (however: played, discarded,
// taken, given), he may deal it 1 damage, once per seat per turn.
const vanishKey = (ownerSeatId: string, seatId: string) => `${ownerSeatId}:vanishing-act:${seatId}`;
export const vanishingAct: SkillDefinition = {
  id: 'vanishing-act',
  triggers: [
    on<CardMovedEvent>('after:CardMovedEvent', {
      condition: (state, event, owner) => {
        if (state.turn.ownerSeatId !== owner.seatId || !isLiving(state, owner.seatId)) return false;
        const from = state.zones.find((z) => z.id === event.fromZoneId);
        return !!from && from.kind === 'hand' && from.ownerSeatId !== owner.seatId && from.cards.length === 0 && !!from.ownerSeatId && isLiving(state, from.ownerSeatId) && !state.turn.abilityUses?.[vanishKey(owner.seatId, from.ownerSeatId)];
      },
      effect: (state, event, owner) => {
        const victim = state.zones.find((z) => z.id === event.fromZoneId)!.ownerSeatId!;
        return [ask(owner, [{ kind: 'IncrementEffect', scope: 'turn', key: vanishKey(owner.seatId, victim), by: 1 }, used(owner, 'struck', victim), skillDamage(owner, victim)], [], victim)];
      },
    }),
  ],
};

// Extermination (Li Ru, may): after he plays a black non-delay Tool with exactly 1 chosen target in his Play Phase, he may aim it
// at 1 more seat (any other living seat it may target, no range limit). His Play Phase holds REWRITE_TARGETS_FLAG up, so each of
// those cards resolves after this trigger and can take the extra target (the engine hook Persuade uses).
export const extermination: SkillDefinition = {
  id: 'extermination',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Play' && event.seatId === owner.seatId && isLiving(state, owner.seatId),
      effect: (): Effect[] => [{ kind: 'SetTurnFlagEffect', flag: REWRITE_TARGETS_FLAG }],
    }),
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (state, event, owner, registry) => {
        const definition = registry.cards.get(event.card.as);
        return (
          event.seatId === owner.seatId && !event.inResponseTo && state.turn.ownerSeatId === owner.seatId && !!state.turn.flags?.[REWRITE_TARGETS_FLAG] && isLiving(state, owner.seatId) &&
          event.card.colour === 'black' && definition?.category === 'tool' && !definition.delayed && event.card.as !== 'coerce' && event.targets.length === 1 && event.targets[0].kind === 'seat'
        );
      },
      effect: (state, event, owner, registry) => {
        const current = (event.targets[0] as { seatId: string }).seatId;
        const more = state.seats.filter((s) => isInPlay(s) && s.id !== event.seatId && s.id !== current && !untargetableBy(state, s.id, event.card.as, registry, event.card.colour)).map((s) => s.id);
        if (more.length === 0) return [];
        return [ask(owner, [selectionOf(state, owner, { of: 'seats', eligibleIds: more, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'add', { targets: event.targets }) }, onCancel: [] })])];
      },
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const picked = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
    const targets = step.data?.['targets'] as Target[];
    if (!picked || !targets) return [];
    return [used(owner, 'added', picked), { kind: 'SetCardTargetsEffect', targets: [...targets, { kind: 'seat', seatId: picked }] }];
  },
};

// Burn the City (Li Ru, limited, once per game, Play Phase): every other seat in turn order chooses to discard X cards (hand or
// equipment; X is the cards it wears, at least 1) or to take 1 fire damage from him. A seat holding fewer than X cards can only
// take the damage.
const BURN_MARK = 'burn-the-city-used';
export const burnTheCity: SkillDefinition = {
  id: 'burn-the-city',
  limited: true,
  active: {
    canUse: (state, { seatId }) => isLiving(state, seatId) && !state.seats.find((s) => s.id === seatId)?.marks?.[BURN_MARK] && otherLivingSeatIds(state, seatId).length > 0,
    start: (state, { seatId, owner }) => [
      { kind: 'IncrementEffect', scope: 'seat', seatId, key: BURN_MARK, by: 1 },
      skillStep(owner, 'burn', { queue: otherLivingSeatIds(state, seatId) }),
    ],
  },
  onStep: (state, step) => {
    const { owner } = step;
    const queue = ((step.data?.['queue'] as string[] | undefined) ?? []).filter((id) => isLiving(state, id));
    const [seatId, ...rest] = queue;
    if (!seatId) return [];
    const next = skillStep(owner, 'burn', { queue: rest });
    const fire: Effect = { kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: owner.seatId }, target: { kind: 'seat', seatId }, amount: 1, nature: 'fire', cause: { skillId: owner.skillId } } };
    const worn = state.zones.find((z) => z.id === equipZoneId(state, seatId))?.cards.length ?? 0;
    const x = Math.max(1, worn);
    const cards = ownCards(state, seatId, true);
    if (cards.length < x) return [used(owner, 'burned', seatId), fire, next];
    return [
      choiceOf(state, owner, {
        seatId, targetSeatId: seatId, verb: 'pick',
        options: [
          {
            id: 'burn-discard', shows: { kind: 'label', text: `Discard ${x} of Your Cards` },
            effects: [used(owner, 'paid', seatId), selectionOf(state, owner, { seatId, targetSeatId: seatId, of: 'cards', eligibleIds: cards.map((c) => c.instanceId), min: x, max: x, then: { kind: 'discard', then: [next] } })],
          },
          { id: 'burn-damage', shows: { kind: 'label', text: 'Take 1 Fire Damage' }, effects: [used(owner, 'burned', seatId), fire, next] },
        ],
      }),
    ];
  },
};

export const OKF_2013_GENERALS: GeneralSkillSet[] = [{ id: 'cao-chong', skills: [weighTheElephant, benevolence] }, { id: 'guo-huai', skills: [refinedStrategy] }, { id: 'man-chong', skills: [corporalPunishment, defenseStrategy] }, { id: 'guan-ping', skills: [dragonRoar] }, { id: 'liu-feng', skills: [fallenHeir] }, { id: 'jian-yong', skills: [persuade, ignoreFormalities] }, { id: 'pan-zhang-and-ma-zhong', skills: [seizeWeapon, silentArrow] }, { id: 'zhu-ran', skills: [nervesOfSteel] }, { id: 'yu-fan', skills: [releaseIntoAbyss, bluntWords] }, { id: 'empress-fu', skills: [anxiousFear, plead] }, { id: 'li-ru', skills: [vanishingAct, extermination, burnTheCity] }];
