import type { CardInstance, CardsTurnedUpEvent, SeatEliminatedEvent, ContentRegistry, DamageDealtEvent, Effect, GameState, PhaseChangedEvent, SkillDefinition, Target } from 'engine';
import { EXTRA_PLAY_FLAG, drawPileTop, livingSeatOrderFrom, requireZoneOfKind, skipFlagOf, isInPlay } from 'engine';
import type { GeneralSkillSet } from './types';
import { horsemanship } from './shu';
import type { GeneralOwner } from 'engine';
import { ask, atDrawPhase, choiceOf, discardMoves, draw, handZoneId, heal, isHurt, isLiving, skillDamage, lastDrawnBy, ownCards, lastMoveBetween, on, otherLivingSeatIds, selectionOf, seatOptions, skillStep, used } from '../shared/skills';
import { abilityKey } from '../shared/steps';
import { SHA_FLAGS, attackRange, handOf, isShaCard, seatDistance } from '../shared/queries';
import { seatCardOptions } from '../shared/choices';
import { stashMove, stashZoneOf } from '../shared/farm';
import { awakeningAtTurnStart, isAwakened } from '../shared/awaken';
import { colourFor, suitOf } from '../shared/suits';

// The OKF 2012 Generals' skills (OKF 2012 rules specs in docs/superpowers/specs/). Every skill acts for the `owner`
// the engine passes in, as the OKF 2011 ones do.

type DrawPhase = Extract<Effect, { kind: 'DrawPhaseEffect' }>;
const setFlags = (...flags: string[]) => flags.map((flag) => ({ kind: 'SetTurnFlagEffect' as const, flag }));

// Galloping General (Cao Zhang, may, once per Draw Phase): at his Draw Phase draw, pick 1 extra card and no Sha for the
// turn (playing or answering), or 1 fewer card with 1 extra Sha and no range limit; or neither. The pick is one choice
// (the decline option lets the draw go ahead), so it is not an `atDrawPhase` ask followed by a second window.
export const gallopingGeneral: SkillDefinition = {
  id: 'galloping-general',
  triggers: [
    on<DrawPhase>('before:DrawPhaseEffect', {
      condition: (_state, draw, owner) => draw.seatId === owner.seatId && draw.count > 0 && !(draw.acted ?? []).includes(abilityKey(owner)),
      effect: (state, draw, owner) => {
        const passed: DrawPhase = { ...draw, acted: [...(draw.acted ?? []), abilityKey(owner)] };
        const general = owner as GeneralOwner;
        return [
          choiceOf(state, general, {
            verb: 'pick',
            options: [
              { id: 'galloping-more', shows: { kind: 'label', text: 'Draw 1 More Card, No Sha' }, effects: [used(general, 'more'), ...setFlags(SHA_FLAGS.none, SHA_FLAGS.noAnswer), { ...passed, count: passed.count + 1 }] },
              { id: 'galloping-less', shows: { kind: 'label', text: 'Draw 1 Fewer Card, Extra Sha' }, effects: [used(general, 'less'), ...setFlags(SHA_FLAGS.extraPlay, SHA_FLAGS.anyDistance), { ...passed, count: passed.count - 1 }] },
              { id: 'decline', shows: { kind: 'decline' }, effects: [passed] },
            ],
          }),
        ];
      },
    }),
  ],
};

// Element of Surprise (Xun You, may, once per Play Phase): his entire hand, at least 1 card, is used as one non-delay Tool.
// It is an active skill so the hand stays the Tool's own cards (Evil Hero can still take them): he picks the Tool, then
// its targets, and only the last confirm moves the hand and spends the use, so backing out costs nothing. The card is
// red or black when every card is, else colourless. The Tools are the Identity deck's non-delay ones he can play.
const ELEMENT_TOOLS = ['barbarians', 'hail-of-arrows', 'peach-garden', 'harvest', 'draw-two', 'duel', 'break', 'steal', 'coerce'] as const;
const elementKey = (seatId: string) => `${seatId}:element-of-surprise`;
const seatOf = (target: Target) => (target.kind === 'seat' ? target.seatId : '');

// The target lists the whole hand could be used at as `toolId` (a list of none for a Tool with no target).
const toolLists = (state: GameState, seatId: string, toolId: string, registry: ContentRegistry): Target[][] =>
  registry.cards.get(toolId)?.legalPlayTargets?.(state, { seatId, cardInstanceId: handOf(state, seatId)[0]?.instanceId ?? '' }, registry) ?? [];
const usableTools = (state: GameState, seatId: string, registry: ContentRegistry) => ELEMENT_TOOLS.filter((id) => toolLists(state, seatId, id, registry).length > 0);

