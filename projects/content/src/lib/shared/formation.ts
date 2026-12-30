import { isAway, livingSeatOrderFrom, revealBlockedFor, skillsInPlay } from 'engine';
import type { ChoiceOption, ContentRegistry, GameState, GeneralOwner, PendingChoice, SkillDefinition } from 'engine';
import { besiegersOf, exposedGroup, exposedKingdom, formationOf, isAmbitionist, kingdomHasRoom } from './kingdom';
import { reasonOf, skillStep } from './skills';

/** The others in `seatId`'s formation; none for a row of one, or while it is away. */
export function formationMates(state: GameState, seatId: string): string[] {
  return isAway(state, seatId) ? [] : formationOf(state, seatId).filter((id) => id !== seatId);
}

/** The besieged seats, while a face-up General at the table has a siege skill in play; else none. */
export function besiegedSeatIds(state: GameState, registry: ContentRegistry): ReadonlySet<string> {
  const siege = state.seats.some((seat) => skillsInPlay(state, seat.id, registry).some(({ skill }) => skill.formation === 'siege'));
  return new Set(siege ? state.seats.map((seat) => seat.id).filter((id) => besiegersOf(state, id)) : []);
}

// The formation call: once per Play Phase, the owner of a formation skill calls on players who show no Kingdom to reveal
// a General and join. They are asked one at a time, each worked out afresh from what everyone can see, so nothing
// about a refusal tells the others which Kingdom refused.

type CallShape = NonNullable<SkillDefinition['formation']>;
// A side of the caller, in turn order. The one after it is asked first.
type CallSide = 'after' | 'before';

const CALL_STEP = 'formation-call';
const CALL_ID_PREFIX = 'formation-call/';
const callKey = (seatId: string) => `${seatId}/formation-call`; // in Turn.phaseUses: one call for all the seat's formation skills

/** The option ids of the question a call asks. */
export const FORMATION_CALL_OPTIONS = { main: 'join-main', deputy: 'join-deputy', refuse: 'decline' } as const;
const JOIN_LABELS = { main: 'Reveal Main General', deputy: 'Reveal Deputy General' } as const;

/** Whether `choice` is a call's question. Reads the choice id's prefix, so it also holds in another seat's view. */
export function isFormationCallChoice(choice: Pick<PendingChoice, 'id'>): boolean {
  return choice.id.startsWith(CALL_ID_PREFIX);
}

/** Whether `owner` may call now, or go on calling: at the table, its skill in play, showing a Kingdom that has room. */
function mayCall(state: GameState, owner: GeneralOwner, registry: ContentRegistry): boolean {
  const kingdom = exposedKingdom(state, owner.seatId);
  if (kingdom === null || !kingdomHasRoom(state, kingdom) || isAway(state, owner.seatId)) return false;
  return skillsInPlay(state, owner.seatId, registry).some((s) => s.owner.slot === owner.slot && s.skill.id === owner.skillId);
}

/** The seat on `side` that could complete the caller's row or siege, if there is one. It may show a Kingdom already. */
function seatToComplete(state: GameState, callerId: string, shape: CallShape, side: CallSide): string | undefined {
  const [, ...others] = livingSeatOrderFrom(state, callerId).filter((id) => !isAway(state, id));
  const outward = side === 'after' ? others : others.reverse();
  if (shape === 'row') {
    const row = formationOf(state, callerId);
    return outward.find((id) => !row.includes(id));
  }
  const [between, beyond] = outward;
  const group = between === undefined ? null : exposedGroup(state, between);
  return group === null || group === exposedGroup(state, callerId) ? undefined : beyond;
}

/** The next seat to ask, from `side` on, or null when the call is over. */
function nextToAsk(state: GameState, owner: GeneralOwner, shape: CallShape, side: CallSide, asked: readonly string[], registry: ContentRegistry): { seatId: string; side: CallSide } | null {
  if (!mayCall(state, owner, registry)) return null;
  for (const at of side === 'after' ? (['after', 'before'] as const) : (['before'] as const)) {
    const seatId = seatToComplete(state, owner.seatId, shape, at);
    if (seatId !== undefined && exposedGroup(state, seatId) === null && !asked.includes(seatId) && !revealBlockedFor(state, seatId, registry)) return { seatId, side: at };
  }
  return null;
}

/** What `seatId` may answer: a General to reveal, only if that makes it one of `callerId`'s Kingdom, or a refusal. */
function callOptions(state: GameState, callerId: string, seatId: string): ChoiceOption[] {
  const seat = state.seats.find((s) => s.id === seatId)!;
  const joins = seat.kingdom === exposedKingdom(state, callerId) && !isAmbitionist(state, seat);
  const slots = joins ? (['main', 'deputy'] as const).filter((slot) => seat.generals?.[slot]) : [];
  return [
    ...slots.map((slot): ChoiceOption => ({
      id: FORMATION_CALL_OPTIONS[slot], shows: { kind: 'label', text: JOIN_LABELS[slot] }, effects: [{ kind: 'RevealGeneralEffect', seatId, slot }],
    })),
    { id: FORMATION_CALL_OPTIONS.refuse, shows: { kind: 'label', text: 'Refuse' }, effects: [] },
  ];
}

/** A formation skill with its call: `active` offers it once per Play Phase, and a step of its own asks the players in turn. */
export function withFormationCall(skill: Omit<SkillDefinition, 'active' | 'formation'>, shape: CallShape): SkillDefinition {
  return {
    ...skill,
    formation: shape,
    active: {
      canUse: (state, { seatId, owner }, registry) => !state.turn.phaseUses?.[callKey(seatId)] && nextToAsk(state, owner, shape, 'after', [], registry) !== null,
      start: (_state, { seatId, owner }) => [
        { kind: 'IncrementEffect', scope: 'phase', key: callKey(seatId), by: 1 },
        skillStep(owner, CALL_STEP, { side: 'after', asked: [] }),
      ],
    },
    onStep: (state, step, registry) => {
      if (step.step !== CALL_STEP) {
        if (!skill.onStep) throw new Error(`Skill ${skill.id} has no step ${step.step}`);
        return skill.onStep(state, step, registry);
      }
      const { owner } = step;
      const { side, asked } = step.data as { side: CallSide; asked: string[] };
      const next = nextToAsk(state, owner, shape, side, asked, registry);
      if (!next) return [];
      const { seatId } = next;
      const choice: PendingChoice = {
        id: `${CALL_ID_PREFIX}${owner.seatId}/${seatId}/${state.log.length}`,
        seatId,
        reason: reasonOf(owner, seatId),
        verb: 'pick',
        secret: true,
        options: callOptions(state, owner.seatId, seatId),
      };
      return [{ kind: 'OpenChoiceEffect', choice }, skillStep(owner, CALL_STEP, { side: next.side, asked: [...asked, seatId] })];
    },
  };
}
