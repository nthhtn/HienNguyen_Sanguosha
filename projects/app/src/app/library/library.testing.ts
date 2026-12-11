import { MODE_REGISTRATIONS, PACKS } from 'content';
import type { LibraryRegistry } from './library-mode';

// The real registry plus a made-up expansion pack Guozhan accepts, served at /wiki/expansion/<page>.
export function expansionRegistry(): LibraryRegistry {
  return {
    modes: { ...MODE_REGISTRATIONS, guozhan: { ...MODE_REGISTRATIONS['guozhan'], packIds: ['kingdomWars', 'identity', 'expansion'] } },
    packs: { ...PACKS, expansion: { id: 'expansion', deckId: 'kingdomWars', production: true } },
    slugs: { kingdomWars: 'kingdom-wars', identity: 'identity', expansion: 'expansion' },
  };
}
