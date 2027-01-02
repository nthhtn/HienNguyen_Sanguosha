import { AbilityOwner, GameState, GeneralOwner, Seat } from '../domain/types';
import type { Effect } from '../pipeline/effects';
import { ContentRegistry, SkillDefinition } from '../registry/types';
import { findSkill } from '../registry/lookup';
import { heldByPlayer, lordSkillInert } from '../domain/seatGenerals';
import { isInPlay } from '../domain/inPlay';
import { slotSkills } from './slotSkills';

// One skill of a seat's Generals that is in play, and whether using it
// reveals its General first (the General is hidden).
export interface SkillInPlay {
  owner: GeneralOwner;
  skill: SkillDefinition;
  needsReveal: boolean;
}

const SLOTS = ['main', 'deputy'] as const;

// A formation skill is off while fewer players than this are alive (those away from the table are alive).
export const FORMATION_MIN_LIVING = 4;

// Whether the General in `slot` has lost its skills: the whole seat silenced (Heartbroken), or that
// General alone (Kingdom Wars Sorrow). Its printed skills, those gained under it and a Form it chose.
export function slotSilenced(seat: Pick<Seat, 'silenced' | 'silencedSlots'>, slot: 'main' | 'deputy'): boolean {
  return !!seat.silenced || !!seat.silencedSlots?.includes(slot);
}

// Whether the General in `slot` has lost this one skill (LoseSkillEffect), however it held it. A skill the player holds is not its.
export function lostSkill(seat: Pick<Seat, 'lostSkills'>, slot: 'main' | 'deputy', skillId: string): boolean {
  return !!seat.lostSkills?.some((l) => l.slot === slot && l.skillId === skillId);
}

// The skills of `seatId`'s Generals that are in play, Main first, in skill
// order. All of a revealed General's. A hidden General's compulsory skills are
// off (its modifiers with them); its other skills are offered, but using one
// reveals it. Lord skills never are: Guozhan has no Lord. A seat out of play
// (eliminated or retreating) has none, nor a silenced General (slotSilenced), hidden or not, and a skill lost alone
// (lostSkill) is gone. While
// another seat's skill blocks its reveals (revealBlockedFor), a hidden General
// offers nothing at all: no skill of it can be used, asked or fired. A formation skill needs its General
// face up and FORMATION_MIN_LIVING players alive. A skill the player holds (heldByPlayer) is in play whatever its General's
// state, and never needs a reveal; only silencing the whole seat stops it.
// `withHiddenCompulsory`: also a hidden General's compulsory skills (needsReveal), for the triggers that ask
// to reveal it (gatherTriggeredSkills); their modifiers stay off, so queries leave this out.
// A new source of skills here must also be covered by content's skip check `mayHaveInSkills` (shared/abilities.ts).
export function skillsInPlay(state: GameState, seatId: string, registry: ContentRegistry, withHiddenCompulsory = false): SkillInPlay[] {
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat || !isInPlay(seat) || !seat.generals || seat.silenced) return [];
  const found: SkillInPlay[] = [];
  let blockedMemo: boolean | undefined;
  const blocked = () => (blockedMemo ??= revealBlockedFor(state, seatId, registry));
  // `unique`: a gained or borrowed skill the seat already holds on its other General adds nothing.
  const add = (slot: 'main' | 'deputy', skill: SkillDefinition | undefined, unique = false) => {
    const general = seat.generals![slot];
    if (!general) return;
    if (!skill || lordSkillInert(skill, seat) || slotSilenced(seat, slot) || lostSkill(seat, slot, skill.id) || (!general.revealed && skill.compulsory && !withHiddenCompulsory)) return;
    if (skill.formation && (!general.revealed || state.seats.filter(isInPlay).length < FORMATION_MIN_LIVING)) return;
    if (!general.revealed && blocked()) return;
    if (found.some((f) => f.skill.id === skill.id && (unique || f.owner.slot === slot))) return;
    found.push({ owner: { kind: 'general', seatId, slot, skillId: skill.id }, skill, needsReveal: !general.revealed });
  };
  const addPlayers = (slot: 'main' | 'deputy', skill: SkillDefinition | undefined) => {
    if (!skill || lordSkillInert(skill, seat) || found.some((f) => f.skill.id === skill.id && !f.needsReveal)) return;
    // It stands for a face-down General's own copy in that slot.
    const copy = found.findIndex((f) => f.skill.id === skill.id && f.owner.slot === slot);
    if (copy !== -1) found.splice(copy, 1);
    found.push({ owner: { kind: 'general', seatId, slot, skillId: skill.id }, skill, needsReveal: false });
  };
  for (const slot of SLOTS) {
    for (const skill of slotSkills(registry.generals.get(seat.generals[slot]?.generalDefinitionId ?? ''), slot)) add(slot, skill);
  }
  // Skills gained for good, then the chosen spare General's skill.
  for (const { slot, skillId, ofPlayer } of seat.gainedSkills ?? []) {
    if (ofPlayer) addPlayers(slot, findSkill(registry, skillId));
    else add(slot, findSkill(registry, skillId), true);
  }
  // Skills granted for this turn only.
  for (const g of state.turn.grantedSkills ?? []) if (g.seatId === seatId) add(g.slot, findSkill(registry, g.skillId), true);
  if (seat.forms?.chosen) {
    const { generalId, skillId } = seat.forms.chosen;
    add(seat.forms.slot, registry.generals.get(generalId)?.skills.find((s) => s.id === skillId), true);
  }
  return found;
}