export const elementOfSurprise: SkillDefinition = {
  id: 'element-of-surprise',
  active: {
    canUse: (state, { seatId }, registry) => !state.turn.abilityUses?.[elementKey(seatId)] && handOf(state, seatId).length > 0 && usableTools(state, seatId, registry).length > 0,
    start: (state, { seatId, owner }, registry) => [
      choiceOf(state, owner, {
        verb: 'pick',
        options: [
          ...usableTools(state, seatId, registry).map((id) => ({ id: `tool/${id}`, shows: { kind: 'label' as const, text: registry.cards.get(id)!.name }, effects: [skillStep(owner, 'tool', { tool: id, chosen: [] })] })),
          { id: 'decline', shows: { kind: 'decline' as const }, effects: [] },
        ],
      }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    const tool = step.data?.['tool'] as string;
    const earlier = (step.data?.['chosen'] as string[] | undefined) ?? [];
    const picked = (step.data?.['picked'] as string[] | undefined) ?? [];
    const chosen = step.step === 'target' ? [...earlier, ...picked] : earlier;
    if (!isLiving(state, owner.seatId) || handOf(state, owner.seatId).length === 0) return [];
    const lists = toolLists(state, owner.seatId, tool, registry!).filter((l) => chosen.every((id, i) => seatOf(l[i]) === id));
    const next = [...new Set(lists.filter((l) => l.length > chosen.length).map((l) => seatOf(l[chosen.length])))];
    if (next.length > 0) {
      return [selectionOf(state, owner, { of: 'seats', eligibleIds: next, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'target', { tool, chosen }) }, onCancel: [] })];
    }
    if (!lists.some((l) => l.length === chosen.length)) return [];
    const hand = handOf(state, owner.seatId);
    const colours = new Set(hand.map((c) => colourFor(state, owner.seatId, c, registry!)));
    const colour = colours.size === 1 ? [...colours][0] : 'none';
    return [
      { kind: 'IncrementEffect', scope: 'turn', key: elementKey(owner.seatId), by: 1 },
      used(owner, 'used'),
      { kind: 'UseCardEffect', seatId: owner.seatId, card: { as: tool, colour, physical: hand }, targets: chosen.map((seatId): Target => ({ kind: 'seat', seatId })) },
    ];
  },
};

// Wisdom and Foolishness (Xun You, may): once per damage instance, he draws 1 card and shows his whole hand; if every card
// is one colour (a lone card is), the damage source, if any seat, discards a hand card of its choice.
export const wisdomAndFoolishness: SkillDefinition = {
  id: 'wisdom-and-foolishness',
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => event.damage.target.kind === 'seat' && event.damage.target.seatId === owner.seatId && isLiving(state, owner.seatId),
      effect: (_state, event, owner): Effect[] => {
        const source = event.damage.source?.kind === 'seat' ? event.damage.source.seatId : null;
        return [ask(owner, [used(owner, 'drew'), draw(owner.seatId, 1), skillStep(owner, 'show', { source })])];
      },
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (!isLiving(state, owner.seatId)) return [];
    if (step.step === 'show') {
      const hand = handOf(state, owner.seatId);
      const shows = hand.map((c): Effect => ({ kind: 'ShowCardEffect', seatId: owner.seatId, cardInstanceId: c.instanceId, abilityId: owner.skillId }));
      const source = step.data?.['source'] as string | null;
      const same = new Set(hand.map((c) => colourFor(state, owner.seatId, c, registry!))).size === 1;
      if (!source || !same || !isLiving(state, source) || handOf(state, source).length === 0) return shows;
      return [
        ...shows,
        selectionOf(state, owner, { of: 'cards', eligibleIds: handOf(state, source).map((c) => c.instanceId), min: 1, max: 1, seatId: source, targetSeatId: owner.seatId, then: { kind: 'skill-step', step: skillStep(owner, 'discarded', { source }) } }),
      ];
    }
    const cards = ((step.data?.['picked'] as string[] | undefined) ?? []).filter((id) => handOf(state, step.data?.['source'] as string).some((c) => c.instanceId === id));
    return cards.length === 0 ? [] : discardMoves(state, cards);
  },
};

// Chastity (Wang Yi, may): before a judgment of hers takes effect she may flip the next card of the draw pile as a second
// judgment card: it replaces the first, which is discarded. She is asked first and once per judgment, so another seat's
// changer (Devil) may still change the new card. A mark in the judgment's own data (it travels with every replacement)
// keeps her from being asked again, whether she used it or declined. Not offered with an empty draw pile.
type Shown = Extract<Effect, { kind: 'JudgmentShownEffect' }>;
export const chastity: SkillDefinition = {
  id: 'chastity',
  triggers: [
    on<Shown>('before:JudgmentShownEffect', {
      condition: (state, shown, owner) => shown.judgment.seatId === owner.seatId && !shown.judgment.data?.['chastity'] && drawPileTop(state, 1).length > 0,
      effect: (state, shown, owner): Effect[] => {
        const [top] = drawPileTop(state, 1);
        const marked = { ...shown.judgment, data: { ...shown.judgment.data, chastity: true } };
        return [
          {
            kind: 'AskUseEffect', owner, abilityId: owner.skillId, targetSeatId: shown.judgment.seatId, judgmentChange: true,
            effects: [{ kind: 'ReplaceJudgmentEffect', judgment: marked, withCardInstanceId: top.instanceId, owner, abilityId: owner.skillId }],
            otherwise: [{ ...shown, judgment: marked }],
          },
        ];
      },
    }),
  ],
};

