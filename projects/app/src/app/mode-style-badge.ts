import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { ModeStyle } from 'content';
import type { MessageKey } from './i18n/messages';
import { TPipe } from './i18n/t.pipe';

// The icon and words of each style. The words and the icon carry the meaning; the color only helps.
const STYLES: Record<ModeStyle, { icon: string; label: MessageKey }> = {
  single: { icon: 'person', label: 'modeStyle.single' },
  dual: { icon: 'group', label: 'modeStyle.dual' },
};

// A small badge naming whether a game mode is Single General or Dual General. Shared by every mode list.
@Component({
  selector: 'app-mode-style-badge',
  imports: [MatIconModule, TPipe],
  template: `<span class="badge" [attr.data-style]="modeStyle()"><mat-icon aria-hidden="true">{{ icon() }}</mat-icon>{{ label() | t }}</span>`,
  styles: `
    :host { display: inline-block; }
    .badge { display: inline-flex; align-items: center; gap: 2px; padding: 0 8px 0 4px; border: 1px solid var(--badge); border-radius: 999px; color: var(--badge); font: var(--mat-sys-label-small); line-height: 20px; white-space: nowrap; }
    .badge mat-icon { width: 16px; height: 16px; font-size: 16px; }
    .badge[data-style='single'] { --badge: var(--style-single); }
    .badge[data-style='dual'] { --badge: var(--style-dual); }
  `,
})
export class ModeStyleBadge {
  // Not named `style`: that is a native attribute of every element.
  readonly modeStyle = input.required<ModeStyle>();
  protected readonly icon = computed(() => STYLES[this.modeStyle()].icon);
  protected readonly label = computed(() => STYLES[this.modeStyle()].label);
}
