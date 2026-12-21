import type { MessageKey } from '../../i18n/messages';

// The Rules topics, in the order the index on the left lists them. Overview is the default page.
export const RULES_PAGES: { path: string; label: MessageKey }[] = [
  { path: '/wiki/rules/overview', label: 'nav.rules.overview' },
  { path: '/wiki/rules/setup', label: 'rules.group.setup' },
  { path: '/wiki/rules/turn', label: 'rules.group.turn' },
  { path: '/wiki/rules/attack', label: 'rules.group.attack' },
  { path: '/wiki/rules/judgment', label: 'rules.group.judgment' },
  { path: '/wiki/rules/glossary', label: 'nav.rules.glossary' },
];

// The same for Identity: its own Overview, Setup and Winning pages, and the shared Turn, Attack, Judgment and Glossary.
// A page with a modeId is listed only while the build offers that mode.
export const IDENTITY_RULES_PAGES: { path: string; label: MessageKey; modeId?: string }[] = [
  { path: '/wiki/rules/identity/overview', label: 'nav.rules.overview' },
  { path: '/wiki/rules/identity/setup', label: 'rules.identity.group.setup' },
  { path: '/wiki/rules/identity/winning', label: 'rules.identity.group.winning' },
  { path: '/wiki/rules/identity/lord-skills', label: 'rules.identity.group.lordSkills' },
  { path: '/wiki/rules/identity/landlord', label: 'rules.identity.group.landlord', modeId: 'landlord' },
  { path: '/wiki/rules/identity/hulao-gate', label: 'rules.identity.group.hulaoGate', modeId: 'hulao-gate' },
  { path: '/wiki/rules/identity/turn', label: 'rules.group.turn' },
  { path: '/wiki/rules/identity/attack', label: 'rules.group.attack' },
  { path: '/wiki/rules/identity/judgment', label: 'rules.group.judgment' },
  { path: '/wiki/rules/identity/glossary', label: 'nav.rules.glossary' },
];
