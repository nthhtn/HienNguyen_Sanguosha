import type {
  DeckSpecEntry,
  GameModeDefinition,
  GameState,
  ContentRegistry,
  SeatEliminatedEvent,
  GeneralRevealedEvent,
  SkillTrigger,
  CardZone,
  Seat,
  RngState,
} from 'engine';
import { allRevealed, anyRevealed, buildDeck, drawTop, hasDeputyGeneral, shuffle, isInPlay, pairHpSum, printedGeneralId } from 'engine';
import { kingdomWarsCardData } from '../kingdomWarsCards';
import { packCardData, packDeckEntries } from '../packs';
import type { PackPrinting } from '../packs';
import { DEFAULT_DECK_ID, deckFor } from '../decks';
import type { DeckDefinition, DeckId } from '../decks';
import { baseGeneralId, isKingdomWarsGeneralId } from '../generalIds';
import { discardEliminatedSeatTrigger, drawPhaseTrigger, hpDropTriggers, judgmentPhaseTrigger, RESCUE_CARD_IDS, spareDealTrigger } from './commonTriggers';
import { threatenEmperorAsk } from '../cards/threaten-emperor';
import { isAmbitionist } from '../shared/kingdom';
import { lordDeathTrigger, lordRevealTrigger } from './lordTriggers';
import { draw, heal, isHurt } from '../shared/skills';
import { generalRemovedTrigger } from '../shared/removal';
import { areSynergisticPartners } from '../synergisticPartners';

// Public export, kept here for existing importers.
export { RESCUE_CARD_IDS };

// How many Generals each seat is dealt to choose from. Kingdom Wars: 7 at a table of 2-8, 5 at a table of 9-12.
// Identity keeps its own deal: always 5.
export const LARGE_TABLE_MIN_SEATS = 9;
export function generalsPerSeat(seatCount: number, deck: DeckId = DEFAULT_DECK_ID): number {
  if (deck === 'identity') return 5;
  return seatCount >= LARGE_TABLE_MIN_SEATS ? 5 : 7;
}
// Cards drawn for killing an Ambitionist.
const AMBITIONIST_KILL_DRAW = 3;
// A Kingdom Wars table seats at most 12; an Identity table at most 10.
export const MAX_GUOZHAN_SEATS = 12;
const MAX_IDENTITY_SEATS = 10;

// The sorted ids of the Generals a deck deals from: the `kingdomWars:` ones for Kingdom Wars, every other id
// (fillers included) for Identity. A General tagged with an add-on pack is dealt only when that pack is listed. A Lord
// General is never dealt: he replaces the General he is the Lord version of. A Soldier is never dealt either.
export function generalPool(registry: ContentRegistry, deck: DeckId, addOnPackIds: readonly string[] = []): string[] {
  return [...registry.generals]
    .filter(([id, g]) => isKingdomWarsGeneralId(id) === (deck === 'kingdomWars') && g.lordOf === undefined && !g.soldier && (g.pack === undefined || addOnPackIds.includes(g.pack)))
    .map(([id]) => id)
    .sort();
}

// The pool a Guozhan table deals from: the deck's, less the God Generals, who have no Kingdom to pair under and play in Identity only.
const guozhanPool = (registry: ContentRegistry, deck: DeckId, addOnPackIds: readonly string[] = []): string[] =>
  generalPool(registry, deck, addOnPackIds).filter((id) => registry.generals.get(id)?.kingdom !== 'God');

export function guozhanMaxSeats(registry: ContentRegistry, deck: DeckId = DEFAULT_DECK_ID, addOnPackIds: readonly string[] = []): number {
  const poolSize = guozhanPool(registry, deck, addOnPackIds).length;
  // The deal is not monotonic (a 9th seat gets fewer Generals each than an 8th), so take the largest table that fits.
  const cap = deck === 'identity' ? MAX_IDENTITY_SEATS : MAX_GUOZHAN_SEATS;
  for (let seats = cap; seats > 2; seats--) {
    if (seats * generalsPerSeat(seats, deck) <= poolSize) return seats;
  }
  return 2;
}