// Secret Plan (Wang Yi, may): at the start of her Start Phase and of her End Phase, when hurt, she judges. Black (spade or
// club as she counts suits): she draws as many cards as HP she misses, then gives every one of them to one seat of her
// choice (herself included). Red: nothing.
export const secretPlanOutcome = (state: GameState, seatId: string, judged: CardInstance, registry: ContentRegistry): 'black' | 'red' =>
  colourFor(state, seatId, judged, registry) === 'black' ? 'black' : 'red';
export const secretPlan: SkillDefinition = {
  id: 'secret-plan',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => (event.phase === 'Start' || event.phase === 'End') && event.seatId === owner.seatId && isLiving(state, owner.seatId) && isHurt(state, owner.seatId),
      effect: (_state, _event, owner) => [ask(owner, [{ kind: 'JudgeEffect', seatId: owner.seatId, reader: { kind: 'skill', owner } }])],
    }),
  ],
  onJudged: (state, { owner, judged, done }, registry) => {
    if (secretPlanOutcome(state, owner.seatId, judged, registry) !== 'black') return [done];
    const seat = state.seats.find((s) => s.id === owner.seatId)!;
    return [done, used(owner, 'black'), draw(owner.seatId, seat.maxCombinedHp - seat.combinedHp), skillStep(owner, 'give')];
  },
  onStep: (state, step) => {
    const { owner } = step;
    const own = handZoneId(state, owner.seatId);
    const held = new Set(handOf(state, owner.seatId).map((c) => c.instanceId));
    const cards = lastDrawnBy(state, owner.seatId).filter((id) => held.has(id));
    if (cards.length === 0) return [];
    const seats = state.seats.filter(isInPlay).map((s) => s.id);
    return [
      choiceOf(state, owner, {
        verb: 'give',
        options: seatOptions(seats, (id) => (id === owner.seatId ? [] : cards.map((cardInstanceId): Effect => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId: handZoneId(state, id), onlyFrom: own })))),
      }),
    ];
  },
};

// Sneak Attack (Ma Dai, may): before the damage of his own Sha lands on a seat at distance 1 (his modifiers count, so
// Horsemanship reaches distance 2), he may judge. Not a heart: no damage; the target loses 1 HP first when it is above its
// new maximum (unless that maximum is 0), then 1 maximum HP (0 eliminates it at once). A heart: the damage goes ahead. The
// damage rides in the judgment's data; `acted` keeps the re-sent damage from asking again. Not chain damage, not a Duel.
type DamageStep = Extract<Effect, { kind: 'DamageEffect' }>;
export const sneakAttackOutcome = (state: GameState, seatId: string, judged: CardInstance, registry: ContentRegistry): 'cut' | 'damage' =>
  suitOf(state, seatId, judged, registry) === 'heart' ? 'damage' : 'cut';
export const sneakAttack: SkillDefinition = {
  id: 'sneak-attack',
  triggers: [
    on<DamageStep>('before:DamageEffect', {
      condition: (state, { damage, acted }, owner, registry) =>
        !(acted ?? []).includes(abilityKey(owner)) &&
        damage.source?.kind === 'seat' && damage.source.seatId === owner.seatId &&
        damage.target.kind === 'seat' && isLiving(state, damage.target.seatId) && damage.target.seatId !== owner.seatId &&
        damage.amount > 0 && !damage.chained && damage.cause?.card?.as === 'sha' &&
        seatDistance(state, owner.seatId, damage.target.seatId, registry) <= 1,
      effect: (_state, step, owner): Effect[] => [
        ask(owner, [{ kind: 'JudgeEffect', seatId: owner.seatId, reader: { kind: 'skill', owner }, data: { damage: step.damage } }], [{ ...step, acted: [...(step.acted ?? []), abilityKey(owner)] }], (step.damage.target as { seatId: string }).seatId),
      ],
    }),
  ],
  onJudged: (state, { owner, judged, done, data }, registry) => {
    const damage = data?.['damage'] as DamageStep['damage'];
    if (sneakAttackOutcome(state, owner.seatId, judged, registry) === 'damage') return [done, { kind: 'DamageEffect', damage, acted: [abilityKey(owner)] }];
    const targetId = (damage.target as { seatId: string }).seatId;
    const target = state.seats.find((x) => x.id === targetId);
    if (!target || !isInPlay(target)) return [done];
    const newMax = target.maxCombinedHp - 1;
    const loses: Effect[] = newMax > 0 && target.combinedHp > newMax ? [{ kind: 'LoseHpEffect', seatId: targetId, amount: 1, abilityId: owner.skillId }] : [];
    return [done, used(owner, 'cut', targetId), ...loses, { kind: 'ReduceMaxHpEffect', seatId: targetId, amount: 1 }];
  },
};

// Vanguard (Liao Hua, compulsory): as his Start Phase begins he sets the turn marker the engine reads (phaseSequence.ts), so
// an extra Play Phase follows Start, before Judgment and Draw. Entering each Play Phase counts Sha anew; Wine and skill uses
// stay per turn.
export const vanguard: SkillDefinition = {
  id: 'vanguard',
  compulsory: true,
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Start' && event.seatId === owner.seatId && isLiving(state, owner.seatId),
      effect: (_state, _event, owner): Effect[] => [{ kind: 'SetTurnFlagEffect', flag: EXTRA_PLAY_FLAG }, used(owner, 'extra-play')],
    }),
  ],
};

