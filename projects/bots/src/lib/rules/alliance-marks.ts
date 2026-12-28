import type { Action, Seat } from 'engine';
import { isInPlay } from 'engine';
import { definitionIdOf, isAlly, leastUseful } from '../helpers';
import { relationOf } from '../table';
import type { BotRule } from './registry';
import { seatOf } from './tools';

type GiveAllianceCards = Extract<Action, { kind: 'GiveAllianceCardsAction' }>;

// Alliance marks (late): the marked cards still in hand, up to the limit and the least useful first, go to a player who
// makes the bot draw as many. Never a Peach, and nothing once a single player who is not an ally is left: they could only
// be used against the bot. A truce partner receives first, then the seat the bot would attack last.
export const allianceMarksRule: BotRule = {
  id: 'alliance-marks',
  play: {
    when: 'late',
    pick: (ctx) => {
      const offer = ctx.legal.find((a): a is GiveAllianceCards => a.kind === 'GiveAllianceCardsAction');
      if (!offer?.pick) return undefined;
      const others = ctx.view.seats.filter((s) => s.id !== ctx.me.id && isInPlay(s) && !isAlly(ctx.me, s, ctx.view));
      if (others.length < 2) return undefined;
      const { pick, ...gift } = offer;
      const spare = pick.cardIds.filter((id) => definitionIdOf(ctx.view, id) !== 'peach');
      const cardInstanceIds = leastUseful(ctx.view, ctx.registry, spare).slice(0, pick.max);
      const truce = (seat: Seat) => (relationOf(ctx.view, ctx.me, seat) === 'truce' ? 0 : 1);
      const attackedLast = (a: Seat, b: Seat) => {
        const [x, y] = [ctx.rank(ctx.view, ctx.me, a), ctx.rank(ctx.view, ctx.me, b)];
        return x === y ? a.index - b.index : x < y ? -1 : 1;
      };
      const [to] = pick.receivers
        .filter((r) => r.draws)
        .map((r) => seatOf(ctx.view, r.seatId))
        .filter((s): s is Seat => !!s)
        .sort((a, b) => truce(a) - truce(b) || attackedLast(a, b));
      return to && cardInstanceIds.length > 0 ? { ...gift, cardInstanceIds, toSeatId: to.id } : undefined;
    },
  },
};
