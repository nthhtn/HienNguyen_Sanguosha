import { Component, computed, inject } from '@angular/core';
import { I18n } from '../i18n/i18n.service';

// The two-sided bracket that marks a besieged player on both seat tiles, built like the big Kingdom crown. The user of it
// may size it (width and height).
@Component({
  selector: 'app-siege-mark',
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M9 4 H4 V20 H9 M15 4 H20 V20 H15" />
    </svg>
  `,
  host: { class: 'siege-mark', role: 'img', '[attr.aria-label]': 'label()', '[attr.title]': 'label()' },
  styles: `
    :host { display: inline-block; width: 18px; height: 18px; vertical-align: middle; border-radius: 4px; background: #fbf7ec; }
    svg { display: block; width: 100%; height: 100%; fill: none; stroke: #b23a2e; stroke-width: 3.5px; stroke-linejoin: round; }
  `,
})
export class SiegeMark {
  private readonly i18n = inject(I18n);
  protected readonly label = computed(() => this.i18n.t('seat.besieged'));
}
