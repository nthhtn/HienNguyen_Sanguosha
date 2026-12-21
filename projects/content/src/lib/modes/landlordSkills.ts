import type { Effect, GameState, PhaseChangedEvent, SkillDefinition } from 'engine';
import { skipFlagOf } from 'engine';
import { handOf } from '../shared/queries';
import { ask, choiceOf, discardMoves, draw, isLiving, on, selectionOf, skillStep, used } from '../shared/skills';

// The Landlord's two mode skills (spec rule 3). No General prints them: the Landlord's seat gains both on its
// Main General when it chooses (landlord.ts), and the registry's `skills` holds them.
//
// Soar: "At the start of your Judgment Phase, you may discard 2 hand cards to discard 1 card from your judgment area."
//   | Axis           | Value                                    | Code pattern                                   | Example           | Status |
//   | Activation     | Trigger                                  | on('after:PhaseChangedEvent'), phase Start     | Clever Change     | read: "At the start of" |
//   | Frequency      | Once per Judgment Phase                  | One ask per turn start                         | Clever Change     | read (Rule details) |
//   | Obligation     | Optional                                 | ask                                            | Divine Wisdom     | read: "you may" |
//   | Target         | Card: one of your judgment cards         | choiceOf with card options                     | Clever Change     | read: "1 card from your judgment area" |
//   | Cards involved | Cost 2 hand cards; 1 judgment card moved | selectionOf cards + discardMoves               | Marriage          | read: "discard 2 hand cards" |
//   | Effect         | Other: discard                           | discardMoves                                   | Divine Wisdom     | read |
//   | Compete        | None                                     | -                                              | -                 | read |
//   | Treat as       | None                                     | -                                              | -                 | read |
//   | Phase          | Judgment, asked before it judges         | Start-phase ask (the Judgment Phase judges on  | Clever Change     | read |
//   |                |                                          | entry, so a Judgment-phase trigger is too late)|                   |        |
//
// Domineer (compulsory): "At the start of your Prepare Phase, draw 1 card. In your Play Phase, you may use 1 extra Sha."
//   | Axis           | Value                                    | Code pattern                                   | Example           | Status |
//   | Activation     | Trigger (draw) and passive (Sha limit)   | on('after:PhaseChangedEvent'); modifiers       | Eclipse the Moon; Horsemanship | read |
//   | Frequency      | Each turn                                | -                                              | -                 | read |
//   | Obligation     | Compulsory                               | compulsory: true                               | Horsemanship      | read: "(compulsory)" |
//   | Target         | None                                     | -                                              | -                 | read |
//   | Cards involved | None                                     | -                                              | -                 | read |
//   | Effect         | Draw 1; Sha limit +1                     | draw; modifiers.extraShaPlays                  | Eclipse the Moon  | read |
//   | Compete        | None                                     | -                                              | -                 | read |
//   | Treat as       | None                                     | -                                              | -                 | read |
//   | Phase          | Prepare (Start) and Play                 | phase 'Start'; the Sha limit counts in Play    | -                 | read |
//
// Per-skill tables: display.ts ABILITY_HINTS, SELECTION_TEXT and CHOICE_PROMPT_TEXT (Soar), MODE_SKILL_NAMES (both);
// the Vietnamese prose.json (draft). Bots and the simulator come with the Landlord bots.

// Domineer: draws 1 as its owner's Prepare Phase starts; its Sha limit is 1 higher.
export const domineer: SkillDefinition = {
  id: 'domineer',
  compulsory: true,
  modifiers: { extraShaPlays: 1 },
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (_state, event, owner) => event.phase === 'Start' && event.seatId === owner.seatId,
      effect: (_state, _event, owner) => [used(owner), draw(owner.seatId, 1)],
    }),
  ],
};

// Hand cards Soar costs.
const SOAR_COST = 2;

// Whether Soar can be offered now: its owner's turn, the Judgment Phase still to come, a card in the judgment
// area and 2 hand cards.
function soarReady(state: GameState, seatId: string): boolean {
  const judgment = state.seats.find((s) => s.id === seatId)?.judgment.zoneId;
  return (
    isLiving(state, seatId) &&
    state.turn.ownerSeatId === seatId &&
    !state.turn.flags?.[skipFlagOf('Judgment')] &&
    (state.zones.find((z) => z.id === judgment)?.cards.length ?? 0) > 0 &&
    handOf(state, seatId).length >= SOAR_COST
  );
}

// Soar (may): before its owner's Judgment Phase judges anything, discard 2 hand cards to discard 1 judgment card
// of its owner's choice. The Judgment Phase judges on entry, so the ask comes at the end of the Prepare Phase:
// the 'offer' step checks the hand and judgment area once the other Prepare Phase effects (Domineer's draw,
// which Soar follows in the seat's skills) have resolved.
export const soar: SkillDefinition = {
  id: 'soar',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (_state, event, owner) => event.phase === 'Start' && event.seatId === owner.seatId,
      effect: (_state, _event, owner) => [skillStep(owner, 'offer')],
    }),
  ],
  onStep: (state, step): Effect[] => {
    const { owner } = step;
    if (!soarReady(state, owner.seatId)) return [];
    if (step.step === 'offer') {
      const pay = selectionOf(state, owner, {
        of: 'cards',
        eligibleIds: handOf(state, owner.seatId).map((c) => c.instanceId),
        min: SOAR_COST,
        max: SOAR_COST,
        then: { kind: 'skill-step', step: skillStep(owner, 'paid') },
        onCancel: [],
      });
      return [ask(owner, [pay])];
    }
    if (step.step === 'paid') {
      const paid = (step.data?.['picked'] as string[] | undefined) ?? [];
      const judgment = state.zones.find((z) => z.id === state.seats.find((s) => s.id === owner.seatId)!.judgment.zoneId)!;
      const options = judgment.cards.map((card) => ({
        id: card.instanceId,
        shows: { kind: 'card' as const, card },
        effects: [used(owner), ...discardMoves(state, paid), ...discardMoves(state, [card.instanceId])],
      }));
      return [choiceOf(state, owner, { verb: 'discard', options })];
    }
    return [];
  },
};

// The mode skills the registry holds, by id.
export const LANDLORD_SKILLS: readonly SkillDefinition[] = [soar, domineer];
