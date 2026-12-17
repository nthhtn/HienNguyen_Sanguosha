import type { CardZone, ContentRegistry, Effect, GameModeDefinition, GameState, GeneralsChosenEvent, RngState, Seat, SeatEliminatedEvent, SkillTrigger } from 'engine';
import { buildDeck, drawTop, shuffle } from 'engine';
import { deckFor } from '../decks';
import { buildDeckSpec, generalPool } from './guozhan';
import { discardEliminatedSeatTrigger, drawPhaseTrigger, hpDropTriggers, judgmentPhaseTrigger, spareDealTrigger } from './commonTriggers';
import { dealRoles, identityResult, IDENTITY_MAX_SEATS, IDENTITY_MIN_SEATS } from './identityRules';

// Lord skills whose rules are written and built. A General with one of these goes to the Lord's candidates;
// a General with any other Lord skill is never dealt to the Lord, so a Lord never holds an inert Lord skill.
export const IMPLEMENTED_LORD_SKILL_IDS: ReadonlySet<string> = new Set<string>([
  'escort', 'exaltation', 'violent-tyrant', 'seem-foolish', 'takeover', 'amber-sky', 'rescued', 'bloodline', 'fierce-general',
]);

// Generals of the Identity deck that a one-General Identity seat cannot play, each with its reason. They are never dealt.
// None now: Zuo Ci's Forms come from the spare pool Identity deals, as Guozhan's do.
export const IDENTITY_EXCLUDED_GENERAL_IDS: ReadonlySet<string> = new Set<string>();

// The Generals Identity deals: the Identity deck's, less the excluded ones.
// The game's add-on packs add their tagged Generals to it.
// The God Generals are not in it: with their pack ticked only the Traitor is dealt them (see `godGenerals`).
export function identityPool(registry: ContentRegistry, addOnPackIds: readonly string[] = []): string[] {
  return generalPool(registry, 'identity', addOnPackIds).filter((id) => !IDENTITY_EXCLUDED_GENERAL_IDS.has(id) && registry.generals.get(id)?.pack !== GOD_PACK_ID);
}

const GOD_PACK_ID = 'god';

// The God Generals the Traitor may be dealt: all eight when the `god` pack is ticked, none otherwise.
export function godGenerals(registry: ContentRegistry, addOnPackIds: readonly string[] = []): string[] {
  return addOnPackIds.includes(GOD_PACK_ID) ? generalPool(registry, 'identity', addOnPackIds).filter((id) => registry.generals.get(id)?.pack === GOD_PACK_ID) : [];
}

// Candidates each seat is dealt: other seats get 5, or 3 when the pool is too small for 5 each.
const OTHERS_FULL = 5;
const OTHERS_SHORT = 3;
// The Lord sees every implemented Lord General plus two others, and never fewer than 3.
const LORD_EXTRA = 2;
const LORD_MIN = 3;
// The Lord gets +1 max HP at a table of at least this many seats.
const LORD_BONUS_MIN_SEATS = 5;

export function identityCandidateCounts(seatCount: number, poolSize: number, lordGenerals: number): { lord: number; others: number } | null {
  const lord = Math.max(LORD_MIN, lordGenerals + LORD_EXTRA);
  // The others are dealt after the Lord has chosen, from every General but the Lord's one pick.
  const rest = poolSize - 1;
  const others = seatCount - 1;
  if (poolSize < lord) return null;
  if (rest >= others * OTHERS_FULL) return { lord, others: OTHERS_FULL };
  if (rest >= others * OTHERS_SHORT) return { lord, others: OTHERS_SHORT };
  return null;
}

const lordSkills = (registry: ContentRegistry, id: string) => (registry.generals.get(id)?.skills ?? []).filter((s) => s.lord);
const isLordGeneral = (registry: ContentRegistry, id: string) => lordSkills(registry, id).some((s) => IMPLEMENTED_LORD_SKILL_IDS.has(s.id));

