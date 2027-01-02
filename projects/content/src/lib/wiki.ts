import { cardsData, CardData } from '../../data/cards';
import { generalsData, GeneralData } from '../../data/generals';
import { skillTraits, type SkillTrait } from './skillTraits';
import { GENERAL_SKILLS } from './generals';
import { buildContentRegistry } from './registry';
import { DEFAULT_DECK_ID } from './decks';
import { packCardData, packDeckEntries } from './packs';
import type { DeckId } from './decks';
import kingdomWarsCards from '../../data/decks/kingdom-wars/cards.json';
import kingdomWarsEnglish from '../../data/decks/kingdom-wars/texts.en.json';
import kingdomWarsIds from '../../data/decks/kingdom-wars/ids.json';

// Every pack, in the order the Wiki lists them.
const PACK_ORDER = ['Base', 'EX', 'Army', 'Wind', 'Fire', 'Forest', 'Mountain', 'OKF2011', 'OKF2012', 'OKF2013', 'OKF2014', 'OKF2015', 'StrategicAdvantage', 'Formation', 'Momentum'] as const;
export type WikiPack = (typeof PACK_ORDER)[number];

// Whether a skill works in the game: the game has code for it, it is a Lord skill
// (inactive in Guozhan), or the data has it but the game does not yet.
export type SkillStatus = 'working' | 'lord' | 'missing';

export { skillTraits, type SkillTrait };

export interface WikiSkill {
  name: string;
  nameZh: string | null;
  text: string;
  traits: SkillTrait[];
  // A Lord skill: not used in Guozhan.
  lord: boolean;
  status: SkillStatus;
}