// Whether `seatId` may not reveal a General now: something blocks it by name (Turn.revealBlocks), or it is another seat's turn and
// the turn owner holds a skill with blocksOtherReveals on a revealed General
// whose skills it still has (Femme Fatale). Every reveal by choice or by an ask
// consults this; a death's reveal never does.
export function revealBlockedFor(state: GameState, seatId: string, registry: ContentRegistry): boolean {
  if (state.turn.revealBlocks?.some((b) => b.seatIds.includes(seatId))) return true;
  const ownerId = state.turn.ownerSeatId;
  if (ownerId === seatId) return false;
  const owner = state.seats.find((s) => s.id === ownerId);
  if (!owner?.generals || !isInPlay(owner) || owner.silenced) return false;
  return heldSkills(state, ownerId, registry).some(
    ({ owner: held, skill }) => !!skill.blocksOtherReveals && !lordSkillInert(skill, owner) && (heldByPlayer(owner, held.slot, held.skillId) || (owner.generals![held.slot]?.revealed && !slotSilenced(owner, held.slot)))
  );
}

// Every skill `seatId` holds, whether or not it is in play: printed skills of both Generals,
// skills gained for good, and the chosen Form's skill, but no skill lost alone (lostSkill). Elimination, hiddenness and
// silencing are ignored; the caller decides what those mean. No duplicates by (skill, slot).
export function heldSkills(state: GameState, seatId: string, registry: ContentRegistry): Array<{ owner: GeneralOwner; skill: SkillDefinition }> {
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat?.generals) return [];
  const held: Array<{ owner: GeneralOwner; skill: SkillDefinition }> = [];
  const add = (slot: 'main' | 'deputy', skill: SkillDefinition | undefined) => {
    if (!skill || (lostSkill(seat, slot, skill.id) && !heldByPlayer(seat, slot, skill.id)) || held.some((h) => h.skill.id === skill.id && h.owner.slot === slot)) return;
    held.push({ owner: { kind: 'general', seatId, slot, skillId: skill.id }, skill });
  };
  for (const slot of SLOTS) {
    for (const skill of slotSkills(registry.generals.get(seat.generals[slot]?.generalDefinitionId ?? ''), slot)) add(slot, skill);
  }
  for (const { slot, skillId } of seat.gainedSkills ?? []) add(slot, findSkill(registry, skillId));
  if (seat.forms?.chosen) {
    const { generalId, skillId } = seat.forms.chosen;
    add(seat.forms.slot, registry.generals.get(generalId)?.skills.find((s) => s.id === skillId));
  }
  return held;
}

