import type { CardZone, ContentRegistry, GameState, RngState, Seat } from 'engine';
import { buildDeck, drawTop } from 'engine';
import { deckFor } from '../decks';
import { buildDeckSpec } from './guozhan';

// Cards in each seat's opening hand.
const OPENING_HAND = 4;

// The table of a one-General role mode (Identity, Landlord), before any General is chosen: the seats (the General,
// kingdom and HP are set when each seat chooses), the Identity deck shuffled and dealt as opening hands, and the players.
// `rng` is the state after the mode's own seeded draws.
export function roleModeTable(
  seatIds: string[],
  registry: ContentRegistry,
  rng: RngState,
  roleOf: (seatId: string) => { role: string; revealed: boolean },
  // `excludeCardIds`: card definitions dropped from the deck before the shuffle. `openingHand`: each seat's opening hand count (default 4).
  options?: { excludeCardIds?: string[]; openingHand?: (seatId: string) => number },
): { seats: Seat[]; players: GameState['players']; zones: CardZone[]; rng: RngState } {
  const seats: Seat[] = seatIds.map((id, index) => {
    const { role, revealed } = roleOf(id);
    return {
      id,
      index,
      kingdom: 'hidden',
      generals: null,
      combinedHp: 0,
      maxCombinedHp: 0,
      hand: { zoneId: `${id}:hand` },
      equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` }, pile: { zoneId: `${id}:pile` }, stash: { zoneId: `${id}:stash` }, stars: { zoneId: `${id}:stars` },
      eliminated: false,
      role,
      ...(revealed ? { roleRevealed: true as const } : {}),
    };
  });

  const { cards, rng: afterShuffle } = buildDeck(
    buildDeckSpec(registry, deckFor('identity')).filter((entry) => !options?.excludeCardIds?.includes(entry.definitionId)),
    rng,
  );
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
    const drawResult = drawTop(zones, 'drawPile', s.hand.zoneId, options?.openingHand?.(s.id) ?? OPENING_HAND, currentRng);
    zones = drawResult.zones;
    currentRng = drawResult.rng;
  }
  const players = seatIds.map((id, index) => ({ id: `player-${id}`, seatId: id, kind: 'bot' as const, name: `Seat ${index}` }));
  return { seats, players, zones, rng: currentRng };
}
