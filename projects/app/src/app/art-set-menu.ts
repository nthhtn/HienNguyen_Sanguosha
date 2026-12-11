import { Component, Injector, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import type { loadArtSets } from './art-set-options';
import { I18n } from './i18n/i18n.service';
import { TPipe } from './i18n/t.pipe';

// The bar's art set picker (a palette button, left of Settings): a radio per set with its coverage, the one in use marked.
// Hidden while only one set ships. The sets load after start-up, since they need the content package.
@Component({
  selector: 'app-art-set-menu',
  imports: [MatButtonModule, MatIconModule, MatMenuModule, TPipe],
  template: `
    @if (options().length > 1) {
      <button mat-icon-button type="button" class="nav-art-sets" [matMenuTriggerFor]="menu" [attr.aria-label]="'nav.artSet' | t" [attr.title]="'nav.artSet' | t">
        <mat-icon>palette</mat-icon>
      </button>
      <mat-menu #menu="matMenu" class="art-set-panel">
        @for (set of options(); track set.id) {
          <button mat-menu-item type="button" role="menuitemradio" class="art-set" [class.active]="inUse() === set.id" [attr.aria-checked]="inUse() === set.id" (click)="choose(set.id)">
            <mat-icon>{{ inUse() === set.id ? 'radio_button_checked' : 'radio_button_unchecked' }}</mat-icon>{{ set.name }}
            <span class="coverage">{{ 'artSets.coverage' | t: { count: set.count, total: set.total } }}</span>
          </button>
        }
      </mat-menu>
    }
  `,
  styles: `
    :host { display: contents; }
    .nav-art-sets { color: var(--mat-sys-on-primary); }
    .coverage { margin-left: 8px; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
  `,
})
export class ArtSetMenu {
  private readonly i18n = inject(I18n);
  private readonly injector = inject(Injector);
  private readonly artSets = signal<ReturnType<typeof loadArtSets> | null>(null);
  protected readonly options = computed(() => this.artSets()?.options(this.i18n.locale()) ?? []);
  protected readonly inUse = computed(() => this.artSets()?.service.global() ?? null);

  constructor() {
    // A chunk that fails to load (offline, a stale deploy) only leaves the button out.
    void import('./art-set-options').then(({ loadArtSets }) => this.artSets.set(loadArtSets(this.injector))).catch(() => undefined);
  }

  protected choose(id: string): void {
    this.artSets()?.service.selectGlobal(id);
  }
}
