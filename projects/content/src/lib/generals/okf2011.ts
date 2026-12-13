import type { CardInstance, CardMovedEvent, ContentRegistry, DamageDealtEvent, Effect, GameState, HpLostEvent, SkillDefinition } from 'engine';
import { requireZoneOfKind } from 'engine';
import type { GeneralSkillSet } from './types';
import { stopsSha } from '../shared/armor';
import { ask, draw, equipZoneId, handZoneId, isLastMoveOfStep, isLiving, on, used } from '../shared/skills';
import { handOf } from '../shared/queries';

// The OKF 2011 Generals' skills (OKF 2011 Cao Zhi rules spec). Every skill acts for the `owner` the engine passes
// in: the same General can sit at two seats in tests, so a skill must never find "its" seat by searching for its id.

const damagedSeatId = (event: DamageDealtEvent) => (event.damage.target.kind === 'seat' ? event.damage.target.seatId : null);
const isFaceDown = (state: GameState, seatId: string) => !!state.seats.find((s) => s.id === seatId)?.faceDown;

// The seat that judged `card`, from the log: the judgment shown for it, or the judgment a changer replaced it in.
function judgeOf(state: GameState, card: CardInstance): string | null {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'JudgmentEvent' && entry.card.instanceId === card.instanceId) return entry.seatId;
    if (entry.kind === 'JudgmentChangedEvent' && (entry.card.instanceId === card.instanceId || entry.replaced.instanceId === card.instanceId)) return entry.judgedSeatId;
  }
  return null;
}

// The club cards of the discard that has just ended, which Fallen Bloom may take: the unbroken run of cards moved to
// the discard pile at the end of the log, that are still in it and were not Cao Zhi's, a used card's or a Compete's.
// A used card goes from the hand to the pile right behind its CardPlayedEvent, a Compete's cards right behind their
// CardShownEvents; neither is a discard (a Recast is a play, so it is a used card too). A judgment card counts for
// the seat that judged. This is the log reading Kingdom Wars Comity uses: the engine gives a move no reason.
function bloomCards(state: GameState, ownerSeatId: string): string[] {
  const pile = requireZoneOfKind(state.zones, 'discardPile');
  const run: CardMovedEvent[] = [];
  let i = state.log.length - 1;
  for (; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'CardMovedEvent' && entry.toZoneId === pile.id) run.unshift(entry);
    else break;
  }
  const notDiscards = new Set<string>();
  for (; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'CardShownEvent') notDiscards.add(entry.card.instanceId);
    else {
      if (entry.kind === 'CardPlayedEvent') entry.card.physical.forEach((c) => notDiscards.add(c.instanceId));
      break;
    }
  }
  return run
    .filter((event) => {
      if (event.card?.suit !== 'club' || notDiscards.has(event.cardInstanceId) || !pile.cards.some((c) => c.instanceId === event.cardInstanceId)) return false;
      const from = state.zones.find((z) => z.id === event.fromZoneId);
      if (from?.kind === 'processing') {
        const judge = judgeOf(state, event.card);
        return judge !== null && judge !== ownerSeatId;
      }
      return from?.ownerSeatId !== undefined && from.ownerSeatId !== ownerSeatId;
    })
    .map((event) => event.cardInstanceId);
}

// Fallen Bloom (may): when another character's club card goes to the discard pile (discarded, or flipped as a
// judgment, or from a dead seat), he may take it into his hand. One ask per instance, taking every club card of it.
export const fallenBloom: SkillDefinition = {
  id: 'fallen-bloom',
  triggers: [
    on<CardMovedEvent>('after:CardMovedEvent', {
      condition: (state, event, owner) => {
        if (!isLiving(state, owner.seatId) || !isLastMoveOfStep(state, event)) return false;
        // A run of discards queued as separate effects goes on while the next one is another move to the pile.
        const pileId = requireZoneOfKind(state.zones, 'discardPile').id;
        const next = state.resolutionQueue?.[0];
        if (next?.kind === 'MoveCardEffect' && next.toZoneId === pileId) return false;
        return bloomCards(state, owner.seatId).length > 0;
      },
      effect: (state, _event, owner): Effect[] => {
        const pileId = requireZoneOfKind(state.zones, 'discardPile').id;
        const hand = handZoneId(state, owner.seatId);
        const take: Effect[] = bloomCards(state, owner.seatId).map((cardInstanceId) => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId: hand, onlyFrom: pileId }));
        return [ask(owner, [used(owner), ...take])];
      },
    }),
  ],
};

// Wine Poems. Face up, he may turn face down to use Wine with no card: in his Play Phase (Wine's turn limit applies) or
// in his own dying round (the rescue Wine). Taking damage while face down, he may turn face up once it resolves.
export const winePoems: SkillDefinition = {
  id: 'wine-poems',
  conversions: [
    {
      id: 'wine-poems',
      as: 'wine',
      cards: 0,
      when: 'both',
      payable: (state, seatId) => isLiving(state, seatId) && !isFaceDown(state, seatId),
      cost: (_state, seatId): Effect[] => [{ kind: 'TurnFaceDownEffect', seatId }],
    },
  ],
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => damagedSeatId(event) === owner.seatId && isLiving(state, owner.seatId) && isFaceDown(state, owner.seatId),
      effect: (_state, _event, owner): Effect[] => [ask(owner, [used(owner), { kind: 'TurnFaceUpEffect', seatId: owner.seatId }])],
    }),
  ],
};

