import { Component, input } from '@angular/core';
import type { SkillState } from 'content';
import type { MessageKey } from './i18n/messages';
import { TPipe } from './i18n/t.pipe';

const STATE_KEYS: Record<SkillState, MessageKey> = {
  strengthened: 'skill.state.strengthened',
  used: 'skill.state.used',
  lost: 'skill.state.lost',
};

// The tags for what the game has done to a skill of a seat: strengthened, used or lost, as content says.
@Component({
  selector: 'app-skill-states',
  imports: [TPipe],
  template: `@for (state of states(); track state) {<span class="state" [attr.data-state]="state">{{ keys[state] | t }}</span>}`,
  styles: `
    :host { display: contents; }
    .state { display: inline-block; margin: 0 4px 0 6px; padding: 0 8px; border-radius: 8px; border: 1px solid var(--mat-sys-outline); font: var(--mat-sys-label-small); vertical-align: 1px; white-space: nowrap; }
    .state[data-state='strengthened'] { border-color: #7a1f16; background: #7a1f16; color: #ffe9b0; }
    /* The phone board: no text under 12 px. */
    :host-context([data-layout='compact']) .state { font-size: 12px; }
  `,
})
export class SkillStates {
  readonly states = input<readonly SkillState[]>([]);
  protected readonly keys = STATE_KEYS;
}
