import { Component, computed, inject } from '@angular/core';
import { MatTabsModule } from '@angular/material/tabs';
import { artSetName } from 'content';
import { ArtSets } from '../art-sets.service';
import { I18n } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';
import { ArtSetGallery } from './art-set-gallery';
import { ArtSetPicker } from './art-set-picker';
import { tabQueryParam } from './tab-param';

// Every art set to look at and choose from: the picker on top (with more than one set), then one tab per set (the tab is the set's id in `?tab=`). A General's own art is
// changed from its entry in the Wiki's General pages, not here.
@Component({
  selector: 'app-wiki-art-sets',
  imports: [MatTabsModule, ArtSetGallery, ArtSetPicker, TPipe],
  template: `
    <h2>{{ 'artSetsPage.title' | t }}</h2>
    <p class="intro">{{ 'artSetsPage.intro' | t }}</p>
    @if (multiple) {
      <app-art-set-picker />
    }
    <mat-tab-group [selectedIndex]="tab.selectedIndex()" (selectedIndexChange)="tab.select($event)" mat-stretch-tabs="false" animationDuration="0ms">
      @for (t of tabs(); track t.id) {
        <mat-tab [label]="t.label">
          <ng-template matTabContent><app-art-set-gallery [set]="t.id" /></ng-template>
        </mat-tab>
      }
    </mat-tab-group>
  `,
  styles: `
    :host { display: block; max-width: 960px; margin: 0 auto; }
    .intro { color: var(--mat-sys-on-surface-variant); }
  `,
})
export class WikiArtSets {
  private readonly artSets = inject(ArtSets);
  private readonly i18n = inject(I18n);

  // The picker shows while there is more than one set to choose from.
  protected readonly multiple = this.artSets.multiple;
  protected readonly tab = tabQueryParam(this.artSets.catalog.order);
  protected readonly tabs = computed(() => {
    const locale = this.i18n.locale();
    return this.artSets.catalog.order.map((id) => {
      const entry = this.artSets.catalog.sets[id];
      return { id, label: `${artSetName(entry, locale)} (${entry.portraits.length})` };
    });
  });
}
