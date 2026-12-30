import { Component, computed, inject } from '@angular/core';
import { I18n } from '../i18n/i18n.service';

// The two-sided bracket that marks a besieged player on both seat tiles, built like the big Kingdom crown. The user of it
// may size it: the two sides stand at its left and right edges.
@Component({
  selector: 'app-siege-mark',
  template: `<span></span><span></span>`,
  host: { class: 'siege-mark', role: 'img', '[attr.aria-label]': 'label()', '[attr.title]': 'label()' },
  styles: `
    :host { display: inline-flex; justify-content: space-between; box-sizing: border-box; width: 18px; height: 18px; vertical-align: middle; border-radius: 4px; background: #fbf7ec; padding: 1px; }
    span { box-sizing: border-box; width: 4px; border: 2px solid #b23a2e; }
    span:first-child { border-right: none; }
    span:last-child { border-left: none; }
  `,
})
export class SiegeMark {
  private readonly i18n = inject(I18n);
  protected readonly label = computed(() => this.i18n.t('seat.besieged'));
}
