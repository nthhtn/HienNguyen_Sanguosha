import type { CardInstance, CardPlayedEvent, CardsTurnedUpEvent, ContentRegistry, DamageDealtEvent, Effect, GameState, GeneralOwner, PhaseChangedEvent, SkillDefinition, UsedCard } from 'engine';
import { abilityUseKey, livingSeatOrderFrom, requireZoneOfKind } from 'engine';
import type { GeneralSkillSet } from './types';
import { inAttackRange, handOf, seatDistance } from '../shared/queries';
import { isShaDamage, untargetableBy } from '../shared/abilities';
import { cancelsCardsOnOwner } from '../shared/cancel';
import { ARMOR_OFF } from '../shared/abilities';
import { isRecast } from '../cards/chains';
import { competeStart, competeStep } from '../shared/compete';
import { colourFor, suitOf } from '../shared/suits';
import { abilityKey } from '../shared/steps';
import { seatForce } from '../shared/force';
import { cardFromEach } from '../shared/cardFromEach';
import { seatCardOptions } from '../shared/choices';
import { shaAt } from '../cards/sha';
import { ask, atDrawPhase, choiceOf, discardMoves, draw, equipZoneId, handZoneId, heal, hpOf, isHurt, isLiving, on, otherLivingSeatIds, ownCards, seatOptions, selectionOf, skillDamage, skillStep, used } from '../shared/skills';
import type { SkillStep } from '../shared/skills';

// The Forest Generals' skills (stage 10 spec, "Rule text"). Every skill acts
// for the `owner` the engine passes in: the same General can sit at two seats
// in tests, so a skill must never find "its" seat by searching for its id.

const picked = (step: { data?: Record<string, unknown> }) => (step.data?.['picked'] as string[] | undefined) ?? [];

type DamageStep = Extract<Effect, { kind: 'DamageEffect' }>;
type DiscardZone = Extract<Effect, { kind: 'DiscardZoneEffect' }>;
type ToolResolved = Extract<Effect, { kind: 'ToolResolvedEffect' }>;
type ToolOnTarget = Extract<Effect, { kind: 'ToolOnTargetEffect' }>;

// The HP `seatId` is missing.
const missingHp = (state: GameState, seatId: string) => {
  const seat = state.seats.find((s) => s.id === seatId);
  return seat ? Math.max(0, seat.maxCombinedHp - seat.combinedHp) : 0;
};

// Exaltation (Lord skill, may): when another Wei seat's judgment ends up black (the final card, as it takes
// effect), that seat may let Cao Pi draw 1 card. `acted` makes it ask once per judgment, as Heaven's Envy does.
type JudgmentDone = Extract<Effect, { kind: 'JudgmentDoneEffect' }>;
export const exaltation: SkillDefinition = {
  id: 'exaltation',
  lord: true,
  triggers: [
    on<JudgmentDone>('before:JudgmentDoneEffect', {
      condition: (state, done, owner, registry) => {
        const judged = done.judgment.seatId;
        return (
          judged !== owner.seatId &&
          isLiving(state, judged) &&
          !(done.acted ?? []).includes(abilityKey(owner)) &&
          seatForce(state, judged, registry!) === 'Wei' &&
          colourFor(state, judged, done.judgment.card, registry!) === 'black'
        );
      },
      effect: (state, done, owner) => {
        const judged = done.judgment.seatId;
        const passed: JudgmentDone = { ...done, acted: [...(done.acted ?? []), abilityKey(owner)] };
        return [
          choiceOf(state, owner, {
            seatId: judged,
            verb: 'use',
            clock: 'quick',
            options: [
              { id: 'use', shows: { kind: 'use' }, effects: [used(owner, 'used', judged), draw(owner.seatId, 1), passed] },
              { id: 'decline', shows: { kind: 'decline' }, effects: [passed] },
            ],
          }),
        ];
      },
    }),
  ],
};

// 'heal' for a spade (as the judged seat's suits count), else 'nothing'.
export const violentTyrantOutcome = (state: GameState, seatId: string, judged: CardInstance, registry: ContentRegistry): 'heal' | 'nothing' =>
  suitOf(state, seatId, judged, registry) === 'spade' ? 'heal' : 'nothing';

// Violent Tyrant (Lord skill, may): when another living seat deals damage to a player, that seat may let Dong
// Zhuo flip a Judgment card; a spade heals him 1 HP. Chain damage counts; his own damage and damage with no source do not.
export const violentTyrant: SkillDefinition = {
  id: 'violent-tyrant',
  lord: true,
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => {
        const source = event.damage.source;
        return !!source && source.kind === 'seat' && source.seatId !== owner.seatId && isLiving(state, source.seatId) && isLiving(state, owner.seatId) && event.damage.amount > 0;
      },
      effect: (state, event, owner) => {
        const dealer = (event.damage.source as { seatId: string }).seatId;
        return [
          choiceOf(state, owner, {
            seatId: dealer,
            verb: 'use',
            clock: 'quick',
            options: [
              { id: 'use', shows: { kind: 'use' }, effects: [{ kind: 'JudgeEffect', seatId: owner.seatId, reader: { kind: 'skill', owner } }] },
              { id: 'decline', shows: { kind: 'decline' }, effects: [] },
            ],
          }),
        ];
      },
    }),
  ],
  // The judgment closes as usual; a spade heals Dong Zhuo.
  onJudged: (state, { owner, judged, done }, registry) =>
    violentTyrantOutcome(state, owner.seatId, judged, registry) === 'heal' ? [used(owner, 'healed'), heal(owner.seatId, 1), done] : [done],
};