function hasSameKingdomPair(generalIds: string[], registry: ContentRegistry): boolean {
  const kingdoms = generalIds.map((id) => registry.generals.get(id)!.kingdom);
  return new Set(kingdoms).size < kingdoms.length;
}

// Deals generalsPerSeat(seats, deck) unique generals to each seat from a seeded shuffle of
// the pool. With four kingdoms, five or more candidates always contain a
// same-kingdom pair (pigeonhole); the check guards a future fifth kingdom or a
// smaller deal rather than silently seating an unplayable hand. The Generals
// nobody was dealt are the spare pool (those that deal spare Generals stay out).
function dealCandidates(seatIds: string[], registry: ContentRegistry, poolIds: string[], deck: DeckId, rng: RngState) {
  const { items: pool, rng: afterShuffle } = shuffle(poolIds, rng);
  const candidates: Record<string, string[]> = {};
  const each = generalsPerSeat(seatIds.length, deck);
  seatIds.forEach((seatId, index) => {
    const dealt = pool.slice(index * each, (index + 1) * each);
    if (!hasSameKingdomPair(dealt, registry)) {
      throw new Error(`Seat ${seatId} was dealt no same-kingdom pair: ${dealt.join(', ')}`);
    }
    candidates[seatId] = dealt;
  });
  const spare = pool.slice(seatIds.length * each).filter((id) => !(registry.generals.get(id)?.skills ?? []).some((s) => s.spareGenerals));
  return { candidates, spare, rng: afterShuffle };
}

// Exactly one card per printing in the chosen deck, at every table size: the
// deck holds each card's printed quantity. Big tables lean on the reshuffle.
// A card the registry has no definition for yet is left out of the deal.
// Cards go in registry order, so a deck's order (and with it a seeded shuffle)
// does not depend on how its data file is ordered. A card's copies from the ticked
// add-on packs follow the deck's own.
export function buildDeckSpec(registry: ContentRegistry, deck: DeckDefinition, addOnPackIds: readonly string[] = []): DeckSpecEntry[] {
  const entries = new Map(deck.entries.map((e) => [e.cardId, e]));
  const packEntries = addOnPackIds.flatMap(packDeckEntries);
  const copyOf = (definitionId: string, { suit, rank, alliance }: PackPrinting): DeckSpecEntry => ({ definitionId, suit, rank, ...(alliance ? { alliance } : {}) });
  return [...registry.cards.keys()].flatMap((cardId) => {
    // A card marked outOfDeck (made only by a skill) is never dealt.
    if (registry.cards.get(cardId)?.outOfDeck) return [];
    const entry = entries.get(cardId);
    const added = packEntries.filter((e) => e.cardId === cardId).flatMap((e) => e.printings);
    if (!entry) {
      // The Identity deck holds every playable card, but none that only the Kingdom Wars deck or a pack has;
      // other decks may hold fewer.
      const elsewhere = deck.id !== 'identity' || !!kingdomWarsCardData(cardId) || !!packCardData(cardId);
      if (elsewhere) return added.map((printing) => copyOf(cardId, printing));
    }
    // A card with no printings would silently never be dealt.
    if (!entry || entry.printings.length === 0) throw new Error(`Card "${cardId}" has no printings in the data, so it cannot be put in the deck`);
    return [...entry.printings, ...added].map((printing) => copyOf(cardId, printing));
  });
}

// The first-reveal rule needs a table of at least this many seats.
export const FIRST_REVEAL_MIN_SEATS = 5;

// Whether the reveal just logged is the first time both of `seatId`'s Generals
// stand revealed: a General hidden and revealed again (GeneralHiddenEvent) pays
// no second bonus. With no General of the seat ever hidden, that is every reveal
// that leaves both revealed (as before hiding existed, built states included).
// The replay assumes every hide logs a GeneralHiddenEvent and every reveal a GeneralRevealedEvent.
function firstTimeBothRevealed(state: GameState, seatId: string): boolean {
  const ofSeat = state.log.filter((e) => (e.kind === 'GeneralRevealedEvent' || e.kind === 'GeneralHiddenEvent') && e.seatId === seatId);
  if (!ofSeat.some((e) => e.kind === 'GeneralHiddenEvent')) return true;
  const shown = new Set<string>();
  let times = 0;
  for (const e of ofSeat) {
    if (e.kind === 'GeneralHiddenEvent') {
      shown.delete(e.slot);
    } else if (e.kind === 'GeneralRevealedEvent' && !shown.has(e.slot)) {
      shown.add(e.slot);
      if (shown.size === 2 && !e.onDeath) times++;
    }
  }
  return times === 1;
}

