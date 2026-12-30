import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../i18n/i18n.service';

// The pennant that marks a Kingdom Wars Lord on both seat tiles: a flag, unlike the big Kingdom's crown and the role badge of
// Identity's Lord. With its word beside it, or alone (`compact`) with the word as its accessible name.
@Component({
  selector: 'app-lord-badge',
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path class="pole" d="M4 2 V22" />
      <path class="flag" d="M5.5 3 H22 L17.5 8.5 L22 14 H5.5 Z" />
    </svg>
    @if (!compact()) {
      <span class="word" aria-hidden="true">{{ label() }}</span>
    }
  `,
  host: { class: 'kingdom-lord', role: 'img', '[class.compact]': 'compact()', '[attr.aria-label]': 'label()', '[attr.title]': 'label()' },
  styles: `
    :host {
      display: inline-flex; align-items: center; gap: 3px; box-sizing: border-box; padding: 0 6px 0 4px; vertical-align: middle;
      border-radius: 4px; background: #7a1f16; color: #ffe9b0; font-size: 12px; font-weight: 700; line-height: 18px; white-space: nowrap;
    }
    :host(.compact) { width: 16px; height: 16px; padding: 1px; justify-content: center; }
    svg { flex: none; width: 13px; height: 13px; }
    .pole { fill: none; stroke: #ffe9b0; stroke-width: 2.5px; stroke-linecap: round; }
    .flag { fill: #f2c230; }
  `,
})
export class LordBadge {
  readonly compact = input(false);
  private readonly i18n = inject(I18n);
  protected readonly label = computed(() => this.i18n.t('seat.lord'));
}