// Aspiration (Liao Hua, may, once per game): as his dying round starts, before any Peach, he may turn face down and return
// with X HP, X being the number of different Forces among the living seats now, at most his maximum HP. A seat mark spends it.
type Dying = Extract<Effect, { kind: 'DyingEffect' }>;
const ASPIRATION_MARK = 'aspiration-used';
export const aspiration: SkillDefinition = {
  id: 'aspiration',
  limited: true,
  triggers: [
    on<Dying>('before:DyingEffect', {
      condition: (state, dying, owner) =>
        dying.entering === true && dying.seatId === owner.seatId && !(dying.acted ?? []).includes(abilityKey(owner)) && !state.seats.find((s) => s.id === owner.seatId)?.marks?.[ASPIRATION_MARK],
      effect: (_state, dying, owner): Effect[] => {
        const passed: Dying = { ...dying, acted: [...(dying.acted ?? []), abilityKey(owner)] };
        return [ask(owner, [{ kind: 'IncrementEffect', scope: 'seat', seatId: owner.seatId, key: ASPIRATION_MARK, by: 1 }, skillStep(owner, 'return')], [passed])];
      },
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const seat = state.seats.find((s) => s.id === owner.seatId)!;
    const forces = new Set(state.seats.filter(isInPlay).map((s) => s.kingdom)).size;
    const to = Math.min(forces, seat.maxCombinedHp);
    return [
      used(owner, 'return'),
      { kind: 'TurnFaceDownEffect', seatId: owner.seatId },
      ...(to > seat.combinedHp ? [{ kind: 'HealEffect' as const, target: { kind: 'seat' as const, seatId: owner.seatId }, amount: to - seat.combinedHp }] : []),
    ];
  },
};

// Paternal Souls (Guan Xing and Zhang Bao, may): instead of drawing, they turn up the top 2 cards for everyone and keep both.
// Two cards of different colours (as they count suits) give them Roar and Fighting Saint, the existing skills, until the turn
// ends (a turn-long grant, `GrantTurnSkillEffect`). The cards are not judgments, so no changer sees them.
export const paternalSouls: SkillDefinition = {
  id: 'paternal-souls',
  triggers: [
    atDrawPhase({
      condition: (_state, draw) => draw.count > 0,
      use: (_state, _passed, owner) => [{ kind: 'RevealToProcessingEffect', count: 2 }, skillStep(owner, 'take')],
    }),
  ],
  onStep: (state, step, registry) => {
    const { owner } = step;
    const processing = requireZoneOfKind(state.zones, 'processing');
    const turnedUp = [...state.log].reverse().find((e): e is CardsTurnedUpEvent => e.kind === 'CardsTurnedUpEvent');
    const here = new Set(processing.cards.map((c) => c.instanceId));
    const cards = (turnedUp?.cards ?? []).filter((c) => here.has(c.instanceId));
    const take = cards.map((c): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId: handZoneId(state, owner.seatId), onlyFrom: processing.id }));
    const differ = cards.length === 2 && new Set(cards.map((c) => colourFor(state, owner.seatId, c, registry!))).size === 2;
    const grant: Effect[] = differ ? ['roar', 'fighting-saint'].map((skillId): Effect => ({ kind: 'GrantTurnSkillEffect', seatId: owner.seatId, slot: owner.slot, skillId })) : [];
    return [used(owner, differ ? 'granted' : 'kept'), ...take, ...grant];
  },
};

// Pity (Bu Lianshi, may, once per turn, Play Phase): two other seats with different hand sizes; the one with fewer cards takes
// a random hand card of the other and shows it; not a spade (as the taker counts), she draws 1. Two picks: the seat that takes,
// then a partner of another hand size. The use is spent at the second confirm, so Cancel costs nothing.
const pityKey = (seatId: string) => `${seatId}:pity`;
const handSize = (state: GameState, seatId: string) => handOf(state, seatId).length;
const pityPartners = (state: GameState, seatId: string, ownerSeatId: string) =>
  otherLivingSeatIds(state, ownerSeatId).filter((id) => id !== seatId && handSize(state, id) !== handSize(state, seatId));
