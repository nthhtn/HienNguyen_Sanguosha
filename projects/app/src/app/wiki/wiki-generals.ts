import { Component, inject } from '@angular/core';
import { I18n } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';
import { MatTabsModule } from '@angular/material/tabs';
import { libraryAddOnPackIds, wikiGeneralTabs, wikiGenerals } from 'content';
import { FEATURE_FLAGS } from '../feature-flags';
import { WikiGeneralEntry } from './wiki-general-entry';
import { tabQueryParam } from './tab-param';
import { wikiTabLabel } from './wiki-labels';

@Component({
  selector: 'app-wiki-generals',
  imports: [MatTabsModule, WikiGeneralEntry, TPipe],
  template: `
    <h2>{{ 'wiki.page.generals' | t }}</h2>
    <p class="deck-line">{{ 'lobby.deckSummary' | t: { deck: 'setup.deck.identity' | t } }}</p>
    <p class="summary">{{ 'wiki.generals.summary' | t: { count: generals.length, withSkills } }}</p>
    <mat-tab-group
      [selectedIndex]="tab.selectedIndex()"
      (selectedIndexChange)="tab.select($event)"
      mat-stretch-tabs="false"
      animationDuration="0ms"
    >
      @for (t of tabs; track t.key) {
        <mat-tab [label]="tabLabel(t) + ' (' + t.entries.length + ')'">
          <ng-template matTabContent>
            @for (general of t.entries; track general.id) {
              <app-wiki-general-entry [general]="general" />
            } @empty {
              <p class="empty">{{ 'wiki.empty' | t }}</p>
            }
          </ng-template>
        </mat-tab>
      }
    </mat-tab-group>
  `,
  styles: `
    :host { display: block; max-width: 960px; margin: 0 auto; }
    .summary, .empty, .deck-line { color: var(--mat-sys-on-surface-variant); }
  `,
})
export class WikiGenerals {
  private readonly i18n = inject(I18n);
  // Add-on Generals show in development builds and, once their pack is production, in production builds.
  private readonly addOns = libraryAddOnPackIds(inject(FEATURE_FLAGS).productionContent);
  protected readonly generals = wikiGenerals(this.addOns);
  protected readonly withSkills = this.generals.filter((g) => g.skillsInGame).length;
  protected readonly tabs = wikiGeneralTabs(this.addOns);
  protected readonly tab = tabQueryParam(this.tabs.map((t) => t.key));

  protected tabLabel(t: { key: string; label: string }): string {
    return wikiTabLabel(t, this.i18n.translator);
  }
}