// Accepts black Basic and Equipment hand cards (as the holder's suits count).
const blackBasicOrEquipment = (card: CardInstance, state: GameState, seatId: string, registry: ContentRegistry) =>
  colourFor(state, seatId, card, registry) === 'black' && ['basic', 'equipment'].includes(registry.cards.get(card.definitionId)?.category ?? '');

// Blockade: a black Basic or Equipment hand card may be used as Starvation, and
// reaches 1 further (counted while Xu Huang is revealed).
export const blockade: SkillDefinition = {
  id: 'blockade',
  modifiers: { rangeBonusFor: { starvation: 1 } },
  conversions: [{ id: 'blockade', as: 'starvation', cards: 1, accepts: blackBasicOrEquipment, when: 'play' }],
};

// The cards of a seat's hand, equipment and Judgment slot.
const everyCardOf = (state: GameState, seat: { hand: { zoneId: string }; equipped: { zoneId: string }; judgment: { zoneId: string } }) =>
  [seat.hand, seat.equipped, seat.judgment].flatMap(({ zoneId }) => state.zones.find((z) => z.id === zoneId)?.cards ?? []);

// Unnatural Death (may): when another seat dies, take all its hand, equipment
// and Judgment cards instead of letting them be discarded. Asked in front of
// the mode's discard of the dead seat's hand; Use takes the three zones, so
// the discards that follow find nothing, and Don't lets the discard go on.
export const unnaturalDeath: SkillDefinition = {
  id: 'unnatural-death',
  triggers: [
    on<DiscardZone>('before:DiscardZoneEffect', {
      condition: (state, effect, owner) => {
        if (!isLiving(state, owner.seatId) || (effect.acted ?? []).includes(abilityKey(owner))) return false;
        const dead = state.seats.find((s) => s.eliminated && s.hand.zoneId === effect.zoneId);
        return !!dead && dead.id !== owner.seatId && everyCardOf(state, dead).length > 0;
      },
      effect: (state, effect, owner) => {
        const dead = state.seats.find((s) => s.hand.zoneId === effect.zoneId)!;
        const passed: DiscardZone = { ...effect, acted: [...(effect.acted ?? []), abilityKey(owner)] };
        const take: Effect[] = everyCardOf(state, dead).map((c) => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId: handZoneId(state, owner.seatId) }));
        return [ask(owner, [used(owner, 'took-cards', dead.id), ...take], [passed], dead.id)];
      },
    }),
  ],
};

// Exile (may): after you take damage, choose another living seat: it turns
// over (face up if it was down) and draws as many cards as you are now missing
// HP. Once per damage event.
export const exile: SkillDefinition = {
  id: 'exile',
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) =>
        event.damage.target.kind === 'seat' && event.damage.target.seatId === owner.seatId && event.damage.amount > 0 && isLiving(state, owner.seatId) && otherLivingSeatIds(state, owner.seatId).length > 0,
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'pick')])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    if (!isLiving(state, owner.seatId)) return [];
    const missing = missingHp(state, owner.seatId);
    const turnOver = (id: string): Effect =>
      state.seats.find((s) => s.id === id)?.faceDown ? { kind: 'TurnFaceUpEffect', seatId: id } : { kind: 'TurnFaceDownEffect', seatId: id };
    return [
      choiceOf(state, owner, {
        verb: 'pick',
        options: seatOptions(otherLivingSeatIds(state, owner.seatId), (id) => [used(owner, 'exiled', id), turnOver(id), ...(missing > 0 ? [draw(id, missing)] : [])]),
      }),
    ];
  },
};

// Culprit (compulsory): Barbarians skips you, and the damage another seat's
// Barbarians deals counts as yours.
export const culprit: SkillDefinition = {
  id: 'culprit',
  compulsory: true,
  modifiers: { untargetableBy: ['barbarians'] },
  triggers: [
    on<DamageStep>('before:DamageEffect', {
      // Once per damage (`acted`): an ask later in the chain sends the damage back through here.
      condition: (state, { damage, acted }, owner) =>
        !(acted ?? []).includes(abilityKey(owner)) &&
        damage.cause?.card?.as === 'barbarians' &&
        damage.source?.kind === 'seat' &&
        damage.source.seatId !== owner.seatId &&
        isLiving(state, owner.seatId),
      effect: (_state, step, owner) => [
        { ...step, damage: { ...step.damage, source: { kind: 'seat', seatId: owner.seatId } }, acted: [...(step.acted ?? []), abilityKey(owner)] },
        used(owner, 'culprit', (step.damage.target as { seatId: string }).seatId),
      ],
    }),
    // Barbarians skips him, but a hidden Meng Huo was already a target when it
    // was played: once he reveals, the damage aimed at him is cancelled.
    on<DamageStep>('before:DamageEffect', {
      condition: (state, { damage }, owner) =>
        damage.cause?.card?.as === 'barbarians' && damage.target.kind === 'seat' && damage.target.seatId === owner.seatId && isLiving(state, owner.seatId),
      effect: (_state, _step, owner) => [used(owner, 'culprit', owner.seatId)],
    }),
  ],
};