export const pity: SkillDefinition = {
  id: 'pity',
  active: {
    canUse: (state, { seatId }) => !state.turn.abilityUses?.[pityKey(seatId)] && otherLivingSeatIds(state, seatId).some((id) => pityPartners(state, id, seatId).length > 0),
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, {
        of: 'seats', eligibleIds: otherLivingSeatIds(state, seatId).filter((id) => pityPartners(state, id, seatId).length > 0), min: 1, max: 1,
        then: { kind: 'skill-step', step: skillStep(owner, 'first') }, onCancel: [],
      }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    const first = ((step.data?.['picked'] as string[] | undefined) ?? [])[0] ?? (step.data?.['first'] as string);
    if (step.step === 'first') {
      const partners = pityPartners(state, first, owner.seatId);
      if (partners.length === 0) return [];
      return [selectionOf(state, owner, { of: 'seats', eligibleIds: partners, min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'second', { first }) }, onCancel: [] })];
    }
    if (step.step === 'second') {
      const second = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
      const a = step.data?.['first'] as string;
      if (!second || !isLiving(state, a) || !isLiving(state, second) || handSize(state, a) === handSize(state, second)) return [];
      const taker = handSize(state, a) < handSize(state, second) ? a : second;
      const giver = taker === a ? second : a;
      return [
        { kind: 'IncrementEffect', scope: 'turn', key: pityKey(owner.seatId), by: 1 },
        used(owner, 'took', taker),
        { kind: 'MoveRandomCardEffect', fromZoneId: handZoneId(state, giver), toZoneId: handZoneId(state, taker) },
        skillStep(owner, 'show', { taker, giver }),
      ];
    }
    // 'show': the card that just moved is shown; not a spade, she draws 1.
    const taker = step.data?.['taker'] as string;
    const giver = step.data?.['giver'] as string;
    const cardId = lastMoveBetween(state, handZoneId(state, giver), handZoneId(state, taker));
    const moved = cardId ? handOf(state, taker).find((c) => c.instanceId === cardId) : undefined;
    if (!moved) return [];
    const show: Effect = { kind: 'ShowCardEffect', seatId: taker, cardInstanceId: moved.instanceId, abilityId: owner.skillId };
    return suitOf(state, taker, moved, registry!) === 'spade' ? [show] : [show, draw(owner.seatId, 1)];
  },
};

// Memory (Bu Lianshi, may, after she is out): she chooses a living seat that did not kill her; it recovers 1 HP and draws 3.
// Never herself: in a mode that keeps a dead seat in the game (Hulao Gate's Retreat) she is still in play when it acts.
const remembered = (state: GameState, event: SeatEliminatedEvent, owner: GeneralOwner): string[] =>
  state.seats.filter((s) => isInPlay(s) && s.id !== event.killerSeatId && s.id !== owner.seatId).map((s) => s.id);
export const memory: SkillDefinition = {
  id: 'memory',
  afterDeath: true,
  triggers: [
    on<SeatEliminatedEvent>('after:SeatEliminatedEvent', {
      condition: (state, event, owner) => event.seatId === owner.seatId && remembered(state, event, owner).length > 0,
      // She is out, so no ask can reach her: the choice itself carries Don't (a dead seat may answer its own skill's choice).
      effect: (state, event, owner): Effect[] => [
        choiceOf(state, owner, {
          verb: 'give',
          options: [
            ...seatOptions(remembered(state, event, owner), (id) => [used(owner, 'remembered', id), heal(id, 1), draw(id, 3)]),
            { id: 'decline', shows: { kind: 'decline' as const }, effects: [] },
          ],
        }),
      ],
    }),
  ],
};

// Fierce Fire (Cheng Pu): a plain Sha from his hand plays as a Fire Attack. Any Fire Attack of his may take 1 more target (the
// modifier is read by the Fire Attack card's own target rule). If a converted Sha causes damage he loses 1 HP, once per Sha:
// a turn flag named for the Sha's card keeps the later targets from costing him more. A printed Fire Attack costs nothing.
export const fierceFire: SkillDefinition = {
  id: 'fierce-fire',
  modifiers: { extraFireShaTargets: 1 },
  conversions: [{ id: 'fierce-fire', as: 'fire-attack', cards: 1, accepts: (c) => c.definitionId === 'sha', when: 'play' }],
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => {
        const card = event.damage.cause?.card;
        return (
          event.damage.source?.kind === 'seat' && event.damage.source.seatId === owner.seatId && isLiving(state, owner.seatId) &&
          card?.via?.abilityId === owner.skillId && !state.turn.flags?.[`fierce-fire:${card.physical[0]?.instanceId}`]
        );
      },
      effect: (_state, event, owner): Effect[] => [
        { kind: 'SetTurnFlagEffect', flag: `fierce-fire:${event.damage.cause!.card!.physical[0]?.instanceId}` },
        { kind: 'LoseHpEffect', seatId: owner.seatId, amount: 1, abilityId: owner.skillId },
      ],
    }),
  ],
};

