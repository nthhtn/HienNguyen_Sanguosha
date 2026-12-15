import { Component } from '@angular/core';
import { TPipe } from './i18n/t.pipe';
import { ModeStyleBadge } from './mode-style-badge';

// Under a list of game modes: what each badge means. Both are always shown, even when only one style has a mode yet.
@Component({
  selector: 'app-mode-style-legend',
  imports: [ModeStyleBadge, TPipe],
  template: `
    <div class="legend">
      <span class="entry"><app-mode-style-badge modeStyle="single" /> {{ 'modeStyle.legend.single' | t }}</span>
      <span class="entry"><app-mode-style-badge modeStyle="dual" /> {{ 'modeStyle.legend.dual' | t }}</span>
    </div>
  `,
  styles: `
    .legend { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0 0 8px; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .entry { display: inline-flex; align-items: center; gap: 6px; }
  `,
})
export class ModeStyleLegend {}
