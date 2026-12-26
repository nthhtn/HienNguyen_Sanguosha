import type { ContentRegistry, GameState, Seat } from 'engine';
import { dangerOf } from './danger';
import { HOLD_FIRE, TargetRanker } from './helpers';
import { hostileActsAgainstLord, knownRoleOf, readsDeals, stanceOf } from './identity';
import { hasActedAgainst, roleChances } from './role-deals';
import { ROLE_READING } from './role-weights';
import { TABLE_WEIGHTS } from './table-weights';
import { seatDanger } from './table';
import { hostileActs } from './targeting';

// Whom an Identity bot attacks. Role terms sit on top of the shared TABLE_WEIGHTS terms (no leading force here).
export const IDENTITY_WEIGHTS = {
  lordForRebel: 1000, // a Rebel's target above all others
  lastLord: 1000, // the Traitor's target once the Lord is the last other seat
  likelyRebel: 300, // a Lord, Loyalist or Traitor's first targets
  likelyLoyal: 300, // a Rebel's next targets after the Lord
} as const;

const DAMAGE = 1;

// The role term on a view read by role deals: the target's chances instead of a stance.
function dealsTerm(view: GameState, me: Seat, target: Seat, lastOther: boolean): number {
  const isLord = knownRoleOf(view, me, target) === 'lord';
  const chances = roleChances(view, me, target);
  const r = ROLE_READING;
  switch (me.role) {
    case 'lord':
    case 'loyalist': {
      if (isLord) return HOLD_FIRE;
      const lordId = view.seats.find((s) => s.role === 'lord')?.id ?? me.id;
      const limit = hasActedAgainst(view, target, [lordId, me.id]) ? r.provokedHoldLoyal : r.holdLoyal;
      return chances.loyalist >= limit && !lastOther ? HOLD_FIRE : chances.rebel * r.rebelTerm + chances.traitor * r.traitorTerm;
    }
    case 'rebel':
      if (isLord) return IDENTITY_WEIGHTS.lordForRebel;
      return chances.loyalist < r.rebelTargetsLoyal && !lastOther ? HOLD_FIRE : chances.loyalist * r.loyalTerm;
    case 'traitor':
      if (isLord) return lastOther ? IDENTITY_WEIGHTS.lastLord : HOLD_FIRE;
      return chances.rebel * r.rebelTerm;
    default:
      return 0;
  }
}

// HOLD_FIRE overrides every term. Allies and the bot itself are filtered out by the callers, but a seat that
// is an ally by the role rules is held anyway. The one living other seat is never held (the final duel).
export function identityRankFor(registry: ContentRegistry): TargetRanker {
  const danger = dangerOf(registry);
  const w = TABLE_WEIGHTS;
  const r = IDENTITY_WEIGHTS;
  const usual = (view: GameState, me: Seat, target: Seat): number => {
    let score = target.combinedHp * w.perHp + target.index * w.seatOrder;
    if (target.combinedHp <= DAMAGE) score += w.kill;
    score += seatDanger(view, target, registry, danger) * w.perDanger;
    score += Math.min(hostileActs(view, me, target), w.threatCap) * w.threat;
    return score;
  };
  // The role term for a target, or HOLD_FIRE.
  const roleTerm = (view: GameState, me: Seat, target: Seat, lastOther: boolean): number => {
    const isLord = knownRoleOf(view, me, target) === 'lord';
    const stance = stanceOf(view, me, target);
    const hitLord = hostileActsAgainstLord(view, target) > 0 || hostileActs(view, me, target) > 0;
    switch (me.role) {
      case 'lord':
      case 'loyalist':
        if (isLord) return HOLD_FIRE;
        if (stance === 'rebel') return r.likelyRebel;
        if (stance === 'loyal') return lastOther ? 0 : HOLD_FIRE;
        return hitLord || lastOther ? 0 : HOLD_FIRE;
      case 'rebel':
        if (isLord) return r.lordForRebel;
        if (stance === 'loyal') return r.likelyLoyal;
        return lastOther ? 0 : HOLD_FIRE;
      case 'traitor': {
        if (isLord) return lastOther ? r.lastLord : HOLD_FIRE;
        return stance === 'rebel' ? r.likelyRebel : 0;
      }
      default:
        return 0;
    }
  };
  return (view, me, target) => {
    const others = view.seats.filter((s) => !s.eliminated && s.id !== me.id);
    const lastOther = others.length === 1 && others[0].id === target.id;
    const term = readsDeals(view) ? dealsTerm(view, me, target, lastOther) : roleTerm(view, me, target, lastOther);
    return term === HOLD_FIRE ? HOLD_FIRE : term + usual(view, me, target);
  };
}