// Resurgence (may): in your Draw Phase, if hurt, instead of drawing reveal as
// many cards as you miss HP. Each heart recovers 1 HP and is discarded; the
// rest go to your hand.
export const resurgence: SkillDefinition = {
  id: 'resurgence',
  triggers: [
    atDrawPhase({
      condition: (state, draw, owner) => draw.count > 0 && isHurt(state, owner.seatId),
      use: (state, _passed, owner) => [{ kind: 'RevealToProcessingEffect', count: missingHp(state, owner.seatId) }, skillStep(owner, 'sort')],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const processing = requireZoneOfKind(state.zones, 'processing');
    const turnedUp = [...state.log].reverse().find((e): e is CardsTurnedUpEvent => e.kind === 'CardsTurnedUpEvent');
    const here = new Set(processing.cards.map((c) => c.instanceId));
    const revealed = (turnedUp?.cards ?? []).filter((c) => here.has(c.instanceId));
    const hearts = revealed.filter((c) => c.suit === 'heart');
    const rest = revealed.filter((c) => c.suit !== 'heart');
    return [
      used(owner, 'revealed'),
      ...hearts.map(() => heal(owner.seatId, 1)),
      ...discardMoves(state, hearts.map((c) => c.instanceId)),
      ...rest.map((c): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId: handZoneId(state, owner.seatId), onlyFrom: processing.id })),
    ];
  },
};

// Giant Elephant (compulsory): another seat's Barbarians skips you; once it has
// finished resolving, you take it into your hand (if it still lies discarded).
export const giantElephant: SkillDefinition = {
  id: 'giant-elephant',
  compulsory: true,
  modifiers: { untargetableBy: ['barbarians'] },
  triggers: [
    on<ToolResolved>('before:ToolResolvedEffect', {
      condition: (state, effect, owner) => {
        const discard = requireZoneOfKind(state.zones, 'discardPile');
        return (
          effect.tool.as === 'barbarians' &&
          effect.seatId !== owner.seatId &&
          isLiving(state, owner.seatId) &&
          effect.tool.physical.some((c) => discard.cards.some((d) => d.instanceId === c.instanceId))
        );
      },
      effect: (state, effect, owner) => {
        const discard = requireZoneOfKind(state.zones, 'discardPile');
        const moves = effect.tool.physical.map((c): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId: handZoneId(state, owner.seatId), onlyFrom: discard.id }));
        // The first effect stands in for the marker; the log line follows.
        return [...moves, used(owner, 'took-card')];
      },
    }),
  ],
};

// Intense Edge (may): when your Sha damages another seat, compete with it; on a
// win take one of its cards (a hidden hand card, or a worn or Judgment card).
// With `requireTarget` (Kingdom Wars), the damaged seat must be one the Slash was aimed at.
export const makeIntenseEdge = (requireTarget = false): SkillDefinition => ({
  id: 'intense-edge',
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => {
        const { source, target, amount, cause } = event.damage;
        return (
          source?.kind === 'seat' && source.seatId === owner.seatId &&
          target.kind === 'seat' && target.seatId !== owner.seatId &&
          amount > 0 && isShaDamage(event.damage) &&
          (!requireTarget || cause?.aimedAt === target.seatId) &&
          isLiving(state, owner.seatId) && isLiving(state, target.seatId) &&
          handOf(state, owner.seatId).length > 0 && handOf(state, target.seatId).length > 0
        );
      },
      effect: (_state, event, owner) => {
        const target = (event.damage.target as { seatId: string }).seatId;
        return [ask(owner, [skillStep(owner, 'start', { target })], [], target)];
      },
    }),
  ],
  onStep: (state, step, registry) => {
    const competing = competeStep(state, step, registry);
    if (competing) return competing;
    const { owner } = step;
    const target = step.data?.['target'] as string;
    if (step.step === 'start') return competeStart(state, owner, target, 'result');
    // 'result'
    if (!step.data?.['won'] || !isLiving(state, target) || !isLiving(state, owner.seatId)) return [];
    const options = seatCardOptions(state, target, handZoneId(state, owner.seatId));
    return options.length > 0 ? [choiceOf(state, owner, { verb: 'take', targetSeatId: target, options })] : [];
  },
});
export const intenseEdge: SkillDefinition = makeIntenseEdge();

