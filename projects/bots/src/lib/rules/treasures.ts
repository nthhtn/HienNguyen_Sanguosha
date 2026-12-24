import { generalInstances } from 'engine';
import type { CardInstance, Seat } from 'engine';
import { definitionIdOf, handCards, isAlly, leastUseful } from '../helpers';
import type { BotRule, BotRuleContext } from './registry';
import { byRank, isFoe, playsOf, seatOf, untargetedPlay } from './tools';

// The Treasures the bot knows. Allies and foes are as in tools.ts.

const hasHiddenGeneral = (seat: Seat) => !!seat.generals && generalInstances(seat.generals).some((g) => !g.revealed);

const cardsIn = (ctx: BotRuleContext, zoneId: string | undefined): CardInstance[] => ctx.view.zones.find((z) => z.id === zoneId)?.cards ?? [];

// Jade Seal: worn before the general equip rule, into an empty Treasure slot or over a Wooden Ox with no other
// card under it (those would be discarded). Its Ascertain looks at a foe
// with a hidden General, else at another foe, else at an ally; the ranker orders each group.
export const jadeSealRule: BotRule = {
  id: 'jade-seal',
  play: {
    when: 'equip',
    pick: (ctx) => {
      const play = untargetedPlay(playsOf(ctx, ctx.legal, 'jade-seal'));
      const worn = cardsIn(ctx, ctx.me.equipped.zoneId).find((c) => ctx.registry.cards.get(c.definitionId)?.equipSlot === 'treasure');
      if (!play || !worn) return play;
      const wouldLoseCards = cardsIn(ctx, ctx.me.underTreasure?.zoneId).some((c) => c.instanceId !== play.cardInstanceId);
      return worn.definitionId === 'wooden-ox' && !wouldLoseCards ? play : undefined;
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

// Wooden Ox (late): used only while the bot holds more cards than its hand limit, for a card it would otherwise
// discard: its least useful one. It then moves to the ally with the fewest hand cards, if that is at most 1; else the
// bot keeps it. Never to a foe. The general equip rule wears it.
export const woodenOxRule: BotRule = {
  id: 'wooden-ox',
  play: {
    when: 'late',
    pick: (ctx) =>
      ctx.surplus > 0
        ? ctx.legal.find((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'equipment' && definitionIdOf(ctx.view, a.owner.cardInstanceId) === 'wooden-ox')
        : undefined,
  },
  // Its two questions: which hand card (cards), then which seat receives it (seats).
  select: (ctx, selection) => {
    if (selection.of === 'cards') return leastUseful(ctx.view, ctx.registry, selection.eligibleIds).slice(0, 1);
    const held = (seat: Seat) => handCards(ctx.view, seat).length;
    const [ally] = selection.eligibleIds
      .map((id) => seatOf(ctx.view, id))
      .filter((s): s is Seat => !!s && isAlly(ctx.me, s, ctx.view) && held(s) <= 1)
      .sort((a, b) => held(a) - held(b) || a.index - b.index);
    return ally ? [ally.id] : 'cancel';
  },
};
