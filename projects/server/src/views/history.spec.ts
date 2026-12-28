import type { UserGameRecord } from '../persistence/records';
import { toGameSummary } from './history';

const stored = (modeId: string | null, contentPackIds: string[] | null): UserGameRecord => ({
  game: {
    id: 'g-1',
    roomId: 'r-1',
    seed: 1,
    seats: [{ seatId: 'seat-0', roomPlayerId: 'p-1', name: 'Ann', kind: 'human' }],
    rules: {},
    buildId: 'build-1',
    modeId,
    contentPackIds,
    status: 'finished',
    actionCount: 0,
    result: null,
    startedAt: new Date('2026-10-15T11:00:00.000Z'),
    finishedAt: new Date('2026-10-15T12:00:00.000Z'),
  },
  yourSeatId: 'seat-0',
});

describe('toGameSummary', () => {
  it('copies the stored mode and content packs into setup', () => {
    expect(toGameSummary(stored('guozhan', ['kingdomWars', 'strategicAdvantage'])).setup).toEqual({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage'] });
  });

  it('leaves setup out for an older game that stored no mode or no packs', () => {
    expect(toGameSummary(stored(null, null))).not.toHaveProperty('setup');
    expect(toGameSummary(stored('guozhan', null))).not.toHaveProperty('setup');
    expect(toGameSummary(stored(null, ['kingdomWars']))).not.toHaveProperty('setup');
  });
});
