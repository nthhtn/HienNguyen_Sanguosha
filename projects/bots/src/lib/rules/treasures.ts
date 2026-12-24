import { generalInstances } from 'engine';
import type { Seat } from 'engine';
import type { BotRule } from './registry';
import { byRank, isFoe, playsOf, seatOf, untargetedPlay } from './tools';

// The Treasures the bot knows. Allies and foes are as in tools.ts.

const hasHiddenGeneral = (seat: Seat) => !!seat.generals && generalInstances(seat.generals).some((g) => !g.revealed);

// Jade Seal: worn before the general equip rule, into an empty Treasure slot. Its Ascertain looks at a foe
// with a hidden General, else at another foe, else at an ally; the ranker orders each group.
export const jadeSealRule: BotRule = {
  id: 'jade-seal',
  play: {
    when: 'equip',
    pick: (ctx) => {
      const worn = ctx.view.zones.find((z) => z.id === ctx.me.equipped.zoneId)?.cards ?? [];
      const slotTaken = worn.some((c) => ctx.registry.cards.get(c.definitionId)?.equipSlot === 'treasure');
      return slotTaken ? undefined : untargetedPlay(playsOf(ctx, ctx.legal, 'jade-seal'));
    },
  },
  select: (ctx, selection) => {
    const group = (seat: Seat) => (!isFoe(ctx, seat) ? 0 : hasHiddenGeneral(seat) ? 2 : 1);
    const [best] = selection.eligibleIds
      .map((id) => seatOf(ctx.view, id))
      .filter((s): s is Seat => !!s)
      .sort((a, b) => group(b) - group(a) || byRank(ctx)(a, b));
    return best && [best.id];
  },
};