// Strong Wine (Cheng Pu, may): as his End Phase begins (after his Discard Phase), with no Alcohol Token he may put any number of
// Sha from his hand into his stash as tokens. When any seat enters the dying round and he holds a token, he is asked before any
// Peach: he discards 1, the dying seat recovers 1 HP as by Wine; still dying with tokens left, he is asked again.
type DyingStep = Extract<Effect, { kind: 'DyingEffect' }>;
const tokensOf = (state: GameState, seatId: string): CardInstance[] => stashZoneOf(state, seatId)?.cards ?? [];
export const strongWine: SkillDefinition = {
  id: 'strong-wine',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner, registry) =>
        event.phase === 'End' && event.seatId === owner.seatId && isLiving(state, owner.seatId) && tokensOf(state, owner.seatId).length === 0 &&
        handOf(state, owner.seatId).some((c) => isShaCard(registry!, c.definitionId)),
      effect: (state, _event, owner, registry): Effect[] => [
        ask(owner, [
          selectionOf(state, owner, {
            of: 'cards', eligibleIds: handOf(state, owner.seatId).filter((c) => isShaCard(registry!, c.definitionId)).map((c) => c.instanceId), min: 1, max: handOf(state, owner.seatId).length,
            then: { kind: 'skill-step', step: skillStep(owner, 'set') }, onCancel: [],
          }),
        ]),
      ],
    }),
    on<DyingStep>('before:DyingEffect', {
      condition: (state, dying, owner) => dying.entering === true && !(dying.acted ?? []).includes(abilityKey(owner)) && isLiving(state, owner.seatId) && isLiving(state, dying.seatId) && tokensOf(state, owner.seatId).length > 0,
      effect: (state, dying, owner): Effect[] => {
        const passed: DyingStep = { ...dying, acted: [...(dying.acted ?? []), abilityKey(owner)] };
        const token = tokensOf(state, owner.seatId)[0];
        return [ask(owner, [used(owner, 'poured', dying.seatId), ...discardMoves(state, [token.instanceId]), heal(dying.seatId, 1), dying], [passed], dying.seatId)];
      },
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const picked = ((step.data?.['picked'] as string[] | undefined) ?? []).filter((id) => handOf(state, owner.seatId).some((c) => c.instanceId === id));
    if (picked.length === 0 || !stashZoneOf(state, owner.seatId)) return [];
    return [used(owner, 'tokens'), ...picked.map((id) => stashMove(state, owner.seatId, id, handZoneId(state, owner.seatId)))];
  },
};

// Horsebow (Han Dang, 2012 version, may, once per Play Phase): he discards 1 card of his own (hand or worn) and his Sha reach any
// seat this turn (the Sha any-distance flag, as Heaven's Justice sets it; attack range itself is unchanged). If the card was
// Equipment he may then discard 1 card of another seat: a seat pick (Cancel skips it), then a hand card at random or a worn one.
const horsebowKey = (seatId: string) => `${seatId}:horsebow`;
const seatsWithCards = (state: GameState, ownerSeatId: string) => otherLivingSeatIds(state, ownerSeatId).filter((id) => seatCardOptions(state, id, '', { judgment: false }).length > 0);
export const horsebow: SkillDefinition = {
  id: 'horsebow',
  active: {
    canUse: (state, { seatId }) => !state.turn.abilityUses?.[horsebowKey(seatId)] && ownCards(state, seatId, true).length > 0,
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, { of: 'cards', eligibleIds: ownCards(state, seatId, true).map((c) => c.instanceId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'discarded') }, onCancel: [] }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (step.step === 'discarded') {
      const id = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
      const card = ownCards(state, owner.seatId, true).find((c) => c.instanceId === id);
      if (!card) return [];
      const equipment = registry!.cards.get(card.definitionId)?.category === 'equipment';
      const bonus = equipment && seatsWithCards(state, owner.seatId).length > 0;
      return [
        { kind: 'IncrementEffect', scope: 'turn', key: horsebowKey(owner.seatId), by: 1 },
        used(owner, 'discarded'),
        ...discardMoves(state, [id]),
        { kind: 'SetTurnFlagEffect', flag: SHA_FLAGS.anyDistance },
        ...(bonus ? [selectionOf(state, owner, { of: 'seats', eligibleIds: seatsWithCards(state, owner.seatId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'bonus') }, onCancel: [] })] : []),
      ];
    }
    const target = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
    if (!target || !isLiving(state, target)) return [];
    const options = seatCardOptions(state, target, requireZoneOfKind(state.zones, 'discardPile').id, { judgment: false });
    return options.length === 0 ? [] : [choiceOf(state, owner, { verb: 'discard', targetSeatId: target, options })];
  },
};

// Relief (Han Dang, 2012 version, may, once per game): he picks a seat (himself too); every living seat whose attack range holds
// it (himself included) chooses in turn from him: discard 1 Weapon (hand or worn) or let the seat draw 1. A seat with no Weapon
// can only let it draw.
const RELIEF_MARK = 'relief-used';
const reliefInRange = (state: GameState, seatId: string, targetId: string, registry: ContentRegistry) =>
  seatId !== targetId && isLiving(state, seatId) && seatDistance(state, seatId, targetId, registry) <= attackRange(state, seatId, registry);
