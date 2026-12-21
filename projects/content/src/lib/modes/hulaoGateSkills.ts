import type { CardInstance, ContentRegistry, Effect, GameState, PhaseChangedEvent, SkillDefinition } from 'engine';
import { handOf } from '../shared/queries';
import { suitOf } from '../shared/suits';
import { abilityKey } from '../shared/steps';
import { recastEffects } from '../cards/chains';
import { ask, choiceOf, discardMoves, isLiving, on, selectionOf, skillStep, used } from '../shared/skills';

// Hulao Gate's mode skills (spec rules 11 and 15). No General prints them: the mode grants them (Lü Bu's second
// form gains Asura, Divine Wrath and Divine Halberd; each Ally gains Reforge at its General choice), and the
// registry's `skills` holds them. Lü Bu's Matchless and Horsemanship are the existing `matchless` and
// `horsemanship`, found by id through Lü Bu's General.
//
// Asura: "During your Prepare Phase, you may discard a hand card to discard a delayed Tool card of the same suit
// from your judgment area."
//   | Axis           | Value                                         | Code pattern                                   | Example        | Status |
//   | Activation     | Trigger                                       | on('after:PhaseChangedEvent'), phase Start     | Soar           | read: "During your Prepare Phase" |
//   | Frequency      | Once per Prepare Phase                        | One ask per Prepare Phase                      | Soar           | read (Rule details) |
//   | Obligation     | Optional                                      | ask                                            | Soar           | read: "you may" |
//   | Target         | Card: a judgment card of the same suit        | choiceOf with card options                     | Soar           | read: "of the same suit from your judgment area" |
//   | Cards involved | Cost 1 hand card; 1 judgment card moved       | selectionOf cards + discardMoves               | Soar           | read: "discard a hand card" |
//   | Effect         | Other: discard                                | discardMoves                                   | Soar           | read |
//   | Compete        | None                                          | -                                              | -              | read |
//   | Treat as       | None                                          | -                                              | -              | read |
//   | Phase          | Prepare, asked at its end                     | Start-phase ask after the other Start effects  | Soar           | read (Rule details: the Judgment Phase judges on entry) |
//
// Divine Wrath (compulsory): "In your Draw Phase you draw 2 extra cards (4 in all). Your hand limit is raised by 2."
//   | Axis           | Value                                         | Code pattern                                   | Example        | Status |
//   | Activation     | Trigger (draw) and passive (hand limit)       | on('before:DrawPhaseEffect'); modifiers        | Impasse        | read |
//   | Frequency      | Each Draw Phase                               | DrawPhaseEffect `acted`                        | Impasse        | read |
//   | Obligation     | Compulsory                                    | compulsory: true                               | Impasse        | read: "(locked)" |
//   | Target         | None                                          | -                                              | -              | read |
//   | Cards involved | None                                          | -                                              | -              | read |
//   | Effect         | Draw +2; hand limit +2                        | DrawPhaseEffect count + 2; handLimitBonus      | Impasse        | read |
//   | Compete        | None                                          | -                                              | -              | read |
//   | Treat as       | None                                          | -                                              | -              | read |
//   | Phase          | Draw; Discard (the limit)                     | -                                              | Impasse        | read |
//
// Divine Halberd: "While you have no weapon equipped, your Sha can target up to 3 players."
//   | Axis           | Value                                         | Code pattern                                   | Example        | Status |
//   | Activation     | Passive                                       | modifiers                                      | Sky Scorcher   | read: "While" |
//   | Frequency      | Each Sha                                      | -                                              | -              | read |
//   | Obligation     | Neither: a target limit, never asked          | modifiers (not marked compulsory: not locked)  | Sky Scorcher   | read: "can target" |
//   | Target         | Player: 1 to 3, each within Sha range         | modifiers.extraTargetsWhenUnarmed { sha: 2 }   | Sky Scorcher   | read: "up to 3 players" |
//   | Cards involved | Read: the equipment zone has no Weapon        | checked by the Sha's targetPick on declaring   | -              | read: "no weapon equipped" |
//   | Effect         | Other: more targets                           | -                                              | -              | read |
//   | Compete        | None                                          | -                                              | -              | read |
//   | Treat as       | None                                          | -                                              | -              | read |
//   | Phase          | Any (wherever its owner uses a Sha)           | -                                              | -              | read |
//
// Reforge (the Allies'): "In their Play Phase, Allies may reforge any Weapon card in hand: Put it in the discard
// pile and draw 1 card. This is the existing Recast."
//   | Axis           | Value                                         | Code pattern                                   | Example        | Status |
//   | Activation     | Ignition                                      | active                                         | Shackle        | read: "may reforge" |
//   | Frequency      | Any number of times                           | active with no per-turn mark                   | Shackle        | read (Rule details: "as Recast is") |
//   | Obligation     | Optional                                      | -                                              | -              | read: "may" |
//   | Target         | None                                          | -                                              | -              | read |
//   | Cards involved | Cost 1 Weapon from the hand                   | selectionOf cards + discardMoves               | Shackle        | read: "any Weapon card in hand" |
//   | Effect         | Draw 1                                        | recastEffects                                  | Shackle        | read: "draw 1 card" |
//   | Compete        | None                                          | -                                              | -              | read |
//   | Treat as       | None                                          | -                                              | -              | read |
//   | Phase          | Play                                          | active (offered in the Play Phase)             | Shackle        | read: "In their Play Phase" |
//
// Per-skill tables: display.ts ABILITY_HINTS, SELECTION_TEXT and CHOICE_PROMPT_TEXT (Asura, Reforge),
// MODE_SKILL_NAMES and MODE_SKILL_TEXTS (all four); the Vietnamese prose.json (draft). Bots come with the
// Hulao Gate bots.

