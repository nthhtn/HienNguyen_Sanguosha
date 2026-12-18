import { PACKS } from 'content';
import { LIBRARY_MODES as MODE_REGISTRATIONS } from './library-mode';
import type { LibraryRegistry } from './library-mode';

// The real registry with Identity and its pack development-only, as they were before 2026-12-11: a production build
// then has a mode to leave out.
export function developmentOnlyIdentityRegistry(): LibraryRegistry {
  return {
    modes: { ...MODE_REGISTRATIONS, identity: { ...MODE_REGISTRATIONS['identity'], production: false } },
    packs: { ...PACKS, identity: { ...PACKS['identity'], production: false } },
    slugs: { kingdomWars: 'kingdom-wars', identity: 'identity' },
  };
}

// The real registry plus a made-up expansion pack Guozhan accepts, served at /wiki/expansion/<page>.
export function expansionRegistry(): LibraryRegistry {
  return {
    modes: { ...MODE_REGISTRATIONS, guozhan: { ...MODE_REGISTRATIONS['guozhan'], packIds: ['kingdomWars', 'identity', 'expansion'] } },
    packs: { ...PACKS, expansion: { id: 'expansion', deckId: 'kingdomWars', production: true } },
    slugs: { kingdomWars: 'kingdom-wars', identity: 'identity', expansion: 'expansion' },
  };
}