const wearsArmor = (state: GameState, seatId: string, registry: ContentRegistry): boolean =>
  (state.zones.find((z) => z.id === equipZoneId(state, seatId))?.cards ?? []).some((c) => registry.cards.get(c.definitionId)?.equipSlot === 'armor');

// Heavy Resolve (compulsory): while his armor slot is empty, a black Sha has no effect on him. It acts at the Sha's
// armor step, as Black Shield does; unlike armor it is not turned off by an attacker's Black Pommel. A Sha with no
// colour still hits.
export const heavyResolve: SkillDefinition = {
  id: 'heavy-resolve',
  compulsory: true,
  triggers: [stopsSha('heavy-resolve', (card) => card.colour === 'black', { armor: false, when: (state, seatId, registry) => !wearsArmor(state, seatId, registry) })],
};

type DamageStep = Extract<Effect, { kind: 'DamageEffect' }>;

// Unfeeling (compulsory): every damage her seat deals is applied as the target losing that much HP. Rewriting the
// effect ahead of its application means nothing records damage: it has no nature (so no chain), reaches no
// damage reaction, and the dying round it may cause names no killer (so no kill reward or penalty).
export const unfeeling: SkillDefinition = {
  id: 'unfeeling',
  compulsory: true,
  triggers: [
    on<DamageStep>('before:DamageEffect', {
      condition: (_state, { damage }, owner) => damage.source?.kind === 'seat' && damage.source.seatId === owner.seatId && damage.target.kind === 'seat' && damage.amount > 0,
      effect: (_state, { damage }, owner): Effect[] => [
        { kind: 'LoseHpEffect', seatId: (damage.target as { seatId: string }).seatId, amount: damage.amount, abilityId: owner.skillId },
      ],
    }),
  ],
};

// The cards `seatId` is short of her lost HP (0 when her hand is at least as large).
function shortOfLostHp(state: GameState, seatId: string): number {
  const seat = state.seats.find((s) => s.id === seatId);
  return seat ? Math.max(0, seat.maxCombinedHp - seat.combinedHp - handOf(state, seatId).length) : 0;
}

// Whether `event` is the last card to leave `seatId`'s hand in its instance: one effect moving several cards, or
// moves queued right behind it, ask once (as Continuation's lastOfInstance does for the equipment area).
function lastLeavingHand(state: GameState, event: CardMovedEvent, seatId: string): boolean {
  const hand = handZoneId(state, seatId);
  const at = state.log.lastIndexOf(event);
  if (at >= 0 && state.log.slice(at + 1).some((e) => e.kind === 'CardMovedEvent' && e.fromZoneId === hand && e.toZoneId !== hand)) return false;
  const inHand = handOf(state, seatId);
  for (const item of state.resolutionQueue ?? []) {
    if (item.kind !== 'MoveCardEffect') break;
    if (item.toZoneId !== hand && inHand.some((c) => c.instanceId === item.cardInstanceId)) return false;
  }
  return true;
}

// Mourning (may): when her hand is smaller than her lost HP, she may draw up to her lost HP. Asked once per instance
// of cards leaving her hand, and when damage or plain HP loss makes her lost HP outgrow her hand. Not in her own
// Discard Phase. A used Peach leaves her hand before it heals, so it is asked at the lower HP.
export const mourning: SkillDefinition = {
  id: 'mourning',
  triggers: [
    on<CardMovedEvent>('after:CardMovedEvent', {
      condition: (state, event, owner) => event.fromZoneId === handZoneId(state, owner.seatId) && event.toZoneId !== event.fromZoneId && mourningDue(state, owner.seatId) && lastLeavingHand(state, event, owner.seatId),
      effect: (state, _event, owner): Effect[] => [ask(owner, [used(owner), draw(owner.seatId, shortOfLostHp(state, owner.seatId))])],
    }),
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => damagedSeatId(event) === owner.seatId && mourningDue(state, owner.seatId),
      effect: (state, _event, owner): Effect[] => [ask(owner, [used(owner), draw(owner.seatId, shortOfLostHp(state, owner.seatId))])],
    }),
    on<HpLostEvent>('after:HpLostEvent', {
      condition: (state, event, owner) => event.seatId === owner.seatId && mourningDue(state, owner.seatId),
      effect: (state, _event, owner): Effect[] => [ask(owner, [used(owner), draw(owner.seatId, shortOfLostHp(state, owner.seatId))])],
    }),
  ],
};

const mourningDue = (state: GameState, seatId: string): boolean =>
  isLiving(state, seatId) && !(state.phase === 'Discard' && state.turn.ownerSeatId === seatId) && shortOfLostHp(state, seatId) > 0;

export const OKF_2011_GENERALS: GeneralSkillSet[] = [{ id: 'cao-zhi', skills: [fallenBloom, winePoems] }, { id: 'yu-jin', skills: [heavyResolve] }, { id: 'zhang-chunhua', skills: [unfeeling, mourning] }];
