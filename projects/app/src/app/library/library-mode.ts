import { inject, Injectable, InjectionToken, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { MODE_REGISTRATIONS, PACKS, libraryAddOnPackIds } from 'content';
import type { ContentPackRegistration, ModeRegistration } from 'content';
import { CUSTOM_RULES_MODES, OTHER_RULES_ROOT } from '../wiki/rules/rules-pages';
import { FEATURE_FLAGS } from '../feature-flags';

// The Library's pages: Generals, the three card pages and Rules.
export type LibraryPage = 'generals' | 'basic' | 'equipment' | 'tools' | 'rules';

// What only the UI knows about a pack: the address segment of its pages, /wiki/<slug>/<page>. Which modes accept a pack
// comes from content's registry, never from here.
export const LIBRARY_PACKS: Record<string, { slug: string }> = {
  kingdomWars: { slug: 'kingdom-wars' },
  identity: { slug: 'identity' },
};

// What the Wiki reads: content's modes and packs, and each pack's address segment. A token so a test can add a pack.
export interface LibraryRegistry {
  modes: Record<string, Pick<ModeRegistration, 'id' | 'packIds' | 'defaultPackId' | 'production'>>;
  packs: Record<string, ContentPackRegistration>;
  slugs: Record<string, string>;
}
// The modes the Library has pages for: a mode flagged inLibrary false (Landlord, Hulao Gate) has none yet, so the Wiki does not offer it.
export const LIBRARY_MODES: Record<string, ModeRegistration> = Object.fromEntries(Object.entries(MODE_REGISTRATIONS).filter(([, m]) => m.inLibrary !== false));
export const LIBRARY_REGISTRY = new InjectionToken<LibraryRegistry>('LIBRARY_REGISTRY', {
  providedIn: 'root',
  factory: () => ({ modes: LIBRARY_MODES, packs: PACKS, slugs: Object.fromEntries(Object.entries(LIBRARY_PACKS).map(([id, p]) => [id, p.slug])) }),
});

// Where each mode's Rules pages live.
export const LIBRARY_RULES_ROOT: Record<string, string> = {
  guozhan: '/wiki/rules',
  identity: '/wiki/rules/identity',
};

const KEY = 'library-mode';
const DEFAULT_MODE = 'guozhan';

// The mode the Library shows, remembered between pages and visits, and the modes and packs this build offers: a
// production build offers only those whose registration is production, a development build offers every one.
@Injectable({ providedIn: 'root' })
export class LibraryMode {
  private readonly productionOnly = inject(FEATURE_FLAGS).productionContent;
  private readonly registry = inject(LIBRARY_REGISTRY);

  readonly modes: readonly string[] = Object.values(this.registry.modes)
    .filter((m) => !this.productionOnly || m.production)
    .map((m) => m.id);

  // A stored mode this build does not offer reads as the default, and the stored value is kept for a build that does.
  private readonly chosen = signal(this.offered(read()) ?? DEFAULT_MODE);
  readonly mode = this.chosen.asReadonly();

  // The Wiki's packs of a mode: its own deck's pack, then each expansion pack it accepts. An add-on pack has no pages of
  // its own: its Generals are listed with its deck's Generals. A pack that is another mode's own
  // deck belongs to that mode's Wiki, even when this mode can be played with it (Guozhan with the Identity deck).
  packsFor(modeId: string): readonly string[] {
    const { modes, packs } = this.registry;
    const mode = Object.hasOwn(modes, modeId) ? modes[modeId] : undefined;
    if (!mode) return [];
    const othersOwn = new Set(Object.values(modes).filter((m) => m.id !== modeId).map((m) => m.defaultPackId));
    return mode.packIds.filter((id) => Object.hasOwn(packs, id) && !packs[id].addOn && (!this.productionOnly || packs[id].production) && (id === mode.defaultPackId || !othersOwn.has(id)));
  }

  // The remembered mode when it accepts the pack, else the first offered mode that does.
  modeForPack(packId: string): string {
    if (this.packsFor(this.mode()).includes(packId)) return this.mode();
    return this.modes.find((m) => this.packsFor(m).includes(packId)) ?? this.mode();
  }

  packForSlug(slug: string): string | undefined {
    return Object.keys(this.registry.slugs).find((id) => this.registry.slugs[id] === slug);
  }

  // The address segment of a pack's pages.
  slugFor(packId: string): string {
    return this.registry.slugs[packId] ?? LIBRARY_PACKS['kingdomWars'].slug;
  }

  remember(modeId: string): void {
    if (!this.modes.includes(modeId)) return;
    this.chosen.set(modeId);
    try {
      localStorage.setItem(KEY, modeId);
    } catch {
      // Not remembered; the choice still holds for this visit.
    }
  }

  // The address of a Library page in a mode: its Rules Overview, or the page of its default pack.
  link(page: LibraryPage, modeId: string = this.mode()): string {
    if (page === 'rules') return `${LIBRARY_RULES_ROOT[modeId] ?? LIBRARY_RULES_ROOT[DEFAULT_MODE]}/overview`;
    const packs = this.packsFor(modeId);
    const registration = Object.hasOwn(this.registry.modes, modeId) ? this.registry.modes[modeId] : undefined;
    const pack = registration && packs.includes(registration.defaultPackId) ? registration.defaultPackId : packs[0];
    return `/wiki/${this.slugFor(pack)}/${page}`;
  }

  private offered(modeId: string | null): string | undefined {
    return modeId !== null && this.modes.includes(modeId) ? modeId : undefined;
  }
}

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

// Sends an Identity Rules address to the Guozhan Overview when the Library does not offer Identity: the same rule as the
// mode switch, so the switch never links to a page this guard turns away.
export const identityRulesOffered: CanActivateFn = () =>
  inject(LibraryMode).modes.includes('identity') ? true : inject(Router).parseUrl('/wiki/rules/overview');

// A Rules page about an add-on pack: a build that does not show the pack sends its address to the Guozhan Overview.
export const packRulesOffered = (packId: string): CanActivateFn => () =>
  libraryAddOnPackIds(inject(FEATURE_FLAGS).productionContent).includes(packId) ? true : inject(Router).parseUrl('/wiki/rules/overview');

// Whether this build offers a mode: a production build offers only the modes whose registration is production. Unlike
// LibraryMode.modes it counts the modes the Library has no pages of its own for (Landlord's Rules page sits under Identity).
export function modeOffered(modeId: string, productionOnly: boolean): boolean {
  return Object.hasOwn(MODE_REGISTRATIONS, modeId) && (!productionOnly || MODE_REGISTRATIONS[modeId].production);
}

// Sends a custom mode's Rules address to the Identity Overview when this build does not offer the mode.
export const customRulesOffered = (modeId: string): CanActivateFn => () =>
  modeOffered(modeId, inject(FEATURE_FLAGS).productionContent) ? true : inject(Router).parseUrl('/wiki/rules/identity/overview');

// Sends the Other Modes address to the Identity Overview when this build offers no custom mode.
export const otherRulesOffered: CanActivateFn = () =>
  CUSTOM_RULES_MODES.some((m) => modeOffered(m.id, inject(FEATURE_FLAGS).productionContent)) ? true : inject(Router).parseUrl('/wiki/rules/identity/overview');

// The entry the Other Modes tab opens: the first custom mode this build offers.
export function firstOtherRulesEntry(): string {
  const offered = CUSTOM_RULES_MODES.find((m) => modeOffered(m.id, inject(FEATURE_FLAGS).productionContent));
  return offered ? `${OTHER_RULES_ROOT}/${offered.slug}` : '/wiki/rules/identity/overview';
}
