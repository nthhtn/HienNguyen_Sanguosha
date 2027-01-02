import { GameState } from 'engine';
import { competeAsked } from 'content';
import { cardFaceLabel, seatName } from '../labels';
import { Translator } from '../i18n/translator';

// "Your card: 9 ♠. Seat 1's card: 7 ♥": what the viewer decides on while it may change the number of its Compete card, with
// the number the other side's card counts as. Null for any other choice.
export function describeCompeteCards(state: GameState, viewerSeatId: string, tr: Translator): string | null {
  const asked = state.pendingChoice?.seatId === viewerSeatId ? competeAsked(state) : null;
  if (!asked) return null;
  const [mine, theirs] = asked.user.seatId === viewerSeatId ? [asked.user, asked.target] : [asked.target, asked.user];
  return tr('ask.competeCards', { mine: cardFaceLabel({ ...mine.card, rank: mine.rank }), seat: seatName(state.players, theirs.seatId, tr), theirs: cardFaceLabel({ ...theirs.card, rank: theirs.rank }) });
}