// The largest table from 4 to 8 seats the Identity pool can deal; below 4 (no table fits) setup always refuses.
export function identityMaxSeats(registry: ContentRegistry, addOnPackIds: readonly string[] = []): number {
  const pool = identityPool(registry, addOnPackIds);
  const lordGenerals = pool.filter((id) => isLordGeneral(registry, id)).length;
  for (let seats = IDENTITY_MAX_SEATS; seats >= IDENTITY_MIN_SEATS; seats--) {
    if (identityCandidateCounts(seats, pool.length, lordGenerals)) return seats;
  }
  return IDENTITY_MIN_SEATS - 1;
}

// The Lord first: every implemented Lord General, filled up from a seeded shuffle of the Generals with no
// Lord skill at all. The other seats are dealt once the Lord has chosen (see `laterDeal`): The whole pool less the
// Lord's pick, shuffled, 5 each in seat order. The pool is shuffled now so the deal stays seeded.
function dealCandidates(seatIds: string[], lordSeatId: string, roles: Record<string, string>, registry: ContentRegistry, rng: RngState, addOnPackIds: readonly string[]) {
  const pool = identityPool(registry, addOnPackIds);
  const lordGenerals = pool.filter((id) => isLordGeneral(registry, id));
  const counts = identityCandidateCounts(seatIds.length, pool.length, lordGenerals.length)!;
  const plain = pool.filter((id) => lordSkills(registry, id).length === 0);
  const { items: plainShuffled, rng: afterLord } = shuffle(plain, rng);
  const lordExtras = plainShuffled.slice(0, counts.lord - lordGenerals.length);
  if (lordGenerals.length + lordExtras.length < counts.lord) {
    throw new Error(`Identity has too few Generals without a Lord skill to deal the Lord ${counts.lord}`);
  }
  // The other seats are listed with nothing yet: A key means "still has to choose".
  const candidates: Record<string, string[]> = Object.fromEntries(seatIds.map((id) => [id, [] as string[]]));
  candidates[lordSeatId] = [...lordGenerals, ...lordExtras];
  const { items: shuffled, rng: afterDeal } = shuffle(pool, afterLord);
  const gods = godGenerals(registry, addOnPackIds);
  const traitorSeatId = seatIds.find((id) => roles[id] === 'traitor');
  if (gods.length === 0 || traitorSeatId === undefined) {
    return { candidates, laterDeal: { seatIds: seatIds.filter((id) => id !== lordSeatId), pool: shuffled, perSeat: counts.others }, rng: afterDeal };
  }
  // The Traitor alone is dealt God Generals: first, at random from the pool plus them. Nobody else's pool has any.
  const { items: traitorPool, rng: afterTraitor } = shuffle([...pool, ...gods], afterDeal);
  const laterDeal = {
    seatIds: seatIds.filter((id) => id !== lordSeatId && id !== traitorSeatId),
    pool: shuffled,
    perSeat: counts.others,
    priority: { seatId: traitorSeatId, pool: traitorPool, perSeat: counts.others },
  };
  return { candidates, laterDeal, rng: afterTraitor };
}

// The Lord gets +1 max HP (and HP) at 5 or more seats, once, when the Lord's General is chosen. The selection state
// announces it (`hpBonus`) so the choosing screen shows the seated HP; the trigger below is what applies it.
const lordHpBonus = (seatCount: number): number => (seatCount >= LORD_BONUS_MIN_SEATS ? 1 : 0);
// When the Lord's General is chosen: the Lord's role is logged as public (it has been since the deal), then the HP bonus.
const lordHpBonusTrigger: SkillTrigger = {
  point: 'after:GeneralsChosenEvent',
  condition: (state, subject) => state.seats.find((s) => s.id === (subject as GeneralsChosenEvent).seatId)?.role === 'lord',
  effect: (state, subject): Effect[] => {
    const seatId = (subject as GeneralsChosenEvent).seatId;
    const bonus = lordHpBonus(state.seats.length);
    return [{ kind: 'RevealRoleEffect', seatId }, ...(bonus > 0 ? [{ kind: 'GrantMaxHpEffect' as const, seatId, amount: bonus }] : [])];
  },
};

// Cards the killer draws for killing a Rebel.
const REBEL_KILL_DRAW = 3;

