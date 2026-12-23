import { isChained } from 'engine';
import type { Seat } from 'engine';
import type { BotRule, BotRuleContext } from './registry';
import { byRank, isFoe, isTarget, playsOf, seatOf, untargetedPlay } from './tools';

// The Strategic Advantage cards the bot knows. Allies, foes and targets are as in tools.ts.

const wornCount = (ctx: BotRuleContext, seat: Seat) => ctx.view.zones.find((z) => z.id === seat.equipped.zoneId)?.cards.length ?? 0;
const targetSeats = (ctx: BotRuleContext, targets: { kind: string; seatId?: string }[]): Seat[] =>
  targets.map((t) => seatOf(ctx.view, t.seatId)).filter((s): s is Seat => !!s);

// Drowning (early): at the target wearing the most cards. As the target: the damage at 3 HP or more with 2 or
// more cards worn, else the equipment is discarded.
export const drowningRule: BotRule = {
  id: 'drowning',
  play: {
    when: 'early',
    pick: (ctx) =>
      playsOf(ctx, ctx.legal, 'drowning')
        .map((p) => ({ p, target: targetSeats(ctx, p.targets)[0] }))
        .filter((t) => !!t.target && isTarget(ctx, t.target) && wornCount(ctx, t.target) > 0)
        .sort((x, y) => wornCount(ctx, y.target) - wornCount(ctx, x.target) || byRank(ctx)(x.target, y.target))[0]?.p,
  },
  choose: (ctx) => (ctx.me.combinedHp >= 3 && wornCount(ctx, ctx.me) >= 2 ? 'drowning-damage' : 'drowning-discard'),
};

// Fight Together (late): on the group where unchained foes outnumber unchained allies, the bot counted as an
// ally (by the widest margin if both do), else Recast. A chained member only draws, so it is not counted.
export const fightTogetherRule: BotRule = {
  id: 'fight-together',
  play: {
    when: 'late',
    pick: (ctx) => {
      const plays = playsOf(ctx, ctx.legal, 'fight-together');
      const margin = (seats: Seat[]) =>
        seats.filter((s) => !isChained(ctx.view, s.id)).reduce((n, s) => n + (isFoe(ctx, s) ? 1 : -1), 0);
      const best = plays
        .filter((p) => p.targets.length > 0)
        .map((p) => ({ p, margin: margin(targetSeats(ctx, p.targets)) }))
        .sort((x, y) => y.margin - x.margin)[0];
      return best && best.margin > 0 ? best.p : untargetedPlay(plays);
    },
  },
};

// Alliance Feast (early): on the smallest Kingdom made only of targets (so never one with an ally, or with a
// seat the bot holds fire on). As a target: recovers when hurt, else draws.
export const allianceFeastRule: BotRule = {
  id: 'alliance-feast',
  play: {
    when: 'early',
    pick: (ctx) =>
      playsOf(ctx, ctx.legal, 'alliance-feast')
        // The user heads every list; the rest is the chosen Kingdom.
        .map((p) => ({ p, theirs: targetSeats(ctx, p.targets).filter((s) => s.id !== ctx.me.id) }))
        .filter((t) => t.theirs.length > 0 && t.theirs.every((s) => isTarget(ctx, s)))
        .sort((x, y) => x.theirs.length - y.theirs.length)[0]?.p,
  },
  choose: (ctx) => (ctx.me.combinedHp < ctx.me.maxCombinedHp ? 'feast-recover' : 'feast-draw'),
};

// Breastplate: always used, as the damage asked about would take all the wearer's HP.
export const breastplateRule: BotRule = {
  id: 'breastplate',
  wantsToUse: () => true,
};
