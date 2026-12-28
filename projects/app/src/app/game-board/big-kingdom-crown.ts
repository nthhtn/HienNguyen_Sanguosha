import { Component, computed, inject } from '@angular/core';
import { I18n } from '../i18n/i18n.service';

// The gold crown that marks a player of a big Kingdom, on both seat tiles and the rules page: The one place its shape and
// its accessible name are. A dark outline keeps it legible on a light panel and on a Kingdom's colour. The user of it
// may size it (width and height).
@Component({
  selector: 'app-big-kingdom-crown',
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M3 17 L2 6 L7.5 10.5 L12 3.5 L16.5 10.5 L22 6 L21 17 Z M3 19 H21 V21.5 H3 Z" />
    </svg>
  `,
  host: { class: 'big-kingdom', role: 'img', '[attr.aria-label]': 'label()', '[attr.title]': 'label()' },
  styles: `
    :host { display: inline-block; width: 18px; height: 18px; vertical-align: middle; }
    svg { display: block; width: 100%; height: 100%; fill: #f2c230; stroke: #5c4300; stroke-width: 1.5px; stroke-linejoin: round; }
  `,
})
export class BigKingdomCrown {
  private readonly i18n = inject(I18n);
  protected readonly label = computed(() => this.i18n.t('seat.bigKingdom'));
}
