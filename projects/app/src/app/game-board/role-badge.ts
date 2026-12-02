import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../i18n/i18n.service';
import { roleDisplayName } from '../labels';

// A seat's Identity role as a small chip: the role's name, with a crown for the Lord. It shows only what it is given,
// which is the role the redacted view carries (your own, the Lord's, a dead seat's); no role, nothing at all.
@Component({
  selector: 'app-role-badge',
  template: `
    @if (name(); as n) {
      <span class="role-badge" role="img" [attr.data-role]="role()" [attr.aria-label]="label()" [attr.title]="label()">
        @if (role() === 'lord') {
          <span class="lord-mark" aria-hidden="true"></span>
        }
        @if (you()) {
          <span class="role-you" aria-hidden="true">{{ yours() }}</span>
        }
        <span class="role-name" aria-hidden="true">{{ n }}</span>
      </span>
    }
  `,
  styles: `
    :host { display: inline-flex; vertical-align: middle; min-width: 0; }
    .role-badge {
      display: inline-flex; align-items: center; gap: 3px; min-width: 0; max-width: 100%; padding: 0 6px;
      border: 1px solid var(--mat-sys-outline); border-radius: 999px; box-sizing: border-box;
      background: var(--mat-sys-surface-container-high); color: var(--mat-sys-on-surface);
      font-size: 11px; font-weight: 600; line-height: 16px; white-space: nowrap;
    }
    .role-name, .role-you { overflow: hidden; text-overflow: ellipsis; }
    .role-you { font-weight: 500; }
    .role-you::after { content: ':'; }
    /* Each role differs by its name and its border, not by colour alone. */
    .role-badge[data-role='lord'] { border: 2px solid var(--mat-sys-primary); background: var(--mat-sys-primary-container); color: var(--mat-sys-on-primary-container); }
    .role-badge[data-role='loyalist'] { border-style: double; border-width: 3px; background: var(--mat-sys-secondary-container); color: var(--mat-sys-on-secondary-container); }
    .role-badge[data-role='rebel'] { border-style: dashed; background: var(--mat-sys-error-container); color: var(--mat-sys-on-error-container); }
    .role-badge[data-role='traitor'] { border-style: dotted; background: var(--mat-sys-tertiary-container); color: var(--mat-sys-on-tertiary-container); }
    .lord-mark::before { content: '\\265B'; font-size: 12px; }
  `,
})
export class RoleBadge {
  readonly role = input<string | undefined>(undefined);
  // The viewer's own role: prefixed with "Your Role" (the details window has the room).
  readonly you = input(false);

  private readonly i18n = inject(I18n);
  protected readonly name = computed(() => {
    const role = this.role();
    return role ? roleDisplayName(role, this.i18n.translator) : null;
  });
  protected readonly yours = computed(() => this.i18n.t('role.yours'));
  protected readonly label = computed(() => (this.you() ? `${this.yours()}: ${this.name()}` : this.name()));
}