// Brave Spirit (may): at the start of your Start Phase, if damaged (X = missing
// HP), pick any other seat, then choose: it draws X then discards
// 1, or draws 1 then discards X (the picked seat chooses which cards to discard).
export const braveSpirit: SkillDefinition = {
  id: 'brave-spirit',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Start' && event.seatId === owner.seatId && isHurt(state, owner.seatId),
      effect: (_state, _event, owner) => [ask(owner, [skillStep(owner, 'pick')])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    if (step.step === 'pick') {
      const x = missingHp(state, owner.seatId);
      if (x < 1 || !isLiving(state, owner.seatId)) return [];
      const seats = otherLivingSeatIds(state, owner.seatId);
      if (seats.length === 0) return [];
      return [choiceOf(state, owner, { verb: 'pick', options: seatOptions(seats, (id) => [skillStep(owner, 'forced', { target: id, x })]) })];
    }
    if (step.step === 'discarded') return discardMoves(state, picked(step));
    const target = step.data?.['target'] as string;
    if (!isLiving(state, target)) return [];
    if (step.step === 'forced') {
      const x = step.data?.['x'] as number;
      return [
        choiceOf(state, owner, {
          verb: 'pick',
          targetSeatId: target,
          options: [
            { id: 'draw-x', shows: { kind: 'label', text: `Draw ${x}, Then Discard 1` }, effects: [used(owner, 'drew', target), draw(target, x), skillStep(owner, 'discard', { target, n: 1 })] },
            { id: 'draw-1', shows: { kind: 'label', text: `Draw 1, Then Discard ${x}` }, effects: [used(owner, 'drew', target), draw(target, 1), skillStep(owner, 'discard', { target, n: x })] },
          ],
        }),
      ];
    }
    if (step.step === 'discard') {
      const hand = handOf(state, target);
      const n = Math.min(step.data?.['n'] as number, hand.length);
      if (n === 0) return [];
      return [
        selectionOf(state, owner, {
          seatId: target, of: 'cards', eligibleIds: hand.map((c) => c.instanceId), min: n, max: n, targetSeatId: owner.seatId,
          then: { kind: 'skill-step', step: skillStep(owner, 'discarded') },
        }),
      ];
    }
    return [];
  },
};

// Charity (may): in your Draw Phase draw 2 more. Then, holding more than 5 hand
// cards, give half of them (rounded down) to the other seat with the fewest
// hand cards (you choose among a tie).
export const charity: SkillDefinition = {
  id: 'charity',
  triggers: [
    atDrawPhase({
      condition: (_state, draw) => draw.count > 0,
      use: (_state, passed, owner) => [{ ...passed, count: passed.count + 2 }, skillStep(owner, 'give')],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    if (!isLiving(state, owner.seatId)) return [];
    const others = otherLivingSeatIds(state, owner.seatId);
    if (step.step === 'give') {
      const hand = handOf(state, owner.seatId);
      if (hand.length <= 5 || others.length === 0) return [];
      const half = Math.floor(hand.length / 2);
      return [selectionOf(state, owner, { of: 'cards', eligibleIds: hand.map((c) => c.instanceId), min: half, max: half, then: { kind: 'skill-step', step: skillStep(owner, 'to') } })];
    }
    // 'to'
    const cards = picked(step);
    const fewest = Math.min(...others.map((id) => handOf(state, id).length));
    const tied = others.filter((id) => handOf(state, id).length === fewest);
    const moves = (id: string): Effect[] => cards.map((cardInstanceId) => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId: handZoneId(state, id) }));
    if (tied.length === 1) return [used(owner, 'gave', tied[0]), ...moves(tied[0])];
    return [choiceOf(state, owner, { verb: 'give', options: seatOptions(tied, moves) })];
  },
};

// Cards a seat holds in hand and worn.
const cardCount = (state: GameState, seatId: string) => ownCards(state, seatId, true).length;

// The seats Lu Su can pair with `first`: other living seats (not him, not
// `first`) whose hand size differs, at a difference he can pay in cards.
const alliancePartners = (state: GameState, luSu: string, first: string) =>
  otherLivingSeatIds(state, luSu).filter((id) => {
    const cost = Math.abs(handOf(state, first).length - handOf(state, id).length);
    return id !== first && cost > 0 && cost <= cardCount(state, luSu);
  });

// Undoes the use that starting Alliance counted; the reveal and the log stay.
const refundUse = (owner: GeneralOwner): Effect => ({ kind: 'IncrementEffect', scope: 'turn', key: abilityUseKey(owner), by: -1 });