// The skill behind a General owner (printed, gained or borrowed), whether or not it is in play now.
export function skillOf(state: GameState, owner: GeneralOwner, registry: ContentRegistry): SkillDefinition | undefined {
  const seat = state.seats.find((s) => s.id === owner.seatId);
  // What the player holds is theirs whatever the General in its slot has lost; a silenced seat has nothing at all.
  if (seat && !seat.silenced && heldByPlayer(seat, owner.slot, owner.skillId)) return findSkill(registry, owner.skillId);
  // A silenced seat holds nothing; a silenced General holds nothing; a skill lost alone is not held.
  if (seat && (slotSilenced(seat, owner.slot) || lostSkill(seat, owner.slot, owner.skillId))) return undefined;
  const general = seat?.generals?.[owner.slot];
  const own = general && slotSkills(registry.generals.get(general.generalDefinitionId), owner.slot).find((s) => s.id === owner.skillId);
  if (own || !seat) return own;
  // A skill the General gained, or borrowed from the Form chosen by its slot.
  if (seat.gainedSkills?.some((g) => g.slot === owner.slot && g.skillId === owner.skillId)) return findSkill(registry, owner.skillId);
  if (state.turn.grantedSkills?.some((g) => g.seatId === owner.seatId && g.slot === owner.slot && g.skillId === owner.skillId)) return findSkill(registry, owner.skillId);
  const chosen = seat.forms?.slot === owner.slot ? seat.forms.chosen : undefined;
  return chosen && chosen.skillId === owner.skillId ? registry.generals.get(chosen.generalId)?.skills.find((s) => s.id === owner.skillId) : undefined;
}

// The skills with which the General removed from `slot` still acts after its removal (SkillDefinition.afterRemoval): those it
// printed for that slot and had not lost.
export function skillsAfterRemoval(seat: Seat, slot: 'main' | 'deputy', registry: ContentRegistry): SkillDefinition[] {
  const removed = seat.generals?.[slot]?.removed;
  if (!removed || slotSilenced(seat, slot)) return [];
  return slotSkills(registry.generals.get(removed), slot).filter((s) => s.afterRemoval && !lordSkillInert(s, seat) && !lostSkill(seat, slot, s.id));
}

// The key an active skill's uses are counted under in Turn.abilityUses.
export function abilityUseKey(owner: GeneralOwner): string {
  return `${owner.seatId}/${owner.slot}/${owner.skillId}`;
}

// The key `userSeatId`'s uses are counted under: the owner's own, or apart for each other seat using a
// skill the owner holds for others (`forOthers`).
export function abilityUseKeyFor(owner: GeneralOwner, userSeatId: string): string {
  return owner.seatId === userSeatId ? abilityUseKey(owner) : `${abilityUseKey(owner)}@${userSeatId}`;
}

// The seat mark that pays for each use of a skill the seat gained with a cost (Promotion's Endurance Tokens), or null.
export function skillTokenKey(state: GameState, owner: AbilityOwner): string | null {
  if (owner.kind !== 'general') return null;
  const seat = state.seats.find((s) => s.id === owner.seatId);
  return seat?.gainedSkills?.find((g) => g.slot === owner.slot && g.skillId === owner.skillId)?.payToken ?? null;
}

// Whether the seat can pay for a use of `owner`'s skill: it has none to pay, or a token left.
export function skillAffordable(state: GameState, owner: AbilityOwner): boolean {
  const key = skillTokenKey(state, owner);
  if (!key || owner.kind !== 'general') return true;
  return (state.seats.find((s) => s.id === owner.seatId)?.marks?.[key] ?? 0) >= 1;
}

// The effects that pay for a use of `owner`'s skill: 1 off its token mark, or nothing.
export function skillTokenPayment(state: GameState, owner: AbilityOwner): Effect[] {
  const key = skillTokenKey(state, owner);
  return key && owner.kind === 'general' ? [{ kind: 'IncrementEffect', scope: 'seat', seatId: owner.seatId, key, by: -1 }] : [];
}
