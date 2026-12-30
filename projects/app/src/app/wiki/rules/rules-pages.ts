import type { MessageKey } from '../../i18n/messages';

// The Rules topics, in the order the index on the left lists them. Overview is the default page.
// A page with a `pack` is about an add-on pack: It is listed only where the build shows that pack.
export const RULES_PAGES: { path: string; label: MessageKey; pack?: string }[] = [
  { path: '/wiki/rules/overview', label: 'nav.rules.overview' },
  { path: '/wiki/rules/setup', label: 'rules.group.setup' },
  { path: '/wiki/rules/turn', label: 'rules.group.turn' },
  { path: '/wiki/rules/attack', label: 'rules.group.attack' },
  { path: '/wiki/rules/judgment', label: 'rules.group.judgment' },
  { path: '/wiki/rules/strategic-advantage', label: 'nav.rules.strategicAdvantage', pack: 'strategicAdvantage' },
  { path: '/wiki/rules/formation', label: 'nav.rules.formation', pack: 'formation' },
  { path: '/wiki/rules/glossary', label: 'nav.rules.glossary' },
];

// The same for Identity: its own Overview, Setup and Winning pages, and the shared Turn, Attack, Judgment and Glossary.
export const IDENTITY_RULES_PAGES: { path: string; label: MessageKey }[] = [
  { path: '/wiki/rules/identity/overview', label: 'nav.rules.overview' },
  { path: '/wiki/rules/identity/setup', label: 'rules.identity.group.setup' },
  { path: '/wiki/rules/identity/winning', label: 'rules.identity.group.winning' },
  { path: '/wiki/rules/identity/lord-skills', label: 'rules.identity.group.lordSkills' },
  { path: '/wiki/rules/identity/turn', label: 'rules.group.turn' },
  { path: '/wiki/rules/identity/attack', label: 'rules.group.attack' },
  { path: '/wiki/rules/identity/judgment', label: 'rules.group.judgment' },
  { path: '/wiki/rules/identity/glossary', label: 'nav.rules.glossary' },
];

// The Other Modes tab: one entry per custom mode, at /wiki/rules/other/<slug>. Each entry is one page that says how the mode differs
// from Identity, the basic mode. Adding a mode is one entry here, its page component and a route.
export interface CustomRulesMode {
  id: string;
  slug: string;
  label: MessageKey;
}

export const OTHER_RULES_ROOT = '/wiki/rules/other';

export const CUSTOM_RULES_MODES: readonly CustomRulesMode[] = [
  { id: 'landlord', slug: 'landlord', label: 'rules.identity.group.landlord' },
  { id: 'hulao-gate', slug: 'hulao-gate', label: 'rules.identity.group.hulaoGate' },
];
