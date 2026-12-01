import { Component, Injector, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { artSetName, DEFAULT_ART_SET, generalSkinUrl } from 'content';
import { ArtSets } from './art-sets.service';
import { I18n } from './i18n/i18n.service';
import { TPipe } from './i18n/t.pipe';

// One General for each Force, shown for every set so the sets can be compared by the same faces.
const REPRESENTATIVES = ['cao-cao', 'liu-bei', 'sun-quan', 'zhang-jiao'];
const PREVIEWS = REPRESENTATIVES.length;

// The art set picker: one global set for every General. One General's art is changed from its entry in the Wiki's
// General pages, so there is no per General list here. The choice lives in ArtSets.
@Component({
  selector: 'app-art-sets-dialog',
  imports: [MatDialogModule, MatButtonModule, RouterLink, TPipe],
  template: `
    <h2 mat-dialog-title>{{ 'artSets.title' | t }}</h2>
    <mat-dialog-content class="content">
      <p class="hint">{{ 'artSets.globalHint' | t }}</p>
      <div class="sets" role="radiogroup" [attr.aria-label]="'artSets.global' | t">
        @for (set of sets(); track set.id) {
          <label class="set" [class.selected]="artSets.global() === set.id">
            <input type="radio" name="art-set" [value]="set.id" [checked]="artSets.global() === set.id" (change)="artSets.selectGlobal(set.id)" />
            <span class="name">{{ set.name }}</span>
            <span class="coverage">{{ 'artSets.coverage' | t: { count: set.count, total: total() } }}</span>
            <span class="previews">
              @for (p of set.previews; track p.id) {
                <img [src]="p.url" [attr.data-general]="p.id" alt="" />
              }
            </span>
          </label>
        }
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <a mat-button class="browse" routerLink="/wiki/art-sets" mat-dialog-close>{{ 'artSets.browse' | t }}</a>
      <button mat-button mat-dialog-close>{{ 'artSets.done' | t }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    .content { display: grid; gap: 8px; min-width: min(420px, 100%); }
    .hint { margin: 0 0 4px; color: #666; font-size: 0.85rem; }
    .sets { display: grid; gap: 8px; }
    .set { display: grid; grid-template-columns: auto 1fr; grid-template-areas: 'radio name' 'radio coverage' '. previews'; gap: 2px 10px; align-items: center; padding: 8px 10px; border: 1px solid #c8c8c8; border-radius: 8px; cursor: pointer; }
    .set.selected { border-color: var(--mat-sys-primary, #1d5fa8); background: color-mix(in srgb, var(--mat-sys-primary, #1d5fa8) 10%, transparent); }
    .set input { grid-area: radio; accent-color: var(--mat-sys-primary, #1d5fa8); }
    .name { grid-area: name; font-weight: 600; }
    .coverage { grid-area: coverage; color: #666; font-size: 0.85rem; }
    .previews { grid-area: previews; display: flex; gap: 6px; margin-top: 4px; }
    .previews img { width: 44px; height: 58px; object-fit: cover; object-position: top; border-radius: 4px; }
  `,
})
export class ArtSetsDialog {
  protected readonly artSets = inject(ArtSets);
  private readonly i18n = inject(I18n);

  protected readonly total = computed(() => this.artSets.catalog.sets[DEFAULT_ART_SET].portraits.length);

  protected readonly sets = computed(() => {
    const catalog = this.artSets.catalog;
    const locale = this.i18n.locale();
    return catalog.order.map((id) => {
      const entry = catalog.sets[id];
      // The representatives the set covers; a set missing one is topped up with its own first Generals.
      const picked = REPRESENTATIVES.filter((general) => entry.portraits.includes(general));
      const shown = [...picked, ...entry.portraits.filter((general) => !picked.includes(general))].slice(0, PREVIEWS);
      return {
        id,
        name: artSetName(entry, locale),
        count: entry.portraits.length,
        previews: shown.map((general) => ({ id: general, url: generalSkinUrl(general, { global: id, overrides: {}, catalog }) ?? '' })),
      };
    });
  });
}

// Opens the picker. The app bar calls this through a dynamic import, so the dialog code and what it needs load only when asked for.
export function openArtSetsDialog(injector: Injector): void {
  injector.get(MatDialog).open(ArtSetsDialog);
}
