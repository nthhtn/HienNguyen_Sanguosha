import { Component, computed, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { I18n } from './i18n/i18n.service';
import { LOCALES } from './i18n/locales';
import { TPipe } from './i18n/t.pipe';

type Section = 'users' | 'generals' | 'modes';

// The admin app's title bar: its name, the pages (when signed in), a language switch and Sign Out. Nothing from the game.
@Component({
  selector: 'adm-shell',
  imports: [RouterLink, TPipe],
  styleUrl: './shell.css',
  template: `
    <header class="bar">
      <h1>{{ 'admin.title' | t }}</h1>
      @if (signedIn()) {
        <nav [attr.aria-label]="'admin.nav.aria' | t">
          <a routerLink="/" [attr.aria-current]="current() === 'users' ? 'page' : null">{{ 'admin.nav.users' | t }}</a>
          <a routerLink="/generals" [attr.aria-current]="current() === 'generals' ? 'page' : null">{{ 'admin.nav.generals' | t }}</a>
          <a routerLink="/modes" [attr.aria-current]="current() === 'modes' ? 'page' : null">{{ 'admin.nav.modes' | t }}</a>
        </nav>
      }
      <span class="grow"></span>
      <div class="lang" role="group" [attr.aria-label]="'language.aria' | t">
        @for (item of locales; track item.code) {
          <button type="button" [attr.aria-pressed]="i18n.locale() === item.code" (click)="i18n.setLocale(item.code)">{{ item.name }}</button>
        }
      </div>
      @if (signedIn()) {
        <button type="button" class="sign-out" (click)="signOut.emit()">{{ 'admin.signOut' | t }}</button>
      }
    </header>
  `,
})
export class Shell {
  protected readonly i18n = inject(I18n);
  private readonly router = inject(Router);
  protected readonly locales = LOCALES;
  readonly signedIn = input(false);
  readonly signOut = output<void>();

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url)
    ),
    { initialValue: this.router.url }
  );

  // The section the page belongs to; a user's page counts as Users.
  protected readonly current = computed<Section | null>(() => {
    const path = this.url().split(/[?#]/)[0];
    if (path === '/' || path.startsWith('/users')) return 'users';
    if (path.startsWith('/generals')) return 'generals';
    if (path.startsWith('/modes')) return 'modes';
    return null;
  });
}