// The kill that counts: a living killer other than the victim, while the game goes on (a kill that ends the game
// pays and penalizes nothing; the state here is already after the elimination).
const killOf = (state: GameState, subject: unknown) => {
  const { seatId, killerSeatId } = subject as SeatEliminatedEvent;
  if (!killerSeatId || killerSeatId === seatId || identityResult(state) !== null) return null;
  const victim = state.seats.find((s) => s.id === seatId);
  const killer = state.seats.find((s) => s.id === killerSeatId && !s.eliminated);
  return victim && killer ? { victim, killer } : null;
};

// Killing a Rebel draws 3 cards for the killer, unless the killer is a Rebel too.
const rebelKillRewardTrigger: SkillTrigger = {
  point: 'after:SeatEliminatedEvent',
  afterSkills: true,
  condition: (state, subject) => {
    const kill = killOf(state, subject);
    return !!kill && kill.victim.role === 'rebel' && kill.killer.role !== 'rebel';
  },
  effect: (state, subject) => [{ kind: 'DrawCardsEffect', seatId: killOf(state, subject)!.killer.id, count: REBEL_KILL_DRAW }],
};

// The Lord killing a Loyalist discards every hand card and every equipped card.
const loyalistKillPenaltyTrigger: SkillTrigger = {
  point: 'after:SeatEliminatedEvent',
  afterSkills: true,
  condition: (state, subject) => {
    const kill = killOf(state, subject);
    return !!kill && kill.victim.role === 'loyalist' && kill.killer.role === 'lord';
  },
  effect: (state, subject) => {
    const { killer } = killOf(state, subject)!;
    return [
      { kind: 'DiscardZoneEffect', zoneId: killer.hand.zoneId },
      { kind: 'DiscardZoneEffect', zoneId: killer.equipped.zoneId },
    ];
  },
};

export const identityMode: GameModeDefinition = {
  id: 'identity',
  maxSeats: (registry, rules) => identityMaxSeats(registry, rules?.addOnPackIds),

  setup: (seatIds, registry, rng, rules) => {
    if (rules?.deck !== undefined && rules.deck !== 'identity') {
      throw new Error(`Identity is dealt from the Identity deck, not "${rules.deck}"`);
    }
    const addOns = rules?.addOnPackIds ?? [];
    const limit = identityMaxSeats(registry, addOns);
    if (seatIds.length < IDENTITY_MIN_SEATS || seatIds.length > limit) {
      throw new Error(
        `Identity needs between ${IDENTITY_MIN_SEATS} and ${limit} seats with ${identityPool(registry, addOns).length} Generals; got ${seatIds.length}`
      );
    }
    const { roles, rng: afterRoles } = dealRoles(seatIds, rng);
    const lordSeatId = seatIds.find((id) => roles[id] === 'lord')!;
    const { candidates, laterDeal, rng: afterDeal } = dealCandidates(seatIds, lordSeatId, roles, registry, afterRoles, addOns);

    // Seats keep their positions. The General, kingdom and HP are set when each seat chooses.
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
      role: roles[id],
      // Only the Lord's role is public from the start.
      ...(id === lordSeatId ? { roleRevealed: true as const } : {}),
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
      // The Lord takes the first turn.
      turn: { turnNumber: 1, ownerSeatId: lordSeatId, extraTurnStack: [] },
      phase: 'GeneralSelection',
      zones,
      pendingResponse: null,
      log: [],
      rng: currentRng,
      result: null,
      // The Lord chooses alone first, then every other seat at once.
      generalSelection: { candidates, generalsPerSeat: 1, firstSeatId: lordSeatId, laterDeal, ...(lordHpBonus(seatIds.length) > 0 ? { hpBonus: { [lordSeatId]: lordHpBonus(seatIds.length) } } : {}) },
      ...(rules ? { rules } : {}),
    };
    return { state, rng: currentRng };
  },

  checkWinCondition: identityResult,

  triggers: [
    judgmentPhaseTrigger,
    discardEliminatedSeatTrigger,
    drawPhaseTrigger,
    lordHpBonusTrigger,
    spareDealTrigger,
    ...hpDropTriggers('after:DamageDealtEvent'),
    ...hpDropTriggers('after:HpLostEvent'),
    rebelKillRewardTrigger,
    loyalistKillPenaltyTrigger,
  ],
};
