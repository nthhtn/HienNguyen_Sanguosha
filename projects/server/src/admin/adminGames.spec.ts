import type { GameRecord, ProfileGameRow, UserGameRecord } from '../persistence/records';
import { toAdminGames } from './adminGames';

const T = new Date('2026-12-07T10:00:00.000Z');
const game = (id: string, over: Partial<GameRecord> = {}): GameRecord => ({
  id,
  roomId: 'room',
  seed: 1,
  seats: [
    { seatId: 'seat-0', roomPlayerId: 'rp0', name: 'Bot 1', kind: 'bot', botNameId: 'bot-1' },
    { seatId: 'seat-1', roomPlayerId: 'rp1', name: 'Ann', kind: 'human' },
  ],
  rules: {},
  buildId: 'b',
  modeId: null,
  contentPackIds: null,
  status: 'finished',
  result: { endedAt: 1, winningSeatIds: ['seat-1'], losingSeatIds: ['seat-0'] },
  actionCount: 0,
  startedAt: T,
  finishedAt: new Date(T.getTime() + 60_000),
  ...over,
});
const entry = (g: GameRecord, yourSeatId = 'seat-1'): UserGameRecord => ({ game: g, yourSeatId });
const result = (gameId: string, over: Partial<ProfileGameRow> = {}): ProfileGameRow => ({ gameId, seatId: 'seat-1', userId: 'u1', mainGeneralId: 'cao-cao', deputyGeneralId: 'zhang-liao', kingdom: 'Wei', allegiance: 'kingdom', eliminated: false, won: true, finishedAt: T, visibility: 'open', deck: null, ...over });

describe('toAdminGames', () => {
  it('maps a finished game with the user\'s outcome, deck, Generals and the players', () => {
    const [row] = toAdminGames([entry(game('g1', { rules: { deck: 'identity' } }))], [result('g1')]);
    expect(row).toEqual({
      gameId: 'g1',
      finishedAt: T.getTime() + 60_000,
      deck: 'identity',
      outcome: 'win',
      yourSeat: 'seat-1',
      mainGeneralId: 'cao-cao',
      deputyGeneralId: 'zhang-liao',
      players: [
        { seatId: 'seat-0', name: 'Bot 1', kind: 'bot', botNameId: 'bot-1' },
        { seatId: 'seat-1', name: 'Ann', kind: 'human' },
      ],
    });
  });

  it('reads a game with no stored deck as the default deck', () => {
    expect(toAdminGames([entry(game('g1'))], [])[0].deck).toBe('kingdomWars');
  });

  it('gives a loss, and none when the seat is in neither list', () => {
    const lost = game('g1', { result: { endedAt: 1, winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1'] } });
    const neither = game('g2', { result: { endedAt: 1, winningSeatIds: [], losingSeatIds: [] } });
    const [a, b] = toAdminGames([entry(lost), entry(neither)], []);
    expect([a.outcome, b.outcome]).toEqual(['loss', 'none']);
  });

  it('has no Generals for a game that has no seat result, and none for a General never shown', () => {
    const [a, b] = toAdminGames([entry(game('g1')), entry(game('g2'))], [result('g2', { mainGeneralId: null, deputyGeneralId: null })]);
    expect([a.mainGeneralId, a.deputyGeneralId, b.mainGeneralId, b.deputyGeneralId]).toEqual([null, null, null, null]);
  });

  it('keeps the order it is given', () => {
    expect(toAdminGames([entry(game('g2')), entry(game('g1'))], []).map((g) => g.gameId)).toEqual(['g2', 'g1']);
  });
});
