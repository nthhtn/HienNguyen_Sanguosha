import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import type { MessageKey } from '../i18n/messages';
import { TPipe } from '../i18n/t.pipe';
import { LibraryMode, LibraryPage } from './library-mode';
import { LibraryModeSwitch } from './library-mode-switch';

const path = (url: string): string => url.split(/[?#]/)[0];

// The frame around a pack's Generals and card pages (/wiki/<pack>/<page>): the mode switch, a tab per pack of the mode
// (its own deck, then its expansion packs), then the page. The pack comes from the route's data, the page from the address.
@Component({
  selector: 'app-library-frame',
  imports: [RouterLink, RouterOutlet, TPipe, LibraryModeSwitch],
  template: `
    <div class="library-head">
      <app-library-mode-switch [links]="modeLinks()" [current]="mode()" />
      @if (packs().length > 1) {
        <nav class="library-packs" [attr.aria-label]="'nav.library' | t">
          @for (id of packs(); track id) {
            <a [routerLink]="packLink(id)" [class.active]="id === pack" [attr.aria-current]="id === pack ? 'page' : null">{{ packLabel(id) | t }}</a>
          }
        </nav>
      }
    </div>
    <router-outlet />
  `,
  styles: `
    :host { display: block; }
    .library-head { display: flex; flex-direction: column; gap: 8px; max-width: 960px; margin: 0 auto 8px; }
    .library-packs { display: flex; flex-wrap: wrap; gap: 4px; border-bottom: 1px solid var(--mat-sys-outline-variant); }
    .library-packs a { padding: 8px 16px; color: var(--mat-sys-on-surface); text-decoration: none; font: var(--mat-sys-title-small); border-bottom: 3px solid transparent; }
    .library-packs a.active { color: var(--mat-sys-primary); border-bottom-color: var(--mat-sys-primary); }
  `,
})
export class LibraryFrame {
  private readonly library = inject(LibraryMode);
  private readonly router = inject(Router);
  protected readonly pack = inject(ActivatedRoute).snapshot.data['pack'] as string;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => path(event.urlAfterRedirects)),
    ),
    { initialValue: path(this.router.url) },
  );
  // The page: the last segment of /wiki/<pack>/<page>.
  private readonly page = computed(() => (this.url().split('/').filter(Boolean).pop() ?? 'generals') as LibraryPage);

  protected readonly mode = computed(() => this.library.modeForPack(this.pack));
  protected readonly packs = computed(() => this.library.packsFor(this.mode()));

  // A mode that accepts this pack keeps the page as it is; another opens the same page in its own default pack.
  protected readonly modeLinks = computed(() =>
    Object.fromEntries(this.library.modes.map((m) => [m, this.library.packsFor(m).includes(this.pack) ? this.packLink(this.pack) : this.library.link(this.page(), m)])),
  );

  constructor() {
    // A pack only one offered mode accepts says which mode the person is in.
    const accepting = this.library.modes.filter((m) => this.library.packsFor(m).includes(this.pack));
    if (accepting.length === 1) this.library.remember(accepting[0]);
  }

  // The same page in another pack. No query: a kind tab (?tab=) of one pack may not exist in the other.
  protected packLink(id: string): string {
    return `/wiki/${this.library.slugFor(id)}/${this.page()}`;
  }

  protected packLabel(id: string): MessageKey {
    return `roomPack.${id}` as MessageKey;
  }
}