const reliefSeats = (state: GameState, ownerSeatId: string, targetId: string, registry: ContentRegistry) => livingSeatOrderFrom(state, ownerSeatId).filter((id) => reliefInRange(state, id, targetId, registry));
const weaponsOf = (state: GameState, seatId: string, registry: ContentRegistry): CardInstance[] => [...handOf(state, seatId), ...ownCards(state, seatId, true)].filter((c, i, all) => all.findIndex((o) => o.instanceId === c.instanceId) === i && registry.cards.get(c.definitionId)?.equipSlot === 'weapon');
export const relief: SkillDefinition = {
  id: 'relief',
  limited: true,
  active: {
    canUse: (state, { seatId }, registry) =>
      !state.seats.find((x) => x.id === seatId)?.marks?.[RELIEF_MARK] && state.seats.some((x) => isInPlay(x) && reliefSeats(state, seatId, x.id, registry).length > 0),
    start: (state, { seatId, owner }, registry) => [
      selectionOf(state, owner, {
        of: 'seats', eligibleIds: state.seats.filter((x) => isInPlay(x) && reliefSeats(state, seatId, x.id, registry).length > 0).map((x) => x.id), min: 1, max: 1,
        then: { kind: 'skill-step', step: skillStep(owner, 'chosen') }, onCancel: [],
      }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    if (step.step === 'chosen') {
      const target = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
      if (!target || !isLiving(state, target)) return [];
      return [{ kind: 'IncrementEffect', scope: 'seat', seatId: owner.seatId, key: RELIEF_MARK, by: 1 }, used(owner, 'chose', target), skillStep(owner, 'ask', { target, queue: reliefSeats(state, owner.seatId, target, registry!) })];
    }
    const target = step.data?.['target'] as string;
    const queue = (step.data?.['queue'] as string[] | undefined) ?? [];
    const [who, ...rest] = queue;
    if (!who || !isLiving(state, target)) return [];
    const next = rest.length > 0 ? [skillStep(owner, 'ask', { target, queue: rest })] : [];
    if (!isLiving(state, who)) return next;
    const weapons = weaponsOf(state, who, registry!);
    const drawIt: Effect[] = [used(owner, 'drew', target), draw(target, 1), ...next];
    if (weapons.length === 0) return drawIt;
    return [
      choiceOf(state, owner, {
        verb: 'pick', seatId: who, targetSeatId: target,
        options: [
          ...weapons.map((card) => ({ id: card.instanceId, shows: { kind: 'card' as const, card }, effects: [used(owner, 'discarded', who), ...discardMoves(state, [card.instanceId]), ...next] })),
          { id: 'relief-draw', shows: { kind: 'label' as const, text: 'Let That Seat Draw 1 Card' }, effects: drawIt },
        ],
      }),
    ];
  },
};

// Reliant on Valor (Hua Xiong, compulsory): whenever damage is dealt to him by a Sha that is red or was boosted by Wine (chained
// pass-along included, since the cause travels with it), once per damage instance, his maximum HP drops by 1 (HP is capped at the
// new maximum; 0 puts him out at once). `cause.wine` is set by the Sha card when Wine added its extra damage.
export const reliantOnValor: SkillDefinition = {
  id: 'reliant-on-valor',
  compulsory: true,
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner, registry) => {
        const { target, cause } = event.damage;
        if (target.kind !== 'seat' || target.seatId !== owner.seatId || !isLiving(state, owner.seatId) || !cause?.card) return false;
        return isShaCard(registry!, cause.card.as) && (cause.card.colour === 'red' || !!cause.wine);
      },
      effect: (_state, _event, owner): Effect[] => [used(owner, 'reduced'), { kind: 'ReduceMaxHpEffect', seatId: owner.seatId, amount: 1 }],
    }),
  ],
};

// Self Defense (Liu Biao, may): at his Draw Phase draw, when hurt, he draws X more cards, X being the HP he has lost, and then his
// Play Phase is skipped this turn (the skip flag is set first, so a draw-replacing skill sees it, as Bare the Chest does).
export const selfDefense: SkillDefinition = {
  id: 'self-defense',
  triggers: [
    atDrawPhase({
      condition: (state, draw, owner) => draw.count > 0 && isHurt(state, owner.seatId),
      use: (state, passed, owner) => {
        const seat = state.seats.find((s) => s.id === owner.seatId)!;
        return [{ kind: 'SetTurnFlagEffect', flag: skipFlagOf('Play') }, used(owner, 'drew-more'), { ...passed, count: passed.count + seat.maxCombinedHp - seat.combinedHp }];
      },
    }),
  ],
};

// Imperial Clan (Liu Biao, compulsory): his hand limit rises by the number of different Forces among the living seats.
export const imperialClan: SkillDefinition = {
  id: 'imperial-clan',
  compulsory: true,
  modifiers: { handLimitBonus: (state) => new Set(state.seats.filter(isInPlay).map((s) => s.kingdom)).size },
};

// ── Zhong Hui ──────────────────────────────────────────────────────────