// Alliance (active, once per turn): choose two other seats with different hand
// sizes; discard as many cards as the difference; they swap hands.
export const alliance: SkillDefinition = {
  id: 'alliance',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => otherLivingSeatIds(state, seatId).some((id) => alliancePartners(state, seatId, id).length > 0),
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, {
        of: 'seats',
        eligibleIds: otherLivingSeatIds(state, seatId).filter((id) => alliancePartners(state, seatId, id).length > 0),
        min: 1, max: 1,
        then: { kind: 'skill-step', step: skillStep(owner, 'second') },
        onCancel: [],
      }),
    ],
  },
  onStep: (state, step) => {
    const { owner } = step;
    if (step.step === 'second') {
      const first = picked(step)[0];
      const options = [
        ...seatOptions(alliancePartners(state, owner.seatId, first), (second) => [skillStep(owner, 'pay', { first, second })]),
        { id: 'cancel', shows: { kind: 'label' as const, text: 'Cancel' }, effects: [refundUse(owner)] },
      ];
      return [choiceOf(state, owner, { verb: 'pick', targetSeatId: first, options })];
    }
    const first = step.data?.['first'] as string;
    const second = step.data?.['second'] as string;
    if (!isLiving(state, first) || !isLiving(state, second) || !isLiving(state, owner.seatId)) return [];
    if (step.step === 'pay') {
      const cost = Math.abs(handOf(state, first).length - handOf(state, second).length);
      if (cost === 0) return [];
      return [
        selectionOf(state, owner, {
          of: 'cards', eligibleIds: ownCards(state, owner.seatId, true).map((c) => c.instanceId), min: cost, max: cost,
          then: { kind: 'skill-step', step: skillStep(owner, 'swap', { first, second }) },
          onCancel: [refundUse(owner)],
        }),
      ];
    }
    // 'swap'
    const toSecond = handOf(state, first).map((c): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId: handZoneId(state, second) }));
    const toFirst = handOf(state, second).map((c): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId: handZoneId(state, first) }));
    return [...discardMoves(state, picked(step)), used(owner, 'swap-first', first), used(owner, 'swapped', second), ...toSecond, ...toFirst];
  },
};

// Accepts spade hand cards (as the holder's suits count).
const spade = (card: CardInstance, state: GameState, seatId: string, registry: ContentRegistry) => suitOf(state, seatId, card, registry) === 'spade';

// Wine: a spade hand card may be used as Wine, in the Play Phase or to rescue yourself.
export const wine: SkillDefinition = { id: 'wine', conversions: [{ id: 'wine', as: 'wine', cards: 1, accepts: spade, when: 'both' }] };

// Garden of Lust (compulsory): a Sha between you and a female seat needs two
// Shan (read by the Sha's steps).
export const gardenOfLust: SkillDefinition = { id: 'garden-of-lust', compulsory: true, modifiers: { doubleAnswersWithFemale: true } };

// Collapse's price, which its owner chooses: 1 HP, or 1 of his max HP.
const collapsePrice = (state: GameState, owner: GeneralOwner): Effect =>
  choiceOf(state, owner, {
    verb: 'pick',
    options: [
      { id: 'lose-hp', shows: { kind: 'label', text: 'Lose 1 HP' }, effects: [used(owner, 'collapsed'), { kind: 'LoseHpEffect', seatId: owner.seatId, amount: 1, abilityId: owner.skillId }] },
      { id: 'reduce-max-hp', shows: { kind: 'label', text: 'Reduce Max HP by 1' }, effects: [used(owner, 'collapsed-max'), { kind: 'ReduceMaxHpEffect', seatId: owner.seatId, amount: 1 }] },
    ],
  });

// Collapse (compulsory): in your End Phase, while `due` holds, lose 1 HP or reduce your max HP by 1.
// `rechecks` (Kingdom Wars): the price waits as a step and `due` is read again when its turn comes, as his reveal or another
// skill of the same moment may have changed somebody's HP.
export function makeCollapse(id: string, due: (state: GameState, seatId: string) => boolean, { rechecks = false } = {}): SkillDefinition {
  return {
    id,
    compulsory: true,
    triggers: [
      on<PhaseChangedEvent>('after:PhaseChangedEvent', {
        condition: (state, event, owner) => event.phase === 'End' && event.seatId === owner.seatId && isLiving(state, owner.seatId) && due(state, owner.seatId),
        effect: (state, _event, owner) => [rechecks ? skillStep(owner, 'price') : collapsePrice(state, owner)],
      }),
    ],
    ...(rechecks ? { onStep: (state: GameState, { owner }: SkillStep) => (isLiving(state, owner.seatId) && due(state, owner.seatId) ? [collapsePrice(state, owner)] : []) } : {}),
  };
}

// Identity's: with strictly more HP than every other living seat.
export const collapse = makeCollapse('collapse', (state, seatId) => {
  const others = otherLivingSeatIds(state, seatId);
  return others.length > 0 && others.every((id) => hpOf(state, id) < hpOf(state, seatId));
});

// Complete Kill (compulsory): in your turn only you and the dying seat can use
// Peach. Guozhan's dying round reads this when it lists who is asked.
export const completeKill: SkillDefinition = { id: 'complete-kill', compulsory: true, modifiers: { peachOnlyOwnerAndDying: true } };

