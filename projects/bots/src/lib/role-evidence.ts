import type { CardMovedEvent, CardPlayedEvent, DamageDealtEvent, GameState } from 'engine';

// What the public log says about sides: who attacked or helped whom. Pure, and it imports nothing else from this
// package (helpers imports identity.ts, which reads this file).

export type ActKind = 'hostile' | 'help';
export interface RoleAct {
  actorId: string;
  targetId: string;
  kind: ActKind;
}

// Cards that attack a seat their player chose. Mass cards and Lightning choose nobody.
const HOSTILE_CARDS = new Set(['sha', 'fire-attack', 'lightning-attack', 'duel', 'blaze', 'steal', 'break', 'capture', 'starvation']);
const TAKING_CARDS = new Set(['steal', 'break']);
const COUNTER_CARDS = new Set(['wuxie', 'wuxie-guo']);
// What cancelling a Tool says: stopping a harmful one helps its target, stopping a helpful one harms it.
const HARMFUL_TOOLS = new Set(['barbarians', 'hail-of-arrows', 'duel', 'blaze', 'steal', 'break', 'capture', 'lightning', 'starvation', 'coerce']);
const HELPFUL_TOOLS = new Set(['draw-two', 'peach-garden', 'harvest']);

const seatTarget = (target: { kind: string; seatId?: string } | null | undefined): string | undefined => (target?.kind === 'seat' ? target.seatId : undefined);

// Every act of every seat, in log order and uncapped. `judgmentZoneIds` are the seats' judgment areas: a Steal or Break
// that takes a delayed Tool out of one frees its target, so it is help.
export function roleActs(log: NonNullable<GameState['log']>, judgmentZoneIds: ReadonlySet<string> = new Set()): RoleAct[] {
  const acts: RoleAct[] = [];
  // The Steal or Break being resolved, until another card is played or the phase changes.
  let taking: RoleAct | undefined;
  // The latest play of each physical card, to name the Tool a Wuxie cancelled.
  const playedAs = new Map<string, string>();
  const add = (actorId: string | undefined, targetId: string | undefined, kind: ActKind): void => {
    if (actorId && targetId && actorId !== targetId) acts.push({ actorId, targetId, kind });
  };
  for (const event of log) {
    if (event.kind === 'DamageDealtEvent') {
      const { damage } = event as DamageDealtEvent;
      // A card's damage says nothing its play did not say already.
      if (damage.amount > 0 && !damage.cause?.card) add(seatTarget(damage.source), seatTarget(damage.target), 'hostile');
    } else if (event.kind === 'PhaseChangedEvent') {
      taking = undefined;
    } else if (event.kind === 'CardMovedEvent') {
      if (taking && judgmentZoneIds.has((event as CardMovedEvent).fromZoneId)) taking.kind = 'help';
    } else if (event.kind === 'CardPlayedEvent') {
      const { seatId, card, targets, inResponseTo } = event as CardPlayedEvent;
      if (!inResponseTo) taking = undefined;
      if (card.as === 'peach') {
        add(seatId, inResponseTo?.dyingSeatId ?? seatTarget(targets[0]), 'help');
      } else if (COUNTER_CARDS.has(card.as)) {
        const tool = playedAs.get(inResponseTo?.cardInstanceId ?? '');
        if (tool && HARMFUL_TOOLS.has(tool)) add(seatId, inResponseTo?.targetSeatId, 'help');
        else if (tool && HELPFUL_TOOLS.has(tool)) add(seatId, inResponseTo?.targetSeatId, 'hostile');
      } else if (!inResponseTo && card.as === 'coerce') {
        add(seatId, seatTarget(targets[1]), 'hostile'); // the seat its Sha is demanded on, not the weapon's holder
      } else if (!inResponseTo && !card.noWuxie && HOSTILE_CARDS.has(card.as)) {
        // `noWuxie` marks the Duel that Sow Discord makes a seat use: that seat chose nothing.
        for (const target of targets) add(seatId, seatTarget(target), 'hostile');
        if (TAKING_CARDS.has(card.as)) taking = acts.at(-1);
      }
      for (const physical of card.physical) playedAs.set(physical.instanceId, card.as);
    }
  }
  return acts;
}
