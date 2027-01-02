import { GameState } from '../domain/types';
import { lordSkillInert } from '../domain/seatGenerals';
import {
  ContentRegistry,
  GameModeDefinition,
  SkillTrigger,
  TriggerOwner,
  TriggerPoint,
} from '../registry/types';
import { heldSkills, skillAffordable, skillsAfterRemoval, skillsInPlay, slotSilenced } from './generalSkills';
import { isInPlay } from '../domain/inPlay';

// A trigger paired with the General or worn card it was gathered for. `owner` is
// undefined for mode-level triggers, which belong to the GameModeDefinition
// rather than to any single seat's general.
export interface GatheredTrigger {
  trigger: SkillTrigger;
  owner?: TriggerOwner;
  // A hidden General's skill: using it reveals the General first. Its trigger is
  // asked, never applied on its own (revealFor).
  needsReveal?: boolean;
  // A hidden General's compulsory skill: a before-trigger of it asks for the reveal first (rewriteEffect).
  compulsory?: true;
}

export function gatherTriggeredSkills(
  state: GameState,
  registry: ContentRegistry,
  mode: GameModeDefinition,
  point: TriggerPoint,
  subject: unknown
): GatheredTrigger[] {
  const modeTriggers = mode.triggers.filter((trigger) => trigger.point === point);
  const candidates: GatheredTrigger[] = modeTriggers.filter((trigger) => !trigger.afterSkills).map((trigger) => ({ trigger }));

  // Generals' skills in play, seat by seat (see skillsInPlay); those flagged beforeSkills ahead of the rest, those flagged
  // afterSkills behind it. A worn card's trigger flagged beforeSkills goes with the first of them.
  const early: GatheredTrigger[] = [];
  const earlyAt = candidates.length;
  const late: GatheredTrigger[] = [];
  for (const seat of state.seats) {
    for (const { owner, skill, needsReveal } of skillsInPlay(state, seat.id, registry, true)) {
      for (const trigger of skill.triggers ?? []) {
        if (trigger.point === point) (trigger.beforeSkills ? early : trigger.afterSkills ? late : candidates).push({ trigger, owner, ...(needsReveal ? { needsReveal } : {}), ...(needsReveal && skill.compulsory ? { compulsory: true as const } : {}) });
      }
    }
  }

  // A dead seat's afterDeath skills (they listen on after:SeatEliminatedEvent), for its own death only, once:
  // - At its SeatEliminatedEvent, when the seat is eliminated.
  // - At its SeatDiedEvent, when the mode keeps the seat in the game (onUnsavedDeath: Hulao Gate's Retreat). The seat
  //   is still in play there, and it is never eliminated in that death, so the skills never run twice. A seat
  //   eliminated in the same step as its SeatDiedEvent is left to its SeatEliminatedEvent.
  const deathPoint = point === 'after:SeatEliminatedEvent' || point === 'after:SeatDiedEvent';
  const dying = deathPoint ? (subject as { seatId?: string }).seatId : undefined;
  const keptIn = point === 'after:SeatDiedEvent';
  const gone = dying ? state.seats.find((s) => s.id === dying && s.eliminated !== keptIn && s.generals && !s.silenced) : undefined;
  for (const { owner, skill } of gone ? heldSkills(state, gone.id, registry) : []) {
    // A General that lost its skills (Kingdom Wars Sorrow) has none to act with after death either.
    if (!skill.afterDeath || lordSkillInert(skill, gone!) || slotSilenced(gone!, owner.slot)) continue;
    for (const trigger of skill.triggers ?? []) {
      if (trigger.point === 'after:SeatEliminatedEvent') candidates.push({ trigger, owner });
    }
  }

  // A removed General's afterRemoval skills, for its own removal only: a Soldier already stands in its place.
  if (point === 'after:GeneralRemovedEvent') {
    const { seatId, slot } = subject as { seatId: string; slot: 'main' | 'deputy' };
    const seat = state.seats.find((s) => s.id === seatId);
    for (const skill of seat && isInPlay(seat) ? skillsAfterRemoval(seat, slot, registry) : []) {
      for (const trigger of skill.triggers ?? []) if (trigger.point === point) candidates.push({ trigger, owner: { kind: 'general', seatId, slot, skillId: skill.id } });
    }
  }

  candidates.push(...late);

  // The mode's late triggers, behind every General's skills (SkillTrigger.afterSkills).
  for (const trigger of modeTriggers) if (trigger.afterSkills) candidates.push({ trigger });

  // Worn equipment, after every General: in seat order, then zone order. An
  // eliminated seat's cards are out of the game, and a retreating seat holds none.
  for (const seat of state.seats) {
    if (!isInPlay(seat)) continue;
    const armorOff = !!state.turn.flags?.[`armor-off:${seat.id}`];
    const worn = state.zones.find((z) => z.id === seat.equipped.zoneId)?.cards ?? [];
    for (const card of worn) {
      // An Armor turned off for the turn (Unprecedented) triggers nothing.
      if (armorOff && registry.cards.get(card.definitionId)?.equipSlot === 'armor') continue;
      for (const trigger of registry.cards.get(card.definitionId)?.abilities?.triggers ?? []) {
        if (trigger.point === point) {
          (trigger.beforeSkills ? early : candidates).push({ trigger, owner: { kind: 'equipment', seatId: seat.id, cardInstanceId: card.instanceId } });
        }
      }
    }
  }

  candidates.splice(earlyAt, 0, ...early);

  // A skill gained with a cost (Promotion) is out while its seat has no token to pay.
  return candidates.filter((candidate) => (!candidate.owner || skillAffordable(state, candidate.owner)) && candidate.trigger.condition(state, subject, candidate.owner, registry));
}