// The colour `card` is used as by `userSeatId` (Beauty included), as the seat lists read it.
const usedColour = (state: GameState, userSeatId: string, card: UsedCard, registry: ContentRegistry) => {
  const first = card.physical[0];
  return first ? colourFor(state, userSeatId, first, registry) : card.colour;
};
const isBlackTool = (state: GameState, card: UsedCard, userSeatId: string, registry: ContentRegistry) =>
  registry.cards.get(card.as)?.category === 'tool' && usedColour(state, userSeatId, card, registry) === 'black';

// Curtain (compulsory): black Tools can't target you. The modifier keeps them
// off the seat lists; this trigger cancels any that still name you (an area
// Tool, a conversion). Your own delayed Tools, judged on you, are not "aimed".
// `cancels` (Kingdom Wars, Behind the Curtain): no modifier; they can target you and are cancelled for you
// instead (used, but with no effect on you; a delayed one is not placed).
export function makeCurtain(cancels: boolean): SkillDefinition {
  if (cancels) return { id: 'curtain', compulsory: true, triggers: cancelsCardsOnOwner((state, card, userSeatId, _owner, registry) => isBlackTool(state, card, userSeatId, registry)) };
  return {
    id: 'curtain',
    compulsory: true,
    modifiers: { untargetableByBlackTools: true },
    triggers: [
      on<ToolOnTarget>('before:ToolOnTargetEffect', {
        condition: (state, effect, owner, registry) =>
          effect.target.kind === 'seat' && effect.target.seatId === owner.seatId && effect.userSeatId !== owner.seatId && usedColour(state, effect.userSeatId, effect.tool, registry) === 'black',
        effect: () => [],
      }),
    ],
  };
}
export const curtain = makeCurtain(false);

// The seat mark that records Upheaval's one use.
const UPHEAVAL_MARK = 'upheaval-used';

// Other living seats within `seatId`'s attack range that a Sha may target.
const shaReach = (state: GameState, seatId: string, registry: ContentRegistry) =>
  otherLivingSeatIds(state, seatId).filter((id) => inAttackRange(state, seatId, id, registry) && !untargetableBy(state, id, 'sha', registry));

// The other living seats a Sha may target that are at the least distance from `seatId` (among those); attack range is ignored.
export const nearestShaTargets = (state: GameState, seatId: string, registry: ContentRegistry): string[] => {
  const targets = otherLivingSeatIds(state, seatId).filter((id) => !untargetableBy(state, id, 'sha', registry));
  const least = Math.min(...targets.map((id) => seatDistance(state, seatId, id, registry)));
  return targets.filter((id) => seatDistance(state, seatId, id, registry) === least);
};

// Upheaval (active, Play Phase, once per game): every other living seat, in turn
// order, picks a seat in its attack range and plays a Sha at it, or loses 1 HP.
// Kingdom Wars Descend into Chaos (`nearestOnly`): the pick is among the nearest seats instead, ignoring range.
export const makeUpheaval = (nearestOnly: boolean): SkillDefinition => ({
  id: 'upheaval',
  limited: true,
  active: {
    canUse: (state, { seatId }) =>
      isLiving(state, seatId) && !state.seats.find((s) => s.id === seatId)?.marks?.[UPHEAVAL_MARK] && otherLivingSeatIds(state, seatId).length > 0,
    start: (state, { seatId, owner }) => [
      { kind: 'IncrementEffect', scope: 'seat', seatId, key: UPHEAVAL_MARK, by: 1 },
      skillStep(owner, 'next', { left: otherLivingSeatIds(state, seatId) }),
    ],
  },
  onStep: (state, step, registry) => {
    const { owner } = step;
    const left = ((step.data?.['left'] as string[] | undefined) ?? []).filter((id) => isLiving(state, id));
    const loseHp = (seatId: string, rest: string[]): Effect[] => [
      { kind: 'LoseHpEffect', seatId, amount: 1, abilityId: owner.skillId },
      skillStep(owner, 'next', { left: rest }),
    ];
    if (step.step === 'next') {
      const [seatId, ...rest] = left;
      if (!seatId) return [];
      const reach = nearestOnly ? nearestShaTargets(state, seatId, registry) : shaReach(state, seatId, registry);
      if (reach.length === 0) return loseHp(seatId, rest);
      return [
        choiceOf(state, owner, {
          verb: 'pick',
          seatId,
          options: [
            ...seatOptions(reach, (victim) => [skillStep(owner, 'ask', { seatId, victim, left: rest })]),
            { id: 'pass', shows: { kind: 'label', text: 'Pass (Lose 1 HP)' }, effects: loseHp(seatId, rest) },
          ],
        }),
      ];
    }
    const seatId = step.data?.['seatId'] as string;
    if (step.step === 'penalty') return isLiving(state, seatId) ? loseHp(seatId, left) : [skillStep(owner, 'next', { left })];
    if (step.step === 'ask') {
      const victim = step.data?.['victim'] as string;
      if (!isLiving(state, seatId)) return [skillStep(owner, 'next', { left })];
      return [
        {
          kind: 'OpenResponseEffect',
          pendingResponse: {
            id: `upheaval-${seatId}-${state.log.length}`,
            respondingSeatId: seatId,
            allowedActionKinds: ['RespondAction', 'PassAction'],
            allowedCardIds: ['sha'],
            reason: { kind: 'ability', owner, abilityId: owner.skillId, targetSeatId: victim },
            // No Sha: the seat loses 1 HP, then the next seat is asked.
            context: { effect: skillStep(owner, 'penalty', { seatId, left }) },
            sourceSkill: { owner, step: 'sha', data: { victim, left } },
          },
        },
      ];
    }
    // 'sha': the seat answered with a Sha (a real card or a conversion's).
    const answeredBy = step.data?.['answeredBy'] as string;
    const card = step.data?.['answeredCard'] as UsedCard;
    const victim = step.data?.['victim'] as string;
    const sha: Effect[] = isLiving(state, answeredBy) && isLiving(state, victim) ? shaAt(state, registry, card, answeredBy, [{ kind: 'seat', seatId: victim }]) : [];
    return [...sha, skillStep(owner, 'next', { left })];
  },
});

