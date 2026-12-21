import type { ContentRegistry, GameState, Seat } from 'engine';
import { isInPlay } from 'engine';
import { dangerOf } from './danger';
import { HOLD_FIRE, RankerFactory, TargetRanker } from './helpers';
import { isDangerous, leadingForceOf, relationOf, seatDanger } from './table';
import { identityRankFor } from './identity-rank';
import { isIdentityView } from './identity';
import { isLandlordView, landlordAlly } from './landlord';
import { hulaoGateAlly, isHulaoGateView } from './hulaoGate';
import { TABLE_WEIGHTS } from './table-weights';
import { hostileActs } from './targeting';

export { TABLE_WEIGHTS };

// Damage is taken as 1: a Sha or Duel.
const DAMAGE = 1;
// A truce partner below this HP is never attacked.
const TRUCE_FIRE_HP = 3;

// Rule 6. A truce partner is HOLD_FIRE unless it has 3 HP or more and is dangerous; it then ranks below every
// leading-force seat: its score is capped just under the lowest leading-force score on the table, whatever the
// weights or the General value table make the scores. Allies and the bot itself are filtered out by the callers.
export function tableRankFor(registry: ContentRegistry): TargetRanker {
  const danger = dangerOf(registry);
  const w = TABLE_WEIGHTS;
  // A seat's score from its own numbers; `leading` is whether it belongs to the leading force.
  const scoreOf = (view: GameState, me: Seat, target: Seat, targetDanger: number, leading: boolean): number => {
    let score = target.combinedHp * w.perHp + target.index * w.seatOrder;
    if (leading) score += w.leader;
    if (target.combinedHp <= DAMAGE) score += w.kill;
    score += targetDanger * w.perDanger;
    score += Math.min(hostileActs(view, me, target), w.threatCap) * w.threat;
    return score;
  };
  const dangerAt = (view: GameState, seat: Seat) => seatDanger(view, seat, registry, danger);
  const identity = identityRankFor(registry);
  return (view, me, target) => {
    // Landlord: the Peasants are one side against the Landlord; an ally is never aimed at.
    if (isLandlordView(view, me)) return landlordAlly(me, target) ? HOLD_FIRE : scoreOf(view, me, target, dangerAt(view, target), target.role === 'landlord');
    // Hulao Gate: Lü Bu against the three Allies; an ally, or a seat out of play (retreating), is never aimed at.
    if (isHulaoGateView(view, me)) return hulaoGateAlly(me, target) || !isInPlay(target) ? HOLD_FIRE : scoreOf(view, me, target, dangerAt(view, target), target.role === 'lubu');
    if (isIdentityView(view, me)) return identity(view, me, target);
    const targetDanger = dangerAt(view, target);
    const leader = leadingForceOf(view);
    if (relationOf(view, me, target) !== 'truce') return scoreOf(view, me, target, targetDanger, !!leader?.seatIds.includes(target.id));
    if (!(target.combinedHp >= TRUCE_FIRE_HP && isDangerous(targetDanger))) return HOLD_FIRE;
    // A truce exists only while a leader does.
    const leaderSeats = view.seats.filter((s) => leader?.seatIds.includes(s.id));
    const lowestLeader = Math.min(...leaderSeats.map((s) => scoreOf(view, me, s, dangerAt(view, s), true)));
    return Math.min(scoreOf(view, me, target, targetDanger, false), lowestLeader - 1);
  };
}

// The Part 2 challenger's ranker, built per decision from the registry the policy is given.
export const tableRank: RankerFactory = { forRegistry: tableRankFor };
