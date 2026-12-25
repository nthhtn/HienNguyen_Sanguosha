import { cardDisplayData } from './display';
import { packCardData, packCardIds, packDeckEntries } from './packs';
import type { PackPrinting } from './packs';
import { createGame } from 'engine';
import { guozhanMode } from './modes/guozhan';
import { buildContentRegistry } from './registry';
import { wikiCards } from './wiki';

const SUITS: Record<PackPrinting['suit'], string> = { spade: '♠', heart: '♥', club: '♣', diamond: '♦' };
const RANKS: Record<number, string> = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
// `♠4`, with `*` for an alliance mark.
const written = (p: PackPrinting) => `${SUITS[p.suit]}${RANKS[p.rank] ?? p.rank}${p.alliance ? '*' : ''}`;

describe('the Strategic Advantage pack', () => {
  const entries = packDeckEntries('strategicAdvantage');
  const copies = entries.flatMap((e) => e.printings);

  it('holds 52 cards, 13 with an alliance mark', () => {
    expect(copies).toHaveLength(52);
    expect(copies.filter((p) => p.alliance)).toHaveLength(13);
  });

  // The two tables of the design doc, "The 52 cards".
  it.each([
    ['sha', '♠4 ♠7 ♠8 ♣4 ♣6 ♣7 ♣8 ♥10 ♥J'],
    ['fire-attack', '♦8 ♦9'],
    ['lightning-attack', '♠9 ♠10 ♠J* ♣5*'],
    ['shan', '♥4 ♥5 ♥6 ♥7 ♦6 ♦7 ♦K'],
    ['peach', '♥8 ♥9 ♦2 ♦3*'],
    ['wine', '♠6* ♣9'],
    ['wuxie', '♠K'],
    ['wuxie-guo', '♣K ♦J'],
    ['drowning', '♣Q ♥J'],
    ['threaten-emperor', '♠A* ♦A* ♦4*'],
    ['burning-camps', '♠4* ♣J* ♥Q*'],
    ['fight-together', '♠Q ♣J'],
    ['alliance-feast', '♥A'],
    ['lure-tiger', '♥2 ♦10*'],
    ['imperial-order', '♣3'],
    ['strategic-green-dragon-blade', '♠5'],
    ['strategic-sky-scorcher', '♦Q'],
    ['iron-armor', '♠2'],
    ['breastplate', '♣2*'],
    ['jing-fan', '♥3*'],
    ['wooden-ox', '♦5'],
    ['jade-seal', '♣A'],
  ])('prints %s as the card list has it', (cardId, printings) => {
    expect(entries.find((e) => e.cardId === cardId)?.printings.map(written).join(' ')).toBe(printings);
  });

  it('has 14 new cards, each with English and Vietnamese text', () => {
    expect(packCardIds()).toHaveLength(14);
    for (const id of packCardIds()) {
      expect(cardDisplayData(id)?.text).toBeTruthy();
      expect(cardDisplayData(id, 'vi')?.text).toBeTruthy();
      expect(cardDisplayData(id, 'vi')?.name).not.toBe(cardDisplayData(id)?.name);
    }
  });

  it('shows a new card with its kind, range and mount', () => {
    expect(cardDisplayData('strategic-sky-scorcher')).toMatchObject({ name: 'Sky Scorcher', category: 'equipment', subtype: 'weapon', range: 4, mount: null });
    expect(cardDisplayData('jing-fan')).toMatchObject({ category: 'equipment', subtype: 'horse', range: null, mount: 'offensive' });
    expect(packCardData('drowning')).toMatchObject({ pack: 'strategicAdvantage', nameZh: '水淹七军', category: 'tool', subtype: null });
    expect(packCardData('sha')).toBeNull();
  });

  it('names each card once, and only cards the pack or the game knows', () => {
    expect(new Set(entries.map((e) => e.cardId)).size).toBe(entries.length);
    for (const { cardId } of entries) expect(cardDisplayData(cardId)).not.toBeNull();
  });

  it('deals all 52 cards', () => {
    const registry = buildContentRegistry();
    expect(entries.filter((e) => !registry.cards.has(e.cardId))).toEqual([]);
    expect(copies).toHaveLength(52);
  });

  it('deals the 13 marks with the pack, and no mark without it', () => {
    const registry = buildContentRegistry();
    const seats = ['seat-a', 'seat-b', 'seat-c', 'seat-d'];
    const dealt = (deck: 'kingdomWars' | 'identity', addOnPackIds: string[]) => createGame(guozhanMode, registry, seats, 7, { deck, addOnPackIds }).zones.flatMap((z) => z.cards);
    const named = (cards: { definitionId: string; suit: string; rank: number }[]) => cards.map((c) => `${c.definitionId} ${c.suit} ${c.rank}`).sort();
    expect(named(dealt('kingdomWars', ['strategicAdvantage']).filter((c) => c.alliance))).toEqual(
      named(entries.flatMap((e) => e.printings.filter((p) => p.alliance).map((p) => ({ definitionId: e.cardId, ...p }))))
    );
    for (const deck of ['kingdomWars', 'identity'] as const) expect(dealt(deck, []).filter((c) => 'alliance' in c)).toEqual([]);
  });

  it('shows the marks on the Wiki’s printings', () => {
    const printings = (category: 'basic' | 'tool' | 'equipment') => wikiCards(category, 'kingdomWars', ['strategicAdvantage']).flatMap((c) => c.printings);
    const all = [...printings('basic'), ...printings('tool'), ...printings('equipment')];
    expect(all.filter((p) => p.alliance)).toHaveLength(13);
    expect(all.filter((p) => 'alliance' in p)).toHaveLength(13);
  });

  it('has no cards for a pack without a deck file', () => {
    expect(packDeckEntries('okf')).toEqual([]);
  });
});