export const upheaval: SkillDefinition = makeUpheaval(false);

// ── God Cao Cao: Tribute, Flying Shadow ─────────────────────────────────────

const damagedSeat = (event: DamageDealtEvent) => (event.damage.target.kind === 'seat' ? event.damage.target.seatId : null);

// Tribute (may): for each unit of damage you take, you may take one card from each other seat that has any, in seat order
// from you (a hand card at random, or a worn or Judgment card you pick), then turn your seat face down, or face up if it is.
export const tribute: SkillDefinition = {
  id: 'tribute',
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => damagedSeat(event) === owner.seatId && event.damage.amount > 0 && isLiving(state, owner.seatId),
      effect: (_state, event, owner) => Array.from({ length: event.damage.amount }, () => ask(owner, [skillStep(owner, 'take')])),
    }),
  ],
  // One step per seat: `queue` holds the seats still to take from (absent: all the other living seats, in order).
  onStep: (state, step) => {
    const { owner } = step;
    const queue = (step.data?.['queue'] as string[] | undefined) ?? livingSeatOrderFrom(state, owner.seatId).filter((id) => id !== owner.seatId);
    const turn = (): Effect[] => [{ kind: state.seats.find((s) => s.id === owner.seatId)?.faceDown ? 'TurnFaceUpEffect' : 'TurnFaceDownEffect', seatId: owner.seatId }];
    return cardFromEach(state, step, queue, { verb: 'take', judgment: true }) ?? [used(owner, 'turned'), ...turn()];
  },
};

// Flying Shadow (compulsory): the other seats' distance to you is 1 more, as a defensive horse gives.
export const flyingShadow: SkillDefinition = { id: 'flying-shadow', compulsory: true, modifiers: { distanceToMe: 1 } };

// ── God Lu Bu: Violence, No Planning, Unprecedented, Divine Anger ────────────

const RAGE = 'rage';
const rageOf = (state: GameState, seatId: string) => state.seats.find((s) => s.id === seatId)?.marks?.[RAGE] ?? 0;
const addRage = (seatId: string, by: number): Effect => ({ kind: 'IncrementEffect', scope: 'seat', seatId, key: RAGE, by });
const UNPRECEDENTED = (seatId: string) => `unprecedented:${seatId}`;

// Violence (compulsory): 2 Rage Tokens as the game begins (the first Start Phase), and 1 more for each unit of damage you deal or take.
export const violence: SkillDefinition = {
  id: 'violence',
  compulsory: true,
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => event.phase === 'Start' && isLiving(state, owner.seatId) && !state.seats.find((s) => s.id === owner.seatId)?.marks?.['rage-started'],
      effect: (_state, _event, owner) => [{ kind: 'IncrementEffect', scope: 'seat', seatId: owner.seatId, key: 'rage-started', by: 1 }, addRage(owner.seatId, 2), used(owner, 'rage')],
    }),
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => {
        const dealt = event.damage.source?.kind === 'seat' && event.damage.source.seatId === owner.seatId;
        const taken = event.damage.target.kind === 'seat' && event.damage.target.seatId === owner.seatId;
        return event.damage.amount > 0 && (dealt || taken) && isLiving(state, owner.seatId);
      },
      effect: (_state, event, owner) => {
        const dealt = event.damage.source?.kind === 'seat' && event.damage.source.seatId === owner.seatId ? 1 : 0;
        const taken = event.damage.target.kind === 'seat' && event.damage.target.seatId === owner.seatId ? 1 : 0;
        return [addRage(owner.seatId, event.damage.amount * (dealt + taken))];
      },
    }),
  ],
};

