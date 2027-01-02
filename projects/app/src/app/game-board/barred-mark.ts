import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../i18n/i18n.service';
import type { MessageKey } from '../i18n/messages';

// What a barred colour means, in words.
export const barredText = (colour: 'red' | 'black'): MessageKey => (colour === 'red' ? 'seat.barred.red' : 'seat.barred.black');

// A crossed-out card of a colour, in the place of a seat tile's hand icon: that player cannot use or play hand cards of the
// colour this turn. The suit tells the colour too, and the label says it in words. The user of it sizes it.
@Component({
  selector: 'app-barred-mark',
  template: `{{ colour() === 'red' ? '♥' : '♠' }}`,
  host: { class: 'barred-mark', role: 'img', '[class.red]': "colour() === 'red'", '[attr.aria-label]': 'label()', '[attr.title]': 'label()' },
  styles: `
    :host {
      --ink: #1d1b16; position: relative; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; flex: none;
      width: 18px; height: 18px; border: 2px solid var(--ink); border-radius: 4px; background: #fbf7ec; color: var(--ink); font-size: 12px; line-height: 1;
    }
    :host(.red) { --ink: #b23a2e; }
    :host::after { content: ''; position: absolute; left: -2px; right: -2px; top: calc(50% - 1px); height: 2px; background: var(--ink); transform: rotate(-45deg); }
  `,
})
export class BarredMark {
  private readonly i18n = inject(I18n);
  readonly colour = input.required<'red' | 'black'>();
  protected readonly label = computed(() => this.i18n.t(barredText(this.colour())));
}
