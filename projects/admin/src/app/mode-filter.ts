import { Component, model } from '@angular/core';
import type { ProfileMode } from 'protocol';
import type { MessageKey } from './i18n/messages';
import { TPipe } from './i18n/t.pipe';

const MODES: readonly { id: ProfileMode; label: MessageKey }[] = [
  { id: 'all', label: 'admin.detail.mode.all' },
  { id: 'solo', label: 'admin.detail.mode.solo' },
  { id: 'online', label: 'admin.detail.mode.online' },
];

// The All Games, Solo and Online filter, as a two-way `mode`.
@Component({
  selector: 'adm-mode-filter',
  imports: [TPipe],
  styleUrl: './mode-filter.css',
  template: `
    <div class="modes" role="group" [attr.aria-label]="'admin.detail.modes' | t">
      @for (item of modes; track item.id) {
        <button type="button" [class.active]="mode() === item.id" [attr.aria-pressed]="mode() === item.id" (click)="mode.set(item.id)">{{ item.label | t }}</button>
      }
    </div>
  `,
})
export class ModeFilter {
  protected readonly modes = MODES;
  readonly mode = model<ProfileMode>('all');
}
