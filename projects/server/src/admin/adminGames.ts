import { deckIdOf } from 'content';
import type { AdminGameRow } from 'protocol';
import type { ProfileGameRow, UserGameRecord } from '../persistence/records';
import { seatOutcome } from '../profile/stats';

// A user's finished games as History rows, in the order given. The Generals come from the user's seat results;
// a game with no seat result (one the backfill could not fill in) has none.
export function toAdminGames(entries: UserGameRecord[], rows: ProfileGameRow[]): AdminGameRow[] {
  const resultOf = new Map(rows.map((row) => [row.gameId, row]));
  return entries.map(({ game, yourSeatId }) => {
    const row = resultOf.get(game.id);
    const outcome = seatOutcome(game.result, yourSeatId);
    return {
      gameId: game.id,
      finishedAt: (game.finishedAt ?? game.startedAt).getTime(),
      deck: deckIdOf(game.rules.deck),
      outcome: outcome === true ? 'win' : outcome === false ? 'loss' : 'none',
      yourSeat: yourSeatId,
      mainGeneralId: row?.mainGeneralId ?? null,
      deputyGeneralId: row?.deputyGeneralId ?? null,
      players: game.seats.map((s) => ({ seatId: s.seatId, name: s.name, kind: s.kind, ...(s.botNameId === undefined ? {} : { botNameId: s.botNameId }) })),
    };
  });
}