// Plotting for Power (Zhong Hui, may, per point of damage): he draws 1 card, then sets 1 hand card aside as a Rite (face up in
// his stash here: only hands and the draw pile are hidden). The set-aside is not optional once he draws. Each point of one
// damage is asked in turn; each Rite raises his hand limit by 1. The Rites are not hand cards and never count for dying.
export const ritesOf = (state: GameState, seatId: string): CardInstance[] => stashZoneOf(state, seatId)?.cards ?? [];
export const plottingForPower: SkillDefinition = {
  id: 'plotting-for-power',
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => event.damage.target.kind === 'seat' && event.damage.target.seatId === owner.seatId && event.damage.amount > 0 && isLiving(state, owner.seatId),
      effect: (_state, event, owner): Effect[] => [ask(owner, [draw(owner.seatId, 1), skillStep(owner, 'pick', { left: event.damage.amount })])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const left = (step.data?.['left'] as number) ?? 1;
    if (step.step === 'pick') {
      const hand = handOf(state, owner.seatId);
      if (hand.length === 0 || !stashZoneOf(state, owner.seatId)) return [];
      return [selectionOf(state, owner, { of: 'cards', eligibleIds: hand.map((c) => c.instanceId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'set', { left }) } })];
    }
    // 'set': the picked card becomes a Rite; the next point of the damage asks again.
    const picked = ((step.data?.['picked'] as string[] | undefined) ?? []).filter((id) => handOf(state, owner.seatId).some((c) => c.instanceId === id));
    if (picked.length === 0) return [];
    const next: Effect[] = left > 1 && isLiving(state, owner.seatId) ? [ask(owner, [draw(owner.seatId, 1), skillStep(owner, 'pick', { left: left - 1 })])] : [];
    return [used(owner, 'plotted'), stashMove(state, owner.seatId, picked[0], handZoneId(state, owner.seatId)), ...next];
  },
  modifiers: { handLimitBonus: (state, seatId) => ritesOf(state, seatId).length },
};

// Insurrection (Zhong Hui, compulsory awakening): at the start of his turn with 3 or more Rites he recovers 1 HP (only if hurt)
// or draws 2, then loses 1 max HP. From then on Rejection can be used.
export const insurrection: SkillDefinition = {
  id: 'insurrection',
  compulsory: true,
  awakening: true,
  triggers: [
    awakeningAtTurnStart({
      skillId: 'insurrection',
      condition: (state, owner) => ritesOf(state, owner.seatId).length >= 3,
      effects: (state, owner): Effect[] => {
        const after: Effect[] = [{ kind: 'ReduceMaxHpEffect', seatId: owner.seatId, amount: 1 }];
        return isHurt(state, owner.seatId)
          ? [choiceOf(state, owner, { verb: 'pick', options: [
              { id: 'recover', shows: { kind: 'label', text: 'Recover 1 HP' }, effects: [heal(owner.seatId, 1), ...after] },
              { id: 'draw', shows: { kind: 'label', text: 'Draw 2 Cards' }, effects: [draw(owner.seatId, 2), ...after] },
            ] })]
          : [draw(owner.seatId, 2), ...after];
      },
    }),
  ],
};

// Rejection (Zhong Hui, may, once per turn, Play Phase, after Insurrection): he discards 1 Rite and picks any living seat (he may
// pick himself); it draws 2, then takes 1 damage from him if it holds more hand cards than he does. Rites are identical, so the
// first is the one discarded; the use is spent at the seat pick, so Cancel costs nothing.
const rejectionKey = (seatId: string) => `${seatId}:rejection`;
export const rejection: SkillDefinition = {
  id: 'rejection',
  active: {
    canUse: (state, { seatId }) => isAwakened(state, seatId, 'insurrection') && ritesOf(state, seatId).length > 0 && !state.turn.abilityUses?.[rejectionKey(seatId)],
    start: (state, { owner }) => [
      selectionOf(state, owner, { of: 'seats', eligibleIds: state.seats.filter(isInPlay).map((s) => s.id), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'draw') }, onCancel: [] }),
    ],
  },
  onStep: (state, step) => {
    const { owner } = step;
    if (step.step === 'draw') {
      const target = ((step.data?.['picked'] as string[] | undefined) ?? [])[0];
      const rite = ritesOf(state, owner.seatId)[0];
      if (!target || !rite || !isLiving(state, target)) return [];
      return [
        { kind: 'IncrementEffect', scope: 'turn', key: rejectionKey(owner.seatId), by: 1 },
        used(owner, 'rejected', target),
        ...discardMoves(state, [rite.instanceId]),
        draw(target, 2),
        skillStep(owner, 'compare', { target }),
      ];
    }
    // 'compare'
    const target = step.data?.['target'] as string;
    if (!isLiving(state, target) || target === owner.seatId || !isLiving(state, owner.seatId)) return [];
    return handOf(state, target).length > handOf(state, owner.seatId).length ? [skillDamage(owner, target, 1)] : [];
  },
};

export const OKF_2012_GENERALS: GeneralSkillSet[] = [{ id: 'cao-zhang', skills: [gallopingGeneral] }, { id: 'xun-you', skills: [elementOfSurprise, wisdomAndFoolishness] }, { id: 'wang-yi', skills: [chastity, secretPlan] }, { id: 'ma-dai', skills: [sneakAttack, horsemanship] }, { id: 'liao-hua', skills: [vanguard, aspiration] }, { id: 'guan-xing-and-zhang-bao', skills: [paternalSouls] }, { id: 'bu-lianshi', skills: [pity, memory] }, { id: 'cheng-pu', skills: [fierceFire, strongWine] }, { id: 'han-dang', skills: [horsebow, relief] }, { id: 'hua-xiong', skills: [reliantOnValor] }, { id: 'liu-biao', skills: [selfDefense, imperialClan] }, { id: 'zhong-hui', skills: [plottingForPower, insurrection, rejection] }];
