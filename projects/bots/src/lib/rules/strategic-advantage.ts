import { isChained, usableHandCards } from 'engine';
import type { GameState, Seat } from 'engine';
import { shaTargetIds } from 'content';
import { isEquipUpgrade } from '../card-play';
import { handCards, isShaCard, leastUseful } from '../helpers';
import type { BotRule, BotRuleContext } from './registry';
import { byRank, eligibleSeatIds, isFoe, isTarget, pickedPlay, playsOf, seatOf, spreadsToOwnSide, untargetedPlay } from './tools';

// The Strategic Advantage cards the bot knows. Allies, foes and targets are as in tools.ts.

const wornCount = (ctx: BotRuleContext, seat: Seat) => ctx.view.zones.find((z) => z.id === seat.equipped.zoneId)?.cards.length ?? 0;
const targetSeats = (ctx: BotRuleContext, targets: { kind: string; seatId?: string }[]): Seat[] =>
  targets.map((t) => seatOf(ctx.view, t.seatId)).filter((s): s is Seat => !!s);

// Drowning (early): at the target wearing the most cards, passing over one whose damage would chain to the bot's
// side. As the target: the damage at 3 HP or more with 2 or more cards worn, unless it would chain to an ally;
// else the equipment is discarded.
export const drowningRule: BotRule = {
  id: 'drowning',
  play: {
    when: 'early',
    pick: (ctx) =>
      playsOf(ctx, ctx.legal, 'drowning')
        .map((p) => ({ p, target: targetSeats(ctx, p.targets)[0] }))
        .filter((t) => !!t.target && isTarget(ctx, t.target) && !spreadsToOwnSide(ctx, t.target) && wornCount(ctx, t.target) > 0)
        .sort((x, y) => wornCount(ctx, y.target) - wornCount(ctx, x.target) || byRank(ctx)(x.target, y.target))[0]?.p,
  },
  choose: (ctx) => (ctx.me.combinedHp >= 3 && wornCount(ctx, ctx.me) >= 2 && !spreadsToOwnSide(ctx, ctx.me) ? 'drowning-damage' : 'drowning-discard'),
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

// Iron Armor: preferred (ARMOR_ORDER). Worn before the general equip rule, so it takes an empty slot ahead of
// another armor in hand, and replaces a worse one.
export const ironArmorRule: BotRule = {
  id: 'iron-armor',
  play: {
    when: 'equip',
    pick: (ctx) => {
      const worn = (ctx.view.zones.find((z) => z.id === ctx.me.equipped.zoneId)?.cards ?? []).map((c) => c.definitionId);
      const armorWorn = worn.some((id) => ctx.registry.cards.get(id)?.equipSlot === 'armor');
      return !armorWorn || isEquipUpgrade(ctx.registry, 'iron-armor', worn) ? untargetedPlay(playsOf(ctx, ctx.legal, 'iron-armor')) : undefined;
    },
  },
};

// Breastplate: always used, as the damage asked about would take all the wearer's HP.
export const breastplateRule: BotRule = {
  id: 'breastplate',
  wantsToUse: () => true,
};

// Lure Tiger (early): only to bring a target into Sha range, when none is there and the bot holds a Sha it has not
// used this turn. The fewest seats that do it, in turn order; the lured seats themselves cannot be hit.
export const lureTigerRule: BotRule = {
  id: 'lure-tiger',
  play: {
    when: 'early',
    pick: (ctx) => {
      const { view, me, registry } = ctx;
      if ((view.turn.cardPlays?.['sha'] ?? 0) > 0 || !usableHandCards(view, me.id).some((c) => isShaCard(registry, c.definitionId))) return undefined;
      const inRange = (state: GameState) => shaTargetIds(state, me.id, registry).some((id) => isTarget(ctx, seatOf(state, id)!));
      if (inRange(view)) return undefined;
      const without = (ids: string[]) => ({ ...view, turn: { ...view.turn, away: [...(view.turn.away ?? []), ...ids] } });
      const plays = playsOf(ctx, ctx.offered, 'lure-tiger');
      const eligible = eligibleSeatIds(plays);
      const picks = [...eligible.map((id) => [id]), ...eligible.flatMap((a, i) => eligible.slice(i + 1).map((b) => [a, b]))];
      const best = picks.find((ids) => inRange(without(ids)));
      return best && pickedPlay(plays, best);
    },
  },
};

// Burning Camps (early): when more targets than allies burn, the bot an ally itself. Never when it could die of it,
// nor when a chained target would pass the fire to its side.
export const burningCampsRule: BotRule = {
  id: 'burning-camps',
  play: {
    when: 'early',
    pick: (ctx) =>
      playsOf(ctx, ctx.legal, 'burning-camps').find((p) => {
        const burnt = targetSeats(ctx, p.targets);
        if (ctx.me.combinedHp <= 1 && burnt.some((s) => s.id === ctx.me.id)) return false;
        if (burnt.some((s) => spreadsToOwnSide(ctx, s))) return false;
        return burnt.filter((s) => isTarget(ctx, s)).length > burnt.filter((s) => !isFoe(ctx, s)).length;
      }),
  },
};

// Imperial Order (early): whenever its targets are not the bot nor an ally known to it. As a target: reveals (Main
// first), else discards its least useful Equipment, else loses 1 HP.
export const imperialOrderRule: BotRule = {
  id: 'imperial-order',
  play: {
    when: 'early',
    pick: (ctx) =>
      playsOf(ctx, ctx.legal, 'imperial-order').find((p) => {
        const targets = targetSeats(ctx, p.targets);
        return targets.some((s) => isFoe(ctx, s)) && !targets.some((s) => s.id === ctx.me.id);
      }),
  },
  choose: (_ctx, choice) => ['order-reveal-main', 'order-reveal-deputy', 'order-discard', 'order-lose-hp'].find((id) => choice.options.some((o) => o.id === id && !o.disabled)),
  select: (ctx, selection) => leastUseful(ctx.view, ctx.registry, selection.eligibleIds).slice(0, 1),
};

// Threaten Emperor (last): when a hand card besides it will be left to discard. Then it discards its least useful one.
export const threatenEmperorRule: BotRule = {
  id: 'threaten-emperor',
  play: { when: 'last', pick: (ctx) => (handCards(ctx.view, ctx.me).length > 1 ? playsOf(ctx, ctx.legal, 'threaten-emperor')[0] : undefined) },
  select: (ctx, selection) => leastUseful(ctx.view, ctx.registry, selection.eligibleIds).slice(0, 1),
};
