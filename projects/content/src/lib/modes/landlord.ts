import type { CardZone, Effect, GameModeDefinition, GameState, GeneralsChosenEvent, Seat, SkillTrigger } from 'engine';
import { buildDeck, drawTop, shuffle } from 'engine';
import { deckFor } from '../decks';
import { buildDeckSpec } from './guozhan';
import { identityPool } from './identity';
import { discardEliminatedSeatTrigger, drawPhaseTrigger, hpDropTriggers, judgmentPhaseTrigger, spareDealTrigger } from './commonTriggers';
import { landlordResult, LANDLORD_SEATS } from './landlordRules';

// The skills the Landlord gains once its General is chosen (their definitions are in the registry's `skills`).
export const LANDLORD_SKILL_IDS = ['soar', 'domineer'] as const;

// Candidates: the Landlord is dealt 5, each Peasant 3 once the Landlord has chosen.
const LANDLORD_CANDIDATES = 5;
const PEASANT_CANDIDATES = 3;
// The Landlord's extra max HP (and HP).
const LANDLORD_HP_BONUS = 1;

// When the Landlord's General is chosen: +1 max HP and HP, then Soar and Domineer on the Main General.
const landlordBonusTrigger: SkillTrigger = {
  point: 'after:GeneralsChosenEvent',
  condition: (state, subject) => state.seats.find((s) => s.id === (subject as GeneralsChosenEvent).seatId)?.role === 'landlord',
  effect: (_state, subject): Effect[] => {
    const seatId = (subject as GeneralsChosenEvent).seatId;
    return [
      { kind: 'GrantMaxHpEffect', seatId, amount: LANDLORD_HP_BONUS },
      ...LANDLORD_SKILL_IDS.map((skillId): Effect => ({ kind: 'GainSkillEffect', seatId, slot: 'main', skillId })),
    ];
  },
};

export const landlordMode: GameModeDefinition = {
  id: 'landlord',
  maxSeats: () => LANDLORD_SEATS,

  setup: (seatIds, registry, rng, rules) => {
    if (rules?.deck !== undefined && rules.deck !== 'identity') {
      throw new Error(`Landlord is dealt from the Identity deck, not "${rules.deck}"`);
    }
    if (seatIds.length !== LANDLORD_SEATS) {
      throw new Error(`Landlord needs exactly ${LANDLORD_SEATS} seats; got ${seatIds.length}`);
    }
    const addOns = rules?.addOnPackIds ?? [];
    const pool = identityPool(registry, addOns);
    // The Landlord is named by the rules, else drawn at random; done before the deal so the seed order is fixed.
    let afterRoles = rng;
    let landlordSeatId = rules?.landlordSeatId;
    if (landlordSeatId === undefined) {
      const drawn = shuffle(seatIds, rng);
      landlordSeatId = drawn.items[0];
      afterRoles = drawn.rng;
    } else if (!seatIds.includes(landlordSeatId)) {
      throw new Error(`The Landlord seat "${landlordSeatId}" is not at the table`);
    }
    const peasants = seatIds.filter((id) => id !== landlordSeatId);
    if (pool.length < LANDLORD_CANDIDATES) throw new Error(`Landlord needs at least ${LANDLORD_CANDIDATES} Generals to deal; the pool has ${pool.length}`);
    // The Landlord's pick is left out of the later deal, so the pool must cover 3 for each Peasant without it.
    if (pool.length - 1 < peasants.length * PEASANT_CANDIDATES) throw new Error('Landlord has too few Generals to deal the Peasants');

    const { items: dealt, rng: afterLandlordDeal } = shuffle(pool, afterRoles);
    const { items: later, rng: afterDeal } = shuffle(pool, afterLandlordDeal);
    // The Peasants are listed with nothing yet: A key means "still has to choose".
    const candidates: Record<string, string[]> = Object.fromEntries(seatIds.map((id) => [id, [] as string[]]));
    candidates[landlordSeatId] = dealt.slice(0, LANDLORD_CANDIDATES);
    const laterDeal = { seatIds: peasants, pool: later, perSeat: PEASANT_CANDIDATES };

    // Every role is public from the start. The General, kingdom and HP are set when each seat chooses.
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
      role: id === landlordSeatId ? 'landlord' : 'peasant',
      roleRevealed: true as const,
    }));

    const { cards, rng: afterShuffle } = buildDeck(buildDeckSpec(registry, deckFor('identity')), afterDeal);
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
      players: seatIds.map((id, index) => ({ id: `player-${id}`, seatId: id, kind: 'bot' as const, name: `Seat ${index}` })),
      // The Landlord takes the first turn.
      turn: { turnNumber: 1, ownerSeatId: landlordSeatId, extraTurnStack: [] },
      phase: 'GeneralSelection',
      zones,
      pendingResponse: null,
      log: [],
      rng: currentRng,
      result: null,
      // The Landlord chooses alone first, then both Peasants at once.
      generalSelection: { candidates, generalsPerSeat: 1, firstSeatId: landlordSeatId, laterDeal, hpBonus: { [landlordSeatId]: LANDLORD_HP_BONUS } },
      ...(rules ? { rules } : {}),
    };
    return { state, rng: currentRng };
  },

  checkWinCondition: landlordResult,

  triggers: [
    judgmentPhaseTrigger,
    discardEliminatedSeatTrigger,
    drawPhaseTrigger,
    landlordBonusTrigger,
    spareDealTrigger,
    ...hpDropTriggers('after:DamageDealtEvent'),
    ...hpDropTriggers('after:HpLostEvent'),
  ],
};
