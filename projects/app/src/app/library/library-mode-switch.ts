import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { MessageKey } from '../i18n/messages';
import { TPipe } from '../i18n/t.pipe';
import { LibraryMode } from './library-mode';

// The Library's mode switch (Guozhan | Identity …): one link per mode this build offers, the current one marked. The host
// says where each mode's link goes; choosing one also remembers it. Nothing shows while the build offers one mode.
@Component({
  selector: 'app-library-mode-switch',
  imports: [RouterLink, TPipe],
  template: `
    @if (shown().length > 1) {
      <nav [attr.aria-label]="'nav.library.mode' | t">
        @for (mode of shown(); track mode) {
          <a [routerLink]="links()[mode]" [class.active]="mode === current()" [attr.aria-current]="mode === current() ? 'page' : null" (click)="library.remember(mode)">{{ label(mode) | t }}</a>
        }
      </nav>
    }
  `,
  styles: `
    nav { display: flex; gap: 4px; }
    a { padding: 6px 16px; border-radius: 16px; color: var(--mat-sys-on-surface); text-decoration: none; font: var(--mat-sys-label-large); border: 1px solid var(--mat-sys-outline-variant); }
    a.active { background: var(--mat-sys-secondary-container); color: var(--mat-sys-on-secondary-container); border-color: transparent; }
  `,
})
export class LibraryModeSwitch {
  protected readonly library = inject(LibraryMode);
  // The modes to list: the Library's by default; the Rules pages pass theirs, which add the modes the Library has no pages for.
  readonly modes = input<readonly string[]>();
  protected readonly shown = computed(() => this.modes() ?? this.library.modes);
  readonly links = input.required<Record<string, string>>();
  readonly current = input.required<string>();

  protected label(mode: string): MessageKey {
    return `roomMode.${mode}` as MessageKey;
  }
}
