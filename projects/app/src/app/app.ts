import { NgTemplateOutlet } from '@angular/common';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { Component, HostListener, Injector, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { DEV_PREVIEW } from './dev/dev-routes';
import { AuthService } from './auth/auth.service';
import { FEATURE_FLAGS } from './feature-flags';
import { InstallPrompt } from './install-prompt.service';
import { Layout } from './layout.service';
import { MusicService } from './music.service';
import type { LibraryMode, LibraryPage } from './library/library-mode';
import { ArtSetButton } from './art-set-button';
import { SettingsMenu } from './settings-menu';
import { I18n } from './i18n/i18n.service';
import type { MessageKey } from './i18n/messages';
import { TPipe } from './i18n/t.pipe';

@Component({
  imports: [NgTemplateOutlet, CdkTrapFocus, RouterOutlet, RouterLink, RouterLinkActive, MatToolbarModule, MatIconModule, MatButtonModule, MatMenuModule, ArtSetButton, SettingsMenu, TPipe],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private readonly i18n = inject(I18n);
  protected readonly title = computed(() => this.i18n.t('app.title'));
  private readonly injector = inject(Injector);
  // The Library service loads after start-up: it needs the content package, which would otherwise weigh on every first
  // load. Until it arrives the links open the default mode's pages.
  private readonly library = signal<LibraryMode | null>(null);
  // The Library menu's pages, in order; each opens in the remembered mode.
  protected readonly libraryPages: { id: LibraryPage; label: MessageKey }[] = [
    { id: 'generals', label: 'nav.cards.generals' },
    { id: 'basic', label: 'nav.cards.basic' },
    { id: 'equipment', label: 'nav.cards.equipment' },
    { id: 'tools', label: 'nav.cards.tools' },
    { id: 'rules', label: 'nav.rules' },
  ];

  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects)
    ),
    { initialValue: this.router.url }
  );
  protected readonly playActive = computed(() => /^\/(setup|game)(\/|$|\?)/.test(this.url()));
  protected readonly devPreview = DEV_PREVIEW;
  protected readonly previewActive = computed(() => /^\/preview(\/|$|\?)/.test(this.url()));
  protected readonly onlineActive = computed(() => /^\/(rooms|my-games)(\/|$|\?)/.test(this.url()));

  protected libraryLink(page: LibraryPage): string {
    return this.library()?.link(page) ?? (page === 'rules' ? '/wiki/rules/overview' : `/wiki/kingdom-wars/${page}`);
  }

  // A page of the Library: the Rules pages of any mode, or a pack's page of that kind (/wiki/<pack>/<page>).
  protected pageActive(page: LibraryPage): boolean {
    const path = this.url().split(/[?#]/)[0];
    return page === 'rules' ? /^\/wiki\/rules(\/|$)/.test(path) : new RegExp(`^/wiki/[a-z-]+/${page}$`).test(path);
  }
  protected readonly libraryActive = computed(() => /^\/wiki(\/|$|\?)/.test(this.url()) && !this.artPageActive());
  protected readonly artPageActive = computed(() => /^\/wiki\/art-sets(\/|$|\?)/.test(this.url()));
  protected readonly tutorialActive = computed(() => /^\/tutorial(\/|$|\?)/.test(this.url()));

  protected readonly flags = inject(FEATURE_FLAGS);

  protected readonly auth = inject(AuthService);
  protected readonly layout = inject(Layout);
  // Listens from the start: Chrome offers to install once, early.
  private readonly installPrompt = inject(InstallPrompt);

  constructor() {
    // Choosing a page from the drawer, or any other way of navigating, leaves the drawer closed.
    effect(() => {
      this.url();
      untracked(() => this.layout.closeNav());
    });
    inject(MusicService).start();
    void this.auth.load();
    void import('./library/library-mode').then(({ LibraryMode }) => this.library.set(this.injector.get(LibraryMode)));
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.layout.closeNav();
  }

  protected async signOut(): Promise<void> {
    try {
      await this.auth.signOut();
    } catch {
      // Still signed in on the server; the menu keeps showing the account.
      return;
    }
    await this.router.navigateByUrl('/setup');
  }
}
