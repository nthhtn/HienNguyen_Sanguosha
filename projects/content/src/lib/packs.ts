import type { CardPrinting } from '../../data/cards';
import formationCards from '../../data/packs/formation/cards.json';
import formationDeck from '../../data/packs/formation/deck.json';
import strategicAdvantageCards from '../../data/packs/strategic-advantage/cards.json';
import strategicAdvantageDeck from '../../data/packs/strategic-advantage/deck.json';

// The add-on packs that hold cards of their own: the copies a pack adds to a deck, and the cards that
// only the pack has. Data only, so display.ts can read it without reaching any card behaviour.
export interface PackPrinting {
  suit: CardPrinting['suit'];
  rank: number;
  alliance?: true;
}

export interface PackDeckEntry {
  cardId: string;
  printings: PackPrinting[];
}

export interface PackCardData {
  id: string;
  pack: string;
  name: string;
  nameZh: string;
  category: 'tool' | 'equipment';
  subtype: 'weapon' | 'armor' | 'horse' | 'treasure' | null;
  range: number | null;
  mount: 'offensive' | 'defensive' | null;
  text: string;
  // The card whose picture this one uses, when it has none of its own.
  art?: string;
}

const DECKS = new Map([strategicAdvantageDeck, formationDeck].map((deck) => [deck.id, deck.entries as PackDeckEntry[]]));

const CARDS = new Map(
  [strategicAdvantageCards, formationCards].flatMap((file) => file.cards.map((card) => [card.id, { ...card, pack: file.pack } as PackCardData])),
);

export const packDeckEntries = (packId: string): PackDeckEntry[] => DECKS.get(packId) ?? [];

export const packCardIds = (): string[] => [...CARDS.keys()];

export const packCardData = (id: string): PackCardData | null => CARDS.get(id) ?? null;
