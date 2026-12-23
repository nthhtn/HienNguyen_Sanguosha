import { Component, computed, effect, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { libraryAddOnPackIds } from 'content';
import { FEATURE_FLAGS } from '../../feature-flags';
import { LibraryMode, modeOffered } from '../../library/library-mode';
import { LibraryModeSwitch } from '../../library/library-mode-switch';
import { TPipe } from '../../i18n/t.pipe';
import { CUSTOM_RULES_MODES, IDENTITY_RULES_PAGES, OTHER_RULES_ROOT, RULES_PAGES } from './rules-pages';
import { RulesMode, rulesModeLink } from './rules-mode';

// The frame around every Rules page: a switch between the modes (with Identity on), an index of the topics on the left,
// the page beside it.
@Component({
  selector: 'app-rules-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, TPipe, LibraryModeSwitch],
  template: `
    <div class="rules-layout" [class.has-mode]="hasSwitch">
      <div class="rules-side">
        @if (hasSwitch) {
          <app-library-mode-switch class="rules-mode" [modes]="rulesModes" [links]="links()" [current]="mode.modeId()" />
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
    .rules-layout { --rules-bar: var(--mat-toolbar-standard-height, 64px); --rules-top: calc(var(--rules-bar) + 8px); --rules-mode-h: 0px; display: flex; align-items: flex-start; gap: 32px; max-width: 1180px; margin: 0 auto; }
    .rules-side { position: sticky; top: var(--rules-top); flex: 0 0 320px; max-height: calc(100vh - var(--rules-top) - 8px); overflow-y: auto; }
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
  private readonly productionOnly = inject(FEATURE_FLAGS).productionContent;
  // The modes the switch lists: the Library's, and the Other Modes tab while the build offers a custom mode (they build on Identity,
  // so they need it).
  protected readonly rulesModes: readonly string[] = [
    ...this.library.modes,
    ...(this.library.modes.includes('identity') && CUSTOM_RULES_MODES.some((m) => modeOffered(m.id, this.productionOnly)) ? ['other'] : []),
  ];
  // The switch shows while there is more than one mode.
  protected readonly hasSwitch = this.rulesModes.length > 1;
  private readonly otherPages = CUSTOM_RULES_MODES.filter((m) => modeOffered(m.id, this.productionOnly)).map((m) => ({ path: `${OTHER_RULES_ROOT}/${m.slug}`, label: m.label }));
  private readonly shownPacks = libraryAddOnPackIds(this.productionOnly);
  private readonly guozhanPages = RULES_PAGES.filter((p) => p.pack === undefined || this.shownPacks.includes(p.pack));
  protected readonly pages = computed(() => (this.mode.modeId() === 'other' ? this.otherPages : this.mode.identity() ? IDENTITY_RULES_PAGES : this.guozhanPages));
  // Each mode's link opens the current page in that mode, or its Overview when it has no such page.
  protected readonly links = computed(() => Object.fromEntries(this.rulesModes.map((id) => [id, rulesModeLink(id, this.mode.page())])));

  constructor() {
    // Opening a mode's Rules page makes it the Library's remembered mode.
    effect(() => this.library.remember(this.mode.modeId() === 'guozhan' ? 'guozhan' : 'identity'));
  }
}