// No Planning (compulsory): when you use a non-delayed Tool, discard 1 Rage Token or lose 1 HP (with no token, the HP).
export const noPlanning: SkillDefinition = {
  id: 'no-planning',
  compulsory: true,
  triggers: [
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (state, event, owner, registry) => {
        const definition = registry.cards.get(event.card.as);
        return event.seatId === owner.seatId && definition?.category === 'tool' && !definition.delayed && !isRecast(event) && isLiving(state, owner.seatId);
      },
      effect: (state, _event, owner) => {
        const lose: Effect = { kind: 'LoseHpEffect', seatId: owner.seatId, amount: 1, abilityId: owner.skillId };
        if (rageOf(state, owner.seatId) === 0) return [lose];
        return [
          choiceOf(state, owner, {
            verb: 'pick',
            options: [
              { id: 'discard', shows: { kind: 'label', text: 'Discard a Rage Token' }, effects: [used(owner, 'paid'), addRage(owner.seatId, -1)] },
              { id: 'lose', shows: { kind: 'label', text: 'Lose 1 HP' }, effects: [lose] },
            ],
          }),
        ];
      },
    }),
  ],
};

// Unprecedented (active, any number of times): spend 2 Rage Tokens and choose a seat: its Armor has no effect for the rest of the
// turn, and you have Matchless until it ends.
export const unprecedented: SkillDefinition = {
  id: 'unprecedented',
  modifiers: { doubleAnswersWhen: (state, seatId) => !!state.turn.flags?.[UNPRECEDENTED(seatId)] },
  active: {
    canUse: (state, { seatId }) => rageOf(state, seatId) >= 2 && otherLivingSeatIds(state, seatId).length > 0,
    start: (state, { seatId, owner }) => [
      selectionOf(state, owner, { of: 'seats', eligibleIds: otherLivingSeatIds(state, seatId), min: 1, max: 1, then: { kind: 'skill-step', step: skillStep(owner, 'go') }, onCancel: [] }),
    ],
  },
  onStep: (_state, step) => {
    const { owner } = step;
    const target = picked(step)[0];
    if (!target) return [];
    return [used(owner, 'unleashed', target), addRage(owner.seatId, -2), { kind: 'SetTurnFlagEffect', flag: ARMOR_OFF(target) }, { kind: 'SetTurnFlagEffect', flag: UNPRECEDENTED(owner.seatId) }];
  },
};

// Divine Anger (active, once per turn): discard 6 Rage Tokens. In seat order, each other seat takes 1 damage, loses all its equipment and
// discards 4 hand cards (all it has if fewer); then you turn your seat over.
export const divineAnger: SkillDefinition = {
  id: 'divine-anger',
  active: {
    usesPerTurn: 1,
    canUse: (state, { seatId }) => rageOf(state, seatId) >= 6 && otherLivingSeatIds(state, seatId).length > 0,
    start: (_state, { owner }) => [addRage(owner.seatId, -6), skillStep(owner, 'blast')],
  },
  onStep: (state, step) => {
    const { owner } = step;
    const data = step.data ?? {};
    const queue = (data['queue'] as string[] | undefined) ?? otherLivingSeatIds(state, owner.seatId);
    const finish = (): Effect[] => [{ kind: state.seats.find((s) => s.id === owner.seatId)?.faceDown ? 'TurnFaceUpEffect' : 'TurnFaceDownEffect', seatId: owner.seatId }];
    if (step.step === 'strip') {
      const target = data['target'] as string;
      const rest = (data['queue'] as string[]) ?? [];
      const next = skillStep(owner, 'blast', { queue: rest });
      if (!isLiving(state, target)) return [next];
      const hand = handOf(state, target);
      const equipDiscard: Effect = { kind: 'DiscardZoneEffect', zoneId: equipZoneId(state, target) };
      if (hand.length <= 4) return [equipDiscard, ...discardMoves(state, hand.map((c) => c.instanceId)), next];
      return [equipDiscard, selectionOf(state, owner, { seatId: target, of: 'cards', eligibleIds: hand.map((c) => c.instanceId), min: 4, max: 4, then: { kind: 'skill-step', step: skillStep(owner, 'discarded', { queue: rest }) } })];
    }
    if (step.step === 'discarded') return [...discardMoves(state, picked(step)), skillStep(owner, 'blast', { queue: (data['queue'] as string[]) ?? [] })];
    const [target, ...rest] = queue;
    if (target === undefined) return [used(owner, 'blasted'), ...finish()];
    if (!isLiving(state, target)) return [skillStep(owner, 'blast', { queue: rest })];
    return [skillDamage(owner, target, 1), skillStep(owner, 'strip', { target, queue: rest })];
  },
};

export const FOREST_GENERALS: GeneralSkillSet[] = [
  { id: 'xu-huang', skills: [blockade] },
  { id: 'cao-pi', skills: [unnaturalDeath, exile, exaltation] },
  { id: 'meng-huo', skills: [culprit, resurgence] },
  { id: 'zhu-rong', skills: [giantElephant, intenseEdge] },
  { id: 'sun-jian', skills: [braveSpirit] },
  { id: 'lu-su', skills: [charity, alliance] },
  { id: 'dong-zhuo', skills: [wine, gardenOfLust, collapse, violentTyrant] },
  { id: 'jia-xu', skills: [completeKill, upheaval, curtain] },
  { id: 'god-cao-cao', skills: [tribute, flyingShadow] },
  { id: 'god-lu-bu', skills: [violence, noPlanning, unprecedented, divineAnger] },
];
