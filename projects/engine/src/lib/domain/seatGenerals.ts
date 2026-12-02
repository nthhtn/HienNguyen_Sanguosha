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

// True when `skill` is a Lord skill and `seat` is not the Lord, so the skill is
// inert there. The one place the engine knows the Lord role.
export function lordSkillInert(skill: { lord?: boolean }, seat: Seat): boolean {
  return !!skill.lord && seat.role !== 'lord';
}
