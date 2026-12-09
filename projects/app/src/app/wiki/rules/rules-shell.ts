import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FEATURE_FLAGS } from '../../feature-flags';
import { TPipe } from '../../i18n/t.pipe';
import { IDENTITY_RULES_PAGES, RULES_PAGES } from './rules-pages';
import { RulesMode, SHARED_RULES_PAGES } from './rules-mode';

// The frame around every Rules page: a switch between the modes (with Identity on), an index of the topics on the left,
// the page beside it.
@Component({
  selector: 'app-rules-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, TPipe],
  template: `
    <div class="rules-layout">
      <div class="rules-side">
        @if (identityOn) {
          <nav class="rules-mode" [attr.aria-label]="'rules.mode.label' | t">
            <a [routerLink]="guozhanLink()" [attr.aria-current]="mode.identity() ? null : 'page'" [class.active]="!mode.identity()">{{ 'roomMode.guozhan' | t }}</a>
            <a [routerLink]="identityLink()" [attr.aria-current]="mode.identity() ? 'page' : null" [class.active]="mode.identity()">{{ 'roomMode.identity' | t }}</a>
          </nav>
        }
        <nav class="rules-index" [attr.aria-label]="'nav.rules' | t">
          @for (page of pages(); track page.path) {
            <a [routerLink]="page.path" routerLinkActive="active" ariaCurrentWhenActive="page">{{ page.label | t }}</a>
          }
        </nav>
      </div>
      <div class="rules-page"><router-outlet /></div>
    </div>
  `,
  styles: `
    :host { display: block; }
    .rules-layout { display: flex; align-items: flex-start; gap: 32px; max-width: 1120px; margin: 0 auto; }
    .rules-side { position: sticky; top: 8px; flex: 0 0 260px; }
    .rules-mode { display: flex; gap: 4px; padding: 4px 0 12px 4px; }
    .rules-mode a { padding: 6px 16px; border-radius: 16px; color: var(--mat-sys-on-surface); text-decoration: none; font: var(--mat-sys-label-large); border: 1px solid var(--mat-sys-outline-variant); }
    .rules-mode a.active { background: var(--mat-sys-secondary-container); color: var(--mat-sys-on-secondary-container); border-color: transparent; }
    .rules-index { display: flex; flex-direction: column; padding: 4px 0; border-right: 1px solid var(--mat-sys-outline-variant); }
    .rules-index a { padding: 14px 24px; color: var(--mat-sys-on-surface); text-decoration: none; border-left: 4px solid transparent; font: var(--mat-sys-title-medium); }
    .rules-index a:hover { background: var(--mat-sys-surface-container); }
    .rules-index a.active { border-left-color: var(--mat-sys-primary); color: var(--mat-sys-primary); background: var(--mat-sys-secondary-container); font-weight: 500; }
    .rules-page { flex: 1 1 0; min-width: 0; }
    @media (max-width: 720px) {
      .rules-layout { flex-direction: column; gap: 8px; }
      .rules-side { position: static; width: 100%; }
      .rules-index { flex-direction: row; flex-wrap: wrap; gap: 4px; width: 100%; border-right: 0; border-bottom: 1px solid var(--mat-sys-outline-variant); padding-bottom: 8px; }
      .rules-index a { border-left: 0; border-radius: 16px; padding: 8px 16px; font: var(--mat-sys-title-small); }
    }
  `,
})
export class RulesShell {
  protected readonly mode = inject(RulesMode);
  protected readonly identityOn = inject(FEATURE_FLAGS).identity;
  protected readonly pages = computed(() => (this.mode.identity() ? IDENTITY_RULES_PAGES : RULES_PAGES));
  private readonly shared = computed(() => (SHARED_RULES_PAGES as readonly string[]).includes(this.mode.page()));

  // Each link opens the current page in its mode, or that mode's Overview when the current page is the other mode's own
  // (Winning exists only in Identity).
  protected readonly guozhanLink = computed(() => (!this.mode.identity() || this.shared() ? `/wiki/rules/${this.mode.page()}` : '/wiki/rules/overview'));
  protected readonly identityLink = computed(() => (this.mode.identity() || this.shared() ? `/wiki/rules/identity/${this.mode.page()}` : '/wiki/rules/identity/overview'));
}
