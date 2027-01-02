import { readFileSync } from 'fs';
import { join } from 'path';
import { buildContentRegistry, packDeckEntries } from 'content';
import { IGNORED, LEGACY_HANDLED } from './coverage';
import { KINGDOM_WARS_RULES } from './kingdom-wars';

// Every Kingdom Wars card, and every skill of a Kingdom Wars General, or gained in play, that is not compulsory, not Lord and has an
// active, a conversion, a trigger or a change to a Compete's number (which asks), is covered by exactly one of: a bot rule, the legacy ladder, or a stated reason.
const deckCardIds = (): string[] => {
  const deck = JSON.parse(readFileSync(join(__dirname, '../../../../content/data/decks/kingdom-wars/deck.json'), 'utf8'));
  return [...new Set<string>(deck.entries.map((e: { cardId: string }) => e.cardId))];
};

// The packs' cards the registry has: one of a later part is not required until it is registered.
const packIds = (): string[] => {
  const { cards } = buildContentRegistry();
  return ['strategicAdvantage', 'formation'].flatMap(packDeckEntries).map((e) => e.cardId).filter((id) => cards.has(id));
};

const decisionSkillIds = (): string[] => {
  const { generals, skills } = buildContentRegistry();
  const printed = [...generals.values()].filter((general) => general.id.startsWith('kingdomWars:')).flatMap((general) => general.skills);
  const gained = [...(skills?.values() ?? [])].filter((skill) => skill.id.startsWith('kingdomWars:'));
  return [...new Set([...printed, ...gained].filter((s) => !s.compulsory && !s.lord && (s.active || s.conversions?.length || s.triggers?.length || s.modifiers?.competeShift)).map((s) => s.id))];
};

describe('bot coverage of the Kingdom Wars deck', () => {
  const required = [...new Set([...deckCardIds(), ...packIds()]), ...decisionSkillIds()];
  const lists = (id: string): string[] => [
    ...(KINGDOM_WARS_RULES.has(id) ? ['KINGDOM_WARS_RULES'] : []),
    ...(LEGACY_HANDLED.includes(id) ? ['LEGACY_HANDLED'] : []),
    ...(id in IGNORED ? ['IGNORED'] : []),
  ];

  it('finds the deck', () => {
    expect(required.length).toBeGreaterThan(50);
  });

  it('puts every card and skill in a list', () => {
    expect(required.filter((id) => lists(id).length === 0)).toEqual([]);
  });

  it('puts no card or skill in two lists', () => {
    expect(required.filter((id) => lists(id).length > 1).map((id) => `${id}: ${lists(id).join(' + ')}`)).toEqual([]);
  });

  it('lists no id that is not in the deck', () => {
    // 'alliance-marks' plays a rule of the game (ContentRegistry.allianceGift), not a card or a skill.
    const known = new Set([...required, 'alliance-marks']);
    const listed = [...KINGDOM_WARS_RULES.keys(), ...LEGACY_HANDLED, ...Object.keys(IGNORED)];
    expect(listed.filter((id) => !known.has(id))).toEqual([]);
  });

  it('gives every ignored id a reason', () => {
    expect(Object.entries(IGNORED).filter(([, reason]) => !reason.trim())).toEqual([]);
  });
});
