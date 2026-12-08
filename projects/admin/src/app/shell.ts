import { Component, inject, input, output } from '@angular/core';
import { I18n } from './i18n/i18n.service';
import { LOCALES } from './i18n/locales';
import { TPipe } from './i18n/t.pipe';

// The admin app's title bar: its name, a language switch and Sign Out (when signed in). Nothing from the game.
@Component({
  selector: 'adm-shell',
  imports: [TPipe],
  styleUrl: './shell.css',
  template: `
    <header class="bar">
      <h1>{{ 'admin.title' | t }}</h1>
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
  protected readonly locales = LOCALES;
  readonly signedIn = input(false);
  readonly signOut = output<void>();
}