type DrawPhaseStep = Extract<Effect, { kind: 'DrawPhaseEffect' }>;

// The cards in a seat's judgment area.
function judgmentOf(state: GameState, seatId: string): CardInstance[] {
  const zoneId = state.seats.find((s) => s.id === seatId)?.judgment.zoneId;
  return state.zones.find((z) => z.id === zoneId)?.cards ?? [];
}

// The hand cards that share a suit with a judgment card: the ones Asura may discard.
function asuraHandCards(state: GameState, seatId: string, registry: ContentRegistry): CardInstance[] {
  const suits = new Set(judgmentOf(state, seatId).map((c) => suitOf(state, seatId, c, registry)));
  return handOf(state, seatId).filter((c) => suits.has(suitOf(state, seatId, c, registry)));
}

// Asura (may): at the end of its owner's Prepare Phase (the Judgment Phase judges on entry, so the ask comes
// before it, as Soar's does), discard a hand card to discard a judgment card of the same suit. Offered only when
// such a pair exists; the 'offer' step checks it once the other Prepare Phase effects have resolved.
export const asura: SkillDefinition = {
  id: 'asura',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (_state, event, owner) => event.phase === 'Start' && event.seatId === owner.seatId,
      effect: (_state, _event, owner) => [skillStep(owner, 'offer')],
    }),
  ],
  onStep: (state, step, registry): Effect[] => {
    const { owner } = step;
    if (!isLiving(state, owner.seatId) || state.turn.ownerSeatId !== owner.seatId) return [];
    if (step.step === 'offer') {
      const eligible = asuraHandCards(state, owner.seatId, registry);
      if (eligible.length === 0) return [];
      const pay = selectionOf(state, owner, {
        of: 'cards',
        eligibleIds: eligible.map((c) => c.instanceId),
        min: 1,
        max: 1,
        then: { kind: 'skill-step', step: skillStep(owner, 'paid') },
        onCancel: [],
      });
      return [ask(owner, [pay])];
    }
    if (step.step === 'paid') {
      const paid = handOf(state, owner.seatId).find((c) => c.instanceId === ((step.data?.['picked'] as string[] | undefined) ?? [])[0]);
      if (!paid) return [];
      const suit = suitOf(state, owner.seatId, paid, registry);
      const options = judgmentOf(state, owner.seatId)
        .filter((card) => suitOf(state, owner.seatId, card, registry) === suit)
        .map((card) => ({
          id: card.instanceId,
          shows: { kind: 'card' as const, card },
          effects: [used(owner), ...discardMoves(state, [paid.instanceId]), ...discardMoves(state, [card.instanceId])],
        }));
      return options.length > 0 ? [choiceOf(state, owner, { verb: 'discard', options })] : [];
    }
    return [];
  },
};

// Cards Divine Wrath adds to its owner's Draw Phase, and to its hand limit.
const DIVINE_WRATH_BONUS = 2;

// Divine Wrath (compulsory): its owner's Draw Phase draws 2 more; its hand limit is 2 higher.
export const divineWrath: SkillDefinition = {
  id: 'divine-wrath',
  compulsory: true,
  modifiers: { handLimitBonus: () => DIVINE_WRATH_BONUS },
  triggers: [
    on<DrawPhaseStep>('before:DrawPhaseEffect', {
      condition: (state, draw, owner) => draw.seatId === owner.seatId && !(draw.acted ?? []).includes(abilityKey(owner)) && isLiving(state, owner.seatId),
      effect: (_state, draw, owner) => [used(owner), { ...draw, count: draw.count + DIVINE_WRATH_BONUS, acted: [...(draw.acted ?? []), abilityKey(owner)] }],
    }),
  ],
};

// Divine Halberd: with no Weapon equipped when the Sha is declared, the owner's Sha takes up to 2 more targets,
// each within range; each target resolves on its own (the Sha card's targetPick reads the modifier).
export const divineHalberd: SkillDefinition = {
  id: 'divine-halberd',
  modifiers: { extraTargetsWhenUnarmed: { sha: 2 } },
};

// The Weapon cards in a seat's hand.
const weaponsIn = (state: GameState, seatId: string, registry: ContentRegistry): CardInstance[] =>
  handOf(state, seatId).filter((c) => registry.cards.get(c.definitionId)?.equipSlot === 'weapon');

// Reforge (may, any number of times in the Play Phase): Recast a Weapon from the hand: it goes to the discard
// pile and its owner draws 1. Weapons are not `recastable` cards, so only this skill lets them be recast; like
// Shackle's recast, it is the skill's own discard, then the Recast draw.
export const allyReforge: SkillDefinition = {
  id: 'ally-reforge',
  active: {
    canUse: (state, { seatId }, registry) => weaponsIn(state, seatId, registry).length > 0,
    start: (state, { seatId, owner }, registry) => [
      selectionOf(state, owner, {
        of: 'cards',
        eligibleIds: weaponsIn(state, seatId, registry).map((c) => c.instanceId),
        min: 1,
        max: 1,
        then: { kind: 'skill-step', step: skillStep(owner, 'reforge') },
        onCancel: [],
      }),
    ],
  },
  onStep: (state, step, registry) => {
    const picked = ((step.data?.['picked'] as string[] | undefined) ?? []).filter((id) => weaponsIn(state, step.owner.seatId, registry).some((c) => c.instanceId === id));
    if (picked.length !== 1) return [];
    return [...discardMoves(state, picked), used(step.owner, 'recast'), ...recastEffects(step.owner.seatId)];
  },
};

// The mode skills the registry holds, by id.
export const HULAO_GATE_SKILLS: readonly SkillDefinition[] = [asura, divineWrath, divineHalberd, allyReforge];