// The id the game's code gives a skill: its name in lower case, apostrophes
// dropped, every other run of non-letters and digits one hyphen.
export function skillIdFromName(name: string): string {
  return name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export function skillStatus(skill: { name: string; lord: boolean }, codedSkillIds: ReadonlySet<string>): SkillStatus {
  if (skill.lord) return 'lord';
  return codedSkillIds.has(skillIdFromName(skill.name)) ? 'working' : 'missing';
}

// A General's skills are in the game when it has skill code and none of its skills lacks it.
export function generalSkillsInGame(hasCode: boolean, skills: { status: SkillStatus }[]): boolean {
  return hasCode && skills.every((s) => s.status !== 'missing');
}

// Every skill id the game has code for, across all Generals.
export const CODED_SKILL_IDS: ReadonlySet<string> = new Set([...GENERAL_SKILLS.values()].flatMap((skills) => skills.map((skill) => skill.id)));

// One general as the Wiki shows it: everything the data file knows, plus
// whether its skills are coded. Missing optional fields are null, never guessed.
export interface WikiGeneral {
  id: string;
  name: string;
  nameZh: string | null;
  title: string | null;
  titleZh: string | null;
  kingdom: GeneralData['kingdom'];
  maxHp: number | null;
  gender: 'male' | 'female';
  skills: WikiSkill[];
  skillsInGame: boolean;
  expansion: Extract<WikiPack, 'Base' | 'Wind' | 'Fire' | 'Forest' | 'Mountain' | 'OKF2011' | 'OKF2012' | 'OKF2013' | 'OKF2014' | 'OKF2015'>;
  // The add-on content pack the General belongs to (an expansion such as OKF); absent for a base General.
  pack?: string;
}

// One card as the Wiki shows it, plus whether its rules are implemented
// (it is in the game registry).
export interface WikiCard {
  id: string;
  name: string;
  nameZh: string | null;
  category: CardData['category'];
  subtype: NonNullable<CardData['subtype']> | null;
  text: string | null;
  range: number | null;
  count: number | null;
  printings: NonNullable<CardData['printings']>;
  mount: NonNullable<CardData['mount']> | null;
  delayed: boolean;
  // The pack an Identity card belongs to, or the add-on pack of a Kingdom Wars card; null on a card of the Kingdom Wars deck itself.
  expansion: Extract<WikiPack, 'Base' | 'EX' | 'Army' | 'StrategicAdvantage' | 'Formation' | 'Momentum'> | null;
  // Whether the game has behaviour for the card (in the Kingdom Wars deck, the same test).
  inGame: boolean;
  deck: DeckId;
}

const KINGDOM_ORDER: readonly WikiGeneral['kingdom'][] = ['Wei', 'Shu', 'Wu', 'Qun', 'God'];
const SUBTYPE_ORDER: readonly NonNullable<WikiCard['subtype']>[] = ['weapon', 'armor', 'horse', 'treasure'];

// Each kingdom lists the base game first, then the add-on expansions by year. Within each of those, its Lords
// (a General with a Lord skill, whether or not it is used in the game) come first, then pack, then name.
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
// A card with no pack (the Kingdom Wars deck's own) comes before every pack.
const packRank = (e: { expansion: WikiPack | null }) => (e.expansion === null ? -1 : PACK_ORDER.indexOf(e.expansion));
const byPack = (a: { expansion: WikiPack | null }, b: { expansion: WikiPack | null }) => packRank(a) - packRank(b);
// 0 for a base game General, whatever its pack; an add-on's place in the pack order otherwise.
const releaseRank = (g: { expansion: WikiPack; pack?: string }) => (g.pack === 'okf' ? PACK_ORDER.indexOf(g.expansion) : 0);
const lordRank = (g: { skills: { lord: boolean }[] }) => (g.skills.some((s) => s.lord) ? 0 : 1);
const lordsFirst = (a: Parameters<typeof lordRank>[0], b: Parameters<typeof lordRank>[0]) => lordRank(a) - lordRank(b);

// The Generals a Wiki may list: those of an add-on pack only when that pack is listed.
export function withAddOnGenerals<T extends { pack?: string }>(generals: T[], addOnPackIds: readonly string[]): T[] {
  return generals.filter((g) => g.pack === undefined || addOnPackIds.includes(g.pack));
}

// The Generals of every pack the build shows (`addOnPackIds`, from `libraryAddOnPackIds`); none from other add-ons.
export function wikiGenerals(addOnPackIds: readonly string[] = []): WikiGeneral[] {
  return withAddOnGenerals(allWikiGenerals(), addOnPackIds);
}

function allWikiGenerals(): WikiGeneral[] {
  return Object.entries(generalsData)
    .map(([id, data]) => {
      const skills = data.skills.map((s) => ({ name: s.name, nameZh: s.nameZh || null, text: s.text, traits: skillTraits(GENERAL_SKILLS.get(id)?.find((d) => d.id === skillIdFromName(s.name))), lord: !!s.lord, status: skillStatus({ name: s.name, lord: !!s.lord }, CODED_SKILL_IDS) }));
      return {
      id,
      name: data.name,
      nameZh: data.nameZh ?? null,
      title: data.title ?? null,
      titleZh: data.titleZh ?? null,
      kingdom: data.kingdom,
      maxHp: data.maxHp,
      gender: data.gender,
      skills,
      skillsInGame: generalSkillsInGame(GENERAL_SKILLS.has(id), skills),
      expansion: (data.pack === 'okf' ? `OKF${data.year}` : (data.source.expansion ?? 'Base')) as WikiGeneral['expansion'],
      ...(data.pack ? { pack: data.pack } : {}),
      };
    })
    .sort((a, b) => KINGDOM_ORDER.indexOf(a.kingdom) - KINGDOM_ORDER.indexOf(b.kingdom) || releaseRank(a) - releaseRank(b) || lordsFirst(a, b) || byPack(a, b) || byName(a, b));
}

// General ids in the order the Identity Wiki lists them: base game first, then the expansions. A General only the Kingdom
// Wars deck has is not in that list; those go after the base game and before the expansions, in the order given.
export function inWikiGeneralOrder(ids: readonly string[]): string[] {
  const generals = allWikiGenerals();
  const place = new Map(generals.map((g, i) => [g.id, { release: releaseRank(g), index: i }]));
  const placeOf = (id: string) => place.get(id) ?? { release: 0, index: generals.length };
  return [...ids].sort((a, b) => placeOf(a).release - placeOf(b).release || placeOf(a).index - placeOf(b).index);
}

// `addOnPackIds` are the add-on packs the build shows (`libraryAddOnPackIds`): those with cards of their own add them to the
// Kingdom Wars deck's. None of them changes the Identity deck.
export function wikiCards(category: WikiCard['category'], deck: DeckId = DEFAULT_DECK_ID, addOnPackIds: readonly string[] = []): WikiCard[] {
  return deck === 'kingdomWars' ? kingdomWarsWikiCards(category, addOnPackIds) : identityWikiCards(category);
}

// The Wiki's name for each add-on pack with cards or Generals (the specs fail for a pack that has some and no name here).
export const KINGDOM_WARS_PACKS: Record<string, 'StrategicAdvantage' | 'Formation' | 'Momentum'> = { strategicAdvantage: 'StrategicAdvantage', formation: 'Formation', momentum: 'Momentum' };

interface KingdomWarsCardData {
  nameZh: string;
  category: WikiCard['category'];
  subtype?: 'weapon' | 'armor' | 'mount';
  count: number;
  cardId: string;
  identityCardId: string | null;
  range?: number;
  mount?: 'offensive' | 'defensive';
  printings: NonNullable<CardData['printings']>;
}

// The Kingdom Wars deck's cards. A card Identity also has takes its English name and
// text from Identity's data; a card it lacks takes its name from ids.json and its text from texts.en.json.
function kingdomWarsWikiCards(category: WikiCard['category'], addOnPackIds: readonly string[]): WikiCard[] {
  const registry = buildContentRegistry();
  const english = kingdomWarsEnglish as Record<string, string>;
  const ids = kingdomWarsIds as Record<string, { id: string; name: string }>;
  const subtypeRank = (c: WikiCard) => (c.subtype === null ? -1 : SUBTYPE_ORDER.indexOf(c.subtype));
  const deckCards = (kingdomWarsCards.cards as KingdomWarsCardData[])
    .filter((card) => card.category === category)
    .map((card): WikiCard => {
      const fromIdentity: CardData | undefined = card.identityCardId ? cardsData[card.identityCardId] : undefined;
      return {
        id: card.cardId,
        name: fromIdentity?.name ?? ids[card.nameZh].name,
        nameZh: card.nameZh,
        category: card.category,
        subtype: card.subtype === undefined ? null : card.subtype === 'mount' ? 'horse' : card.subtype,
        text: fromIdentity?.text ?? english[card.nameZh] ?? null,
        range: card.range ?? null,
        count: card.count,
        printings: card.printings,
        mount: card.mount ?? null,
        delayed: fromIdentity?.delayed === true,
        expansion: null,
        inGame: registry.cards.has(card.cardId),
        deck: 'kingdomWars',
      };
    });
  return addPackCards(deckCards, category, addOnPackIds, registry).sort((a, b) => subtypeRank(a) - subtypeRank(b) || byPack(a, b) || byName(a, b));
}

// The deck's cards with each shown pack's added: more printings, tagged with the pack, on a card the deck already has,
// and an entry of its own for a card only the pack has.
function addPackCards(deckCards: WikiCard[], category: WikiCard['category'], addOnPackIds: readonly string[], registry: ReturnType<typeof buildContentRegistry>): WikiCard[] {
  const cards = new Map(deckCards.map((card) => [card.id, card]));
  for (const packId of addOnPackIds) {
    const expansion = KINGDOM_WARS_PACKS[packId];
    for (const { cardId, printings } of packDeckEntries(packId)) {
      const own = packCardData(cardId);
      const copies = printings.map(({ suit, rank, alliance }) => ({ suit, rank, ...(alliance ? { alliance } : {}) }));
      const existing = cards.get(cardId);
      if (existing) {
        cards.set(cardId, { ...existing, printings: [...existing.printings, ...copies.map((copy) => ({ ...copy, expansion }))] });
      } else if (own?.category === category) {
        cards.set(cardId, {
          id: own.id,
          name: own.name,
          nameZh: own.nameZh,
          category: own.category,
          subtype: own.subtype,
          text: own.text,
          range: own.range,
          count: copies.length,
          printings: copies,
          mount: own.mount,
          delayed: false,
          expansion,
          inGame: registry.cards.has(own.id),
          deck: 'kingdomWars',
        });
      }
    }
  }
  return [...cards.values()];
}

function identityWikiCards(category: WikiCard['category']): WikiCard[] {
  const registry = buildContentRegistry();
  const subtypeRank = (c: WikiCard) => (c.subtype === null ? -1 : SUBTYPE_ORDER.indexOf(c.subtype));
  return Object.entries(cardsData)
    .filter(([, data]) => data.category === category)
    .map(([id, data]) => ({
      id,
      name: data.name,
      nameZh: data.nameZh ?? null,
      category: data.category,
      subtype: data.subtype ?? null,
      text: data.text ?? null,
      range: data.range ?? null,
      count: data.count ?? null,
      printings: data.printings ?? [],
      mount: data.mount ?? null,
      delayed: data.delayed === true,
      expansion: (data.source.expansion ?? 'Base') as NonNullable<WikiCard['expansion']>,
      inGame: registry.cards.has(id),
      deck: 'identity' as const,
    }))
    .sort((a, b) => subtypeRank(a) - subtypeRank(b) || byPack(a, b) || byName(a, b));
}

export interface WikiTab<T> {
  key: string;
  label: string;
  entries: T[];
}

export interface TabRule<T> {
  key: string;
  label: string;
  holds: (entry: T) => boolean;
  optional?: boolean; // dropped when it holds nothing
}

// Splits entries into the given tabs, in order. Anything no tab claims goes in a
// trailing "Other" tab, so new data is never silently dropped.
export function splitIntoTabs<T>(entries: T[], rules: TabRule<T>[]): WikiTab<T>[] {
  const tabs = rules
    .map((rule) => ({ key: rule.key, label: rule.label, entries: entries.filter(rule.holds), optional: rule.optional }))
    .filter((tab) => !tab.optional || tab.entries.length > 0)
    .map(({ key, label, entries: held }) => ({ key, label, entries: held }));
  const unclaimed = entries.filter((entry) => !rules.some((rule) => rule.holds(entry)));
  return unclaimed.length > 0 ? [...tabs, { key: 'other', label: 'Other', entries: unclaimed }] : tabs;
}

export function generalTabs(generals: WikiGeneral[]): WikiTab<WikiGeneral>[] {
  // The God tab exists only when God Generals are shown (they are an opt-in add-on pack).
  return splitIntoTabs(generals, [
    { key: 'wei', label: 'Wei', holds: (g) => g.kingdom === 'Wei' },
    { key: 'shu', label: 'Shu', holds: (g) => g.kingdom === 'Shu' },
    { key: 'wu', label: 'Wu', holds: (g) => g.kingdom === 'Wu' },
    { key: 'qun', label: 'Qun', holds: (g) => g.kingdom === 'Qun' },
    { key: 'god', label: 'God', holds: (g) => g.kingdom === 'God' },
  ]).filter((tab) => tab.key !== 'god' || tab.entries.length > 0);
}

export function basicTabs(cards: WikiCard[]): WikiTab<WikiCard>[] {
  return splitIntoTabs(cards, [
    { key: 'sha', label: 'Slash', holds: (c) => c.id === 'sha' },
    // The Army expansion's fire and lightning Sha sit beside Sha.
    { key: 'fire-attack', label: 'Fire Attack', holds: (c) => c.id === 'fire-attack' },
    { key: 'lightning-attack', label: 'Lightning Attack', holds: (c) => c.id === 'lightning-attack' },
    { key: 'shan', label: 'Dodge', holds: (c) => c.id === 'shan' },
    { key: 'wine', label: 'Wine', holds: (c) => c.id === 'wine' },
    { key: 'peach', label: 'Peach', holds: (c) => c.id === 'peach' },
  ]);
}

export function equipmentTabs(cards: WikiCard[]): WikiTab<WikiCard>[] {
  return splitIntoTabs(cards, [
    { key: 'weapons', label: 'Weapons', holds: (c) => c.subtype === 'weapon' },
    { key: 'armors', label: 'Armors', holds: (c) => c.subtype === 'armor' },
    { key: 'defensive-mount', label: 'Defensive Mount', holds: (c) => c.subtype === 'horse' && c.mount === 'defensive' },
    { key: 'offensive-mount', label: 'Offensive Mount', holds: (c) => c.subtype === 'horse' && c.mount === 'offensive' },
    { key: 'other-mounts', label: 'Other Mounts', holds: (c) => c.subtype === 'horse' && c.mount === null, optional: true },
    { key: 'treasures', label: 'Treasures', holds: (c) => c.subtype === 'treasure', optional: true },
  ]);
}

export function toolTabs(cards: WikiCard[]): WikiTab<WikiCard>[] {
  return splitIntoTabs(cards, [
    { key: 'instant', label: 'Instant', holds: (c) => !c.delayed },
    { key: 'delayed', label: 'Delayed', holds: (c) => c.delayed },
  ]);
}

export function wikiGeneralTabs(addOnPackIds: readonly string[] = []): WikiTab<WikiGeneral>[] {
  return generalTabs(wikiGenerals(addOnPackIds));
}

const CARD_TABS: Record<WikiCard['category'], (cards: WikiCard[]) => WikiTab<WikiCard>[]> = {
  basic: basicTabs,
  equipment: equipmentTabs,
  tool: toolTabs,
};

export function wikiCardTabs(category: WikiCard['category'], deck: DeckId = DEFAULT_DECK_ID, addOnPackIds: readonly string[] = []): WikiTab<WikiCard>[] {
  return CARD_TABS[category](wikiCards(category, deck, addOnPackIds));
}
