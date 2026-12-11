import { Component, Injector, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TPipe } from './i18n/t.pipe';

// The bar's art set button (a palette, left of Settings): opens the art set popup. Shown only when more than one set ships.
// Both what it checks and the popup load after start-up: they need the content package, which would otherwise weigh on
// every first load.
@Component({
  selector: 'app-art-set-button',
  imports: [MatButtonModule, MatIconModule, TPipe],
  template: `
    @if (offered()) {
      <button mat-icon-button type="button" class="nav-art-sets" (click)="open()" [attr.aria-label]="'nav.artSets' | t" [attr.title]="'nav.artSets' | t">
        <mat-icon>palette</mat-icon>
      </button>
    }
  `,
  styles: `
    :host { display: contents; }
    .nav-art-sets { color: var(--mat-sys-on-primary); }
  `,
})
export class ArtSetButton {
  private readonly injector = inject(Injector);
  protected readonly offered = signal(false);

  constructor() {
    // A chunk that fails to load (offline, a stale deploy) only leaves the button out.
    void import('./art-sets.service').then(({ ArtSets }) => this.offered.set(this.injector.get(ArtSets).multiple)).catch(() => undefined);
  }

  protected async open(): Promise<void> {
    const { openArtSetsDialog } = await import('./art-sets-dialog');
    openArtSetsDialog(this.injector);
  }
}
