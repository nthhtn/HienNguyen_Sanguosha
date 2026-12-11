import { inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { MODE_REGISTRATIONS, PACKS } from 'content';
import { FEATURE_FLAGS } from '../feature-flags';

// The Library's pages: Generals, the three card pages and Rules.
export type LibraryPage = 'generals' | 'basic' | 'equipment' | 'tools' | 'rules';

// What only the UI knows about a pack: the address segment of its pages, /wiki/<slug>/<page>. Which modes accept a pack
// comes from content's registry, never from here.
export const LIBRARY_PACKS: Record<string, { slug: string }> = {
  kingdomWars: { slug: 'kingdom-wars' },
  identity: { slug: 'identity' },
};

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

  readonly modes: readonly string[] = Object.values(MODE_REGISTRATIONS)
    .filter((m) => !this.productionOnly || m.production)
    .map((m) => m.id);

  // A stored mode this build does not offer reads as the default, and the stored value is kept for a build that does.
  private readonly chosen = signal(this.offered(read()) ?? DEFAULT_MODE);
  readonly mode = this.chosen.asReadonly();

  packsFor(modeId: string): readonly string[] {
    const mode = Object.hasOwn(MODE_REGISTRATIONS, modeId) ? MODE_REGISTRATIONS[modeId] : undefined;
    return (mode?.packIds ?? []).filter((id) => Object.hasOwn(PACKS, id) && (!this.productionOnly || PACKS[id].production));
  }

  // The remembered mode when it accepts the pack, else the first offered mode that does.
  modeForPack(packId: string): string {
    if (this.packsFor(this.mode()).includes(packId)) return this.mode();
    return this.modes.find((m) => this.packsFor(m).includes(packId)) ?? this.mode();
  }

  packForSlug(slug: string): string | undefined {
    return Object.keys(LIBRARY_PACKS).find((id) => LIBRARY_PACKS[id].slug === slug);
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
    const registration = Object.hasOwn(MODE_REGISTRATIONS, modeId) ? MODE_REGISTRATIONS[modeId] : undefined;
    const pack = registration && packs.includes(registration.defaultPackId) ? registration.defaultPackId : packs[0];
    return `/wiki/${LIBRARY_PACKS[pack]?.slug ?? LIBRARY_PACKS['kingdomWars'].slug}/${page}`;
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
