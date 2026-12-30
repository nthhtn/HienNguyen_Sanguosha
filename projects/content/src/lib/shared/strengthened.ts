import type { ContentRegistry, GameState } from 'engine';
import { isInPlay, skillsInPlay } from 'engine';
import { activeWithModifier } from './abilities';
import { exposedKingdom } from './kingdom';

/** Whether `seatId`'s skills that have a stronger version (SkillDefinition.strongerVersion) use it: a living player showing the Kingdom of a living player whose `strengthensKingdom` ability is on, that player included. Read live, so it ends with either. */
export function isStrengthened(state: GameState, seatId: string, registry: ContentRegistry): boolean {
  const kingdom = exposedKingdom(state, seatId);
  if (kingdom === null || !state.seats.some((s) => s.id === seatId && isInPlay(s))) return false;
  return activeWithModifier(state, 'strengthensKingdom', registry).some((a) => exposedKingdom(state, a.ownerSeatId) === kingdom);
}

/** The skills of `seatId` in play that use their stronger version now, Main General's first. A face-down General's are among them, so pass the viewer's own view of the game. */
export function strengthenedSkillIds(state: GameState, seatId: string, registry: ContentRegistry): string[] {
  const ids = skillsInPlay(state, seatId, registry).filter((s) => s.skill.strongerVersion).map((s) => s.skill.id);
  return ids.length > 0 && isStrengthened(state, seatId, registry) ? [...new Set(ids)] : [];
}