// Common table rules on revealing Generals. Both fire after the reveal is logged.
const revealBonusTriggers: SkillTrigger[] = [
  // Optional rule: the first General revealed at the table draws 2 cards.
  {
    point: 'after:GeneralRevealedEvent',
    condition: (state, subject) =>
      !!state.rules?.firstRevealDraw &&
      state.seats.length >= FIRST_REVEAL_MIN_SEATS &&
      !(subject as GeneralRevealedEvent).onDeath &&
      state.log.filter((e) => e.kind === 'GeneralRevealedEvent' && !e.onDeath).length === 1,
    effect: (_state, subject) => [{ kind: 'DrawCardsEffect', seatId: (subject as GeneralRevealedEvent).seatId, count: 2 }],
  },
  // A combined max HP that was rounded down (the pair's HP sum is odd): revealing
  // the second General draws 1 card.
  {
    point: 'after:GeneralRevealedEvent',
    condition: (state, subject, _owner, registry) => {
      const event = subject as GeneralRevealedEvent;
      if (event.onDeath) return false;
      const generals = state.seats.find((s) => s.id === event.seatId)?.generals;
      if (!generals?.deputy || !allRevealed(generals) || !registry) return false;
      if (!firstTimeBothRevealed(state, event.seatId)) return false;
      // The printed HP of the pair, a removed General's too: a Soldier has none.
      const main = registry.generals.get(printedGeneralId(generals.main));
      const deputy = registry.generals.get(printedGeneralId(generals.deputy));
      return !!main && !!deputy && pairHpSum(main, deputy) % 2 === 1;
    },
    effect: (_state, subject) => [{ kind: 'DrawCardsEffect', seatId: (subject as GeneralRevealedEvent).seatId, count: 1 }],
  },
  // Synergistic Partners (the partnerReward rule): the reveal that leaves both Generals of a listed pair, or a Lord and any Deputy
  // General (a Soldier is none), revealed, the first time only, lets the seat draw 2 cards or recover 1 HP. Recover shows but cannot be
  // picked at full HP. It comes after the Rounding draw, so both resolve.
  {
    point: 'after:GeneralRevealedEvent',
    condition: (state, subject) => {
      const event = subject as GeneralRevealedEvent;
      if (!state.rules?.partnerReward || event.onDeath) return false;
      const generals = state.seats.find((s) => s.id === event.seatId)?.generals;
      if (!generals?.deputy || !allRevealed(generals)) return false;
      if (generals.main.lord) return hasDeputyGeneral(generals) && firstTimeBothRevealed(state, event.seatId);
      // The pair table is the Kingdom Wars deck's: its Generals are seated as `kingdomWars:<id>`, Identity's have no prefix.
      const [main, deputy] = [generals.main.generalDefinitionId, generals.deputy.generalDefinitionId];
      if (!isKingdomWarsGeneralId(main) || !isKingdomWarsGeneralId(deputy)) return false;
      return areSynergisticPartners(baseGeneralId(main), baseGeneralId(deputy)) && firstTimeBothRevealed(state, event.seatId);
    },
    effect: (state, subject) => {
      const seatId = (subject as GeneralRevealedEvent).seatId;
      return [
        {
          kind: 'OpenChoiceEffect',
          choice: {
            id: `partner-reward-${seatId}-${state.log.length}`,
            seatId,
            reason: { kind: 'partner-reward' },
            verb: 'pick',
            options: [
              { id: 'recover', shows: { kind: 'label', text: 'Recover 1 HP' }, effects: [heal(seatId, 1)], ...(isHurt(state, seatId) ? {} : { disabled: true as const }) },
              { id: 'draw', shows: { kind: 'label', text: 'Draw 2 Cards' }, effects: [draw(seatId, 2)] },
            ],
          },
        },
      ];
    },
  },
];

