import { Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { artSetProvenance, DEFAULT_ART_SET, generalSkinForce, generalSkinUrl, inWikiGeneralOrder, type GeneralForce } from 'content';
import { artGeneralName } from '../art-general-name';
import { ArtSets } from '../art-sets.service';
import { I18n } from '../i18n/i18n.service';
import type { MessageKey } from '../i18n/messages';
import { TPipe } from '../i18n/t.pipe';

const FORCES: readonly GeneralForce[] = ['Wei', 'Shu', 'Wu', 'Qun', 'God'];

// One art set on the Art Sets page: its artwork as a gallery of the Generals it covers, grouped by Force
// in the Wiki's order (base game, then expansions), with a button that makes it the global set. It only shows: one General's art is changed from that General's Wiki entry.
@Component({
  selector: 'app-art-set-gallery',
  imports: [MatButtonModule, TPipe],
  template: `
    @if (view(); as set) {
      <section class="set" [attr.data-set]="set.id">
        <header>
          <div>
            <p class="coverage">{{ 'artSets.coverage' | t: { count: set.count, total: set.total } }}</p>
            <p class="provenance">{{ set.provenance }}</p>
          </div>
          <button mat-stroked-button type="button" class="use" [disabled]="set.inUse" (click)="artSets.selectGlobal(set.id)">
            {{ (set.inUse ? 'artSetsPage.inUse' : 'artSetsPage.use') | t }}
          </button>
        </header>
        @if (set.missing > 0) {
          <p class="fallback-note">{{ noteKey(set.missing) | t: { count: set.missing } }}</p>
        }
        @for (group of set.groups; track group.force) {
          <section class="force" [attr.data-force]="group.force">
            <h4>{{ forceKey(group.force) | t }}</h4>
            <div class="tiles">
              @for (g of group.generals; track g.id) {
                <figure class="tile" [attr.data-general]="g.id">
                  <img [src]="g.url" alt="" />
                  <figcaption>{{ g.name }}</figcaption>
                </figure>
              }
            </div>
          </section>
        }
      </section>
    }
  `,
  styles: `
    :host { display: block; }
    .set { padding: 16px 0; }
    header { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 12px; }
    h4 { margin: 12px 0 6px; font: var(--mat-sys-title-small); }
    p { margin: 2px 0; }
    .coverage, .provenance, .fallback-note { color: var(--mat-sys-on-surface-variant); font-size: 0.9rem; }
    .use { min-height: 44px; }
    .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 10px; }
    .tile { margin: 0; display: grid; gap: 4px; justify-items: center; }
    .tile img { width: 100%; aspect-ratio: 3 / 4; object-fit: cover; object-position: top; border-radius: 6px; background: #e6e2d8; }
    figcaption { font-size: 0.8rem; text-align: center; overflow-wrap: anywhere; }
  `,
})
export class ArtSetGallery {
  protected readonly artSets = inject(ArtSets);
  private readonly i18n = inject(I18n);

  readonly set = input.required<string>();

  protected noteKey(missing: number): MessageKey {
    return missing === 1 ? 'artSetsPage.fallbackNote.one' : 'artSetsPage.fallbackNote';
  }

  protected forceKey(force: GeneralForce): MessageKey {
    return `label.kingdom.${force}`;
  }

  protected readonly view = computed(() => {
    const catalog = this.artSets.catalog;
    const id = this.set();
    const entry = catalog.sets[id];
    if (!entry) return null;
    const locale = this.i18n.locale();
    const total = catalog.sets[DEFAULT_ART_SET].portraits.length;
    const portraits = inWikiGeneralOrder(entry.portraits);
    const groups = FORCES.map((force) => ({
      force,
      generals: portraits
        .filter((general) => generalSkinForce(general) === force)
        .map((general) => ({
          id: general,
          name: artGeneralName(general, this.i18n),
          url: generalSkinUrl(general, { global: id, overrides: {}, catalog }) ?? '',
        })),
    })).filter((group) => group.generals.length > 0);
    return { id, count: entry.portraits.length, total, missing: total - entry.portraits.length, provenance: artSetProvenance(entry, locale), inUse: id === this.artSets.global(), groups };
  });
}
