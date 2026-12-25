import type { GameState, Seat } from 'engine';
import { handCards, isAlly } from './helpers';
import { readsDeals } from './identity';
import type { WuxieReason } from './responses';

// How an Identity bot protects the Lord: a Loyalist always, the Traitor while the Lord is still his ally.

// Tools worth a bot's last Wuxie when they land on the Lord, and those worth only a spare one.
const DANGEROUS_TOOLS = new Set(['duel', 'blaze', 'capture', 'starvation', 'lightning', 'barbarians', 'hail-of-arrows']);
const COSTLY_TOOLS = new Set(['steal', 'break']);
const MASS_ATTACKS = new Set(['barbarians', 'hail-of-arrows']);
const COUNTER_CARDS = new Set(['wuxie', 'wuxie-guo']);

// The living Lord `me` protects, if any. Nobody on a view read the old way, so the frozen policies are unchanged.
export function guardsLord(view: GameState, me: Seat): Seat | undefined {
  if (!readsDeals(view) || (me.role !== 'loyalist' && me.role !== 'traitor')) return undefined;
  const lord = view.seats.find((s) => s.role === 'lord' && !s.eliminated);
  return lord && isAlly(me, lord, view) ? lord : undefined;
}

// Whether a mass attack could kill the Lord `me` protects.
export function massAttackRisksLord(view: GameState, me: Seat): boolean {
  const lord = guardsLord(view, me);
  return !!lord && lord.combinedHp <= 1;
}

// Whether to spend a Wuxie on a Tool that lands on the Lord.
export function wuxieForLord(view: GameState, me: Seat, reason: WuxieReason): boolean {
  const lord = guardsLord(view, me);
  if (!lord || reason.target.kind !== 'seat' || reason.target.seatId !== lord.id) return false;
  const tool = reason.tool.as;
  // A friend's Tool is his own choice, unless it is a mass attack that could kill the Lord. A delayed Tool is judged with
  // the Lord himself as its user, whoever placed it, so then there is no friend to respect.
  const user = view.seats.find((s) => s.id === reason.toolUserSeatId);
  if (user && user.id !== lord.id && isAlly(me, user, view)) return MASS_ATTACKS.has(tool) && massAttackRisksLord(view, me);
  if (DANGEROUS_TOOLS.has(tool)) return true;
  return COSTLY_TOOLS.has(tool) && handCards(view, me).filter((c) => COUNTER_CARDS.has(c.definitionId)).length >= 2;
}
