import type { ContentRegistry } from 'engine';
import { LineUp, SeatPick, defaultLineUp, normalizeLineUp } from './line-up';

const KEY = 'dev.testLineUp';

const textOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);

function seatPick(value: unknown): SeatPick {
  const seat = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  return { ...(typeof seat['role'] === 'string' ? { role: seat['role'] } : {}), main: textOrNull(seat['main']), deputy: textOrNull(seat['deputy']) };
}

// The last line-up, remembered in the browser. Junk or a General that is gone only costs the picks it touches.
export function loadLineUp(registry: ContentRegistry): LineUp {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (typeof parsed !== 'object' || parsed === null) return defaultLineUp('guozhan', registry);
    const { modeId, addOnPackIds, seats } = parsed as Record<string, unknown>;
    if (typeof modeId !== 'string' || !Array.isArray(seats)) return defaultLineUp('guozhan', registry);
    const packs = Array.isArray(addOnPackIds) ? addOnPackIds.filter((id): id is string => typeof id === 'string') : [];
    return normalizeLineUp({ modeId, addOnPackIds: packs, seats: seats.map(seatPick) }, registry);
  } catch {
    return defaultLineUp('guozhan', registry);
  }
}

export function saveLineUp(lineUp: LineUp): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(lineUp));
  } catch {
    // Nothing to do: the page works without it.
  }
}
