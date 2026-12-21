import { Component, computed, effect, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FEATURE_FLAGS } from '../../feature-flags';
import { LibraryMode, modeOffered } from '../../library/library-mode';
import { LibraryModeSwitch } from '../../library/library-mode-switch';
import { TPipe } from '../../i18n/t.pipe';
import { IDENTITY_RULES_PAGES, RULES_PAGES } from './rules-pages';
import { RulesMode, SHARED_RULES_PAGES } from './rules-mode';

// The frame around every Rules page: a switch between the modes (with Identity on), an index of the topics on the left,
// the page beside it.
@Component({
  selector: 'app-rules-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, TPipe, LibraryModeSwitch],
  template: `
    <div class="rules-layout" [class.has-mode]="hasSwitch">
      <div class="rules-side">
        @if (hasSwitch) {
          <app-library-mode-switch class="rules-mode" [links]="{ guozhan: guozhanLink(), identity: identityLink() }" [current]="mode.identity() ? 'identity' : 'guozhan'" />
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
    /* The app's toolbar is sticky, so everything that sticks here sits below it: --rules-bar is the toolbar's height (the app sets
       --mat-toolbar-standard-height to 44px on a phone layout, else Material's 64 px, 56 px under 600 px wide) and --rules-top adds,
       on a wide screen, a gap. The "On this page" bar (rules-groups.ts) reads --rules-top and --rules-mode-h too. */
    .rules-layout { --rules-bar: var(--mat-toolbar-standard-height, 64px); --rules-top: calc(var(--rules-bar) + 8px); --rules-mode-h: 0px; display: flex; align-items: flex-start; gap: 32px; max-width: 1120px; margin: 0 auto; }
    .rules-side { position: sticky; top: var(--rules-top); flex: 0 0 260px; max-height: calc(100vh - var(--rules-top) - 8px); overflow-y: auto; }
    .rules-mode { display: block; padding: 4px 0 12px 4px; }
    .rules-index { display: flex; flex-direction: column; padding: 4px 0; border-right: 1px solid var(--mat-sys-outline-variant); }
    .rules-index a { padding: 14px 24px; color: var(--mat-sys-on-surface); text-decoration: none; border-left: 4px solid transparent; font: var(--mat-sys-title-medium); }
    .rules-index a:hover { background: var(--mat-sys-surface-container); }
    .rules-index a.active { border-left-color: var(--mat-sys-primary); color: var(--mat-sys-primary); background: var(--mat-sys-secondary-container); font-weight: 500; }
    .rules-page { flex: 1 1 0; min-width: 0; }
    @media (max-width: 720px) {
      .rules-layout { --rules-top: var(--rules-bar); flex-direction: column; gap: 8px; }
      .rules-layout.has-mode { --rules-mode-h: 48px; }
      /* On a phone the mode switch is the one thing that stays, so it leaves the side box and sticks to the whole layout. */
      .rules-side { display: contents; }
      .rules-mode { align-self: stretch; position: sticky; top: var(--rules-top); z-index: 3; box-sizing: border-box; height: var(--rules-mode-h); padding: 8px 4px; background: var(--mat-sys-surface); }
      .rules-index { flex-direction: row; flex-wrap: wrap; gap: 4px; width: 100%; border-right: 0; border-bottom: 1px solid var(--mat-sys-outline-variant); padding-bottom: 8px; }
      .rules-index a { border-left: 0; border-radius: 16px; padding: 8px 16px; font: var(--mat-sys-title-small); }
    }
    @media (max-width: 599px) {
      .rules-layout { --rules-bar: var(--mat-toolbar-mobile-height, 56px); }
    }
  `,
})
export class RulesShell {
  protected readonly mode = inject(RulesMode);
  private readonly library = inject(LibraryMode);
  // The switch shows while the build offers more than one mode (the Library's rule, not the Identity flag).
  protected readonly hasSwitch = this.library.modes.length > 1;
  private readonly productionOnly = inject(FEATURE_FLAGS).productionContent;
  private readonly identityPages = IDENTITY_RULES_PAGES.filter((p) => !p.modeId || modeOffered(p.modeId, this.productionOnly));
  protected readonly pages = computed(() => (this.mode.identity() ? this.identityPages : RULES_PAGES));
  private readonly shared = computed(() => (SHARED_RULES_PAGES as readonly string[]).includes(this.mode.page()));

  constructor() {
    // Opening a mode's Rules page makes it the Library's remembered mode.
    effect(() => this.library.remember(this.mode.identity() ? 'identity' : 'guozhan'));
  }

  // Each link opens the current page in its mode, or that mode's Overview when the current page is the other mode's own
  // (Winning exists only in Identity).
  protected readonly guozhanLink = computed(() => (!this.mode.identity() || this.shared() ? `/wiki/rules/${this.mode.page()}` : '/wiki/rules/overview'));
  protected readonly identityLink = computed(() => (this.mode.identity() || this.shared() ? `/wiki/rules/identity/${this.mode.page()}` : '/wiki/rules/identity/overview'));
}
