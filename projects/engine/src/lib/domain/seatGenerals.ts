import { GeneralInstance, Seat, SeatGenerals } from './types';

export function generalSlots(generals: SeatGenerals): ('main' | 'deputy')[] {
  return generals.deputy ? ['main', 'deputy'] : ['main'];
}

export function generalInstances(generals: SeatGenerals): GeneralInstance[] {
  return generals.deputy ? [generals.main, generals.deputy] : [generals.main];
}

export function anyRevealed(generals: SeatGenerals): boolean {
  return generalInstances(generals).some((g) => g.revealed);
}

export function allRevealed(generals: SeatGenerals): boolean {
  return generalInstances(generals).every((g) => g.revealed);
}

// The General this place was dealt or shows: the one a Soldier replaced, else the one that stands there.
export function printedGeneralId(general: GeneralInstance): string {
  return general.removed ?? general.generalDefinitionId;
}

// Whether the seat has a Deputy General, face up or down. A Soldier is none.
export function hasDeputyGeneral(generals: SeatGenerals): boolean {
  return !!generals.deputy && !generals.deputy.removed;
}

// Whether a General can be removed: there is one, and it is neither a Lord nor a Soldier.
export function canBeRemoved(general: GeneralInstance | undefined): boolean {
  return !!general && !general.lord && !general.removed;
}

// True when `skill` is a Lord skill and `seat` is not the Lord, so the skill is
// inert there. The one place the engine knows the Lord role.
export function lordSkillInert(skill: { lord?: boolean }, seat: Seat): boolean {
  return !!skill.lord && seat.role !== 'lord';
}

// Whether the player of `seat` holds this skill, not the General in `slot` (Seat.gainedSkills `ofPlayer`): it works and is
// public whether that General is face down, silenced or removed, and using it reveals nobody.
export function heldByPlayer(seat: Pick<Seat, 'gainedSkills'> | undefined, slot: 'main' | 'deputy', skillId: string): boolean {
  return !!seat?.gainedSkills?.some((g) => g.ofPlayer && g.slot === slot && g.skillId === skillId);
}