export const guozhanMode: GameModeDefinition = {
  id: 'guozhan',
  maxSeats: (registry, rules) => guozhanMaxSeats(registry, DEFAULT_DECK_ID, rules?.addOnPackIds),

  setup: (seatIds, registry, rng, rules) => {
    const deck = deckFor(rules?.deck);
    const poolIds = guozhanPool(registry, deck.id, rules?.addOnPackIds);
    const limit = guozhanMaxSeats(registry, deck.id, rules?.addOnPackIds);
    if (seatIds.length < 2 || seatIds.length > limit) {
      throw new Error(
        `Guozhan needs between 2 and ${limit} seats with ${poolIds.length} generals; got ${seatIds.length}`
      );
    }
    const { candidates, spare, rng: afterDeal } = dealCandidates(seatIds, registry, poolIds, deck.id, rng);

    const { cards, rng: afterShuffle } = buildDeck(buildDeckSpec(registry, deck, rules?.addOnPackIds), afterDeal);
    // The secret pile under the Treasure slot exists only where the deck can fill the slot.
    const holdsTreasure = cards.some((c) => registry.cards.get(c.definitionId)?.equipSlot === 'treasure');

    // Generals, kingdom and HP are set when each seat resolves its
    // ChooseGeneralsAction during the GeneralSelection phase.
    const seats: Seat[] = seatIds.map((id, index) => ({
      id,
      index,
      kingdom: 'hidden',
      generals: null,
      combinedHp: 0,
      maxCombinedHp: 0,
      hand: { zoneId: `${id}:hand` },
      equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` }, pile: { zoneId: `${id}:pile` }, stash: { zoneId: `${id}:stash` }, stars: { zoneId: `${id}:stars` },
      eliminated: false,
      ...(holdsTreasure ? { underTreasure: { zoneId: `${id}:treasure` } } : {}),
    }));

    let zones: CardZone[] = [
      { id: 'drawPile', kind: 'drawPile' as const, cards },
      { id: 'discardPile', kind: 'discardPile' as const, cards: [] },
      { id: 'processing', kind: 'processing' as const, cards: [] },
      ...seats.flatMap((s) => [
        { id: s.hand.zoneId, kind: 'hand' as const, ownerSeatId: s.id, cards: [] },
        { id: s.equipped.zoneId, kind: 'equip' as const, ownerSeatId: s.id, cards: [] },
        { id: s.judgment.zoneId, kind: 'judgment' as const, ownerSeatId: s.id, cards: [] },
        { id: `${s.id}:pile`, kind: 'pile' as const, ownerSeatId: s.id, cards: [] },
        { id: `${s.id}:stash`, kind: 'pile' as const, ownerSeatId: s.id, cards: [] },
        { id: `${s.id}:stars`, kind: 'pile' as const, ownerSeatId: s.id, secret: true as const, cards: [] },
        ...(s.underTreasure ? [{ id: s.underTreasure.zoneId, kind: 'pile' as const, ownerSeatId: s.id, secret: true as const, cards: [] }] : []),
      ]),
    ];
    let currentRng = afterShuffle;
    for (const s of seats) {
      const drawResult = drawTop(zones, 'drawPile', s.hand.zoneId, 4, currentRng);
      zones = drawResult.zones;
      currentRng = drawResult.rng;
    }

    const state: GameState = {
      seats,
      // Identity names by seat position; the application layer may rename players.
      players: seatIds.map((id, index) => ({ id: `player-${id}`, seatId: id, kind: 'bot' as const, name: `Seat ${index}` })),
      turn: { turnNumber: 1, ownerSeatId: seatIds[0], extraTurnStack: [] },
      phase: 'GeneralSelection',
      zones,
      pendingResponse: null,
      log: [],
      rng: currentRng,
      result: null,
      generalSelection: { candidates },
      spareGenerals: spare,
      ...(rules ? { rules } : {}),
    };
    return { state, rng: currentRng };
  },

  checkWinCondition: (state) => {
    const alive = state.seats.filter(isInPlay);
    const losingSeatIds = state.seats.filter((s) => s.eliminated).map((s) => s.id);
    // Every seat eliminated at once (e.g. a mutual-damage effect): a draw. This
    // must produce a real GameResult — returning null here would mean "the game
    // continues", which for a table with no living seats never terminates.
    if (alive.length === 0) {
      return { endedAt: state.turn.turnNumber, winningSeatIds: [], losingSeatIds };
    }
    if (alive.length === 1) {
      return { endedAt: state.turn.turnNumber, winningSeatIds: [alive[0].id], losingSeatIds };
    }
    // A Kingdom wins once every survivor has decided to play for it. A hidden seat, or an
    // Ambitionist, keeps the game going: nothing forces a hidden seat to reveal.
    const kingdom = alive[0].kingdom;
    if (alive.every((s) => s.allegiance === 'kingdom' && s.kingdom === kingdom)) {
      return {
        endedAt: state.turn.turnNumber,
        winningKingdom: kingdom,
        winningSeatIds: alive.map((s) => s.id),
        losingSeatIds,
      };
    }
    return null;
  },

  // A seat's first reveal (a death reveal too) decides its allegiance: a seat revealing into a Kingdom with no room
  // (kingdomHasRoom) is an Ambitionist. Only a Lord's reveal or death changes it later.
  decideAllegiance: (state, seat) => (isAmbitionist(state, seat) ? 'ambitionist' : 'kingdom'),

  triggers: [
    judgmentPhaseTrigger,
    lordRevealTrigger,
    ...revealBonusTriggers,
    discardEliminatedSeatTrigger,
    threatenEmperorAsk,
    // Kill reward and penalty: the seat whose damage killed another. Another
    // Kingdom (a killer with no revealed General always counts as one) draws one
    // card per living seat of the dead seat's Kingdom, the dead seat included;
    // the same Kingdom discards its whole hand. Qun is one Kingdom like the rest. Only exposed seats count
    // (a face-down seat of the Kingdom does not; the dead seat was shown by its death).
    {
      point: 'after:SeatEliminatedEvent',
      condition: (state, subject) => {
        const { seatId, killerSeatId } = subject as SeatEliminatedEvent;
        return !!killerSeatId && killerSeatId !== seatId && state.seats.some((s) => s.id === killerSeatId && isInPlay(s));
      },
      effect: (state, subject) => {
        const { seatId, killerSeatId } = subject as SeatEliminatedEvent;
        const dead = state.seats.find((s) => s.id === seatId)!;
        const killer = state.seats.find((s) => s.id === killerSeatId)!;
        const revealedAny = !!killer.generals && anyRevealed(killer.generals);
        // An Ambitionist is a group of one: killing one draws 3, and an Ambitionist killer is never "the same Kingdom".
        // (`isAmbitionist` reads the decided allegiance, or works it out from the cap when the seat is not decided yet.)
        if (isAmbitionist(state, dead)) return [{ kind: 'DrawCardsEffect', seatId: killer.id, count: AMBITIONIST_KILL_DRAW }];
        if (revealedAny && !isAmbitionist(state, killer) && killer.kingdom === dead.kingdom) return [{ kind: 'DiscardZoneEffect', zoneId: killer.hand.zoneId }];
        const exposed = (s: Seat) => !!s.generals && anyRevealed(s.generals);
        const count = state.seats.filter((s) => s.kingdom === dead.kingdom && s.allegiance !== 'ambitionist' && (s.id === dead.id || (isInPlay(s) && exposed(s)))).length;
        return [{ kind: 'DrawCardsEffect', seatId: killer.id, count }];
      },
    },
    lordDeathTrigger,
    drawPhaseTrigger,
    spareDealTrigger,
    ...hpDropTriggers('after:DamageDealtEvent'),
    ...hpDropTriggers('after:HpLostEvent'),
    generalRemovedTrigger,
  ],
};
