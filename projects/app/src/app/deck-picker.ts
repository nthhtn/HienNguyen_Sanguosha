import { Component, input, model } from '@angular/core';
import { MatRadioModule } from '@angular/material/radio';
import { MODE_REGISTRATIONS } from 'content';
import type { ModeStyle } from 'content';
import type { MessageKey } from './i18n/messages';
import { TPipe } from './i18n/t.pipe';
import { ModeStyleBadge } from './mode-style-badge';

// The modes the host can pick, in the order shown. A new mode is one line here plus its catalog key and its
// registration in `content`. `identityOnly`: listed always, but choosable only when the host sets `includeIdentity`
// (the local Setup screen behind the development flag; online dialogs wait for Stage 4).
const OPTIONS: { id: string; label: MessageKey; style: ModeStyle; identityOnly?: true }[] = [
  { id: 'guozhan', label: 'setup.deck.kingdomWars', style: MODE_REGISTRATIONS['guozhan'].style },
  { id: 'identity', label: 'setup.deck.identity', style: MODE_REGISTRATIONS['identity'].style, identityOnly: true },
  { id: 'landlord', label: 'setup.mode.landlord', style: MODE_REGISTRATIONS['landlord'].style, identityOnly: true },
  { id: 'hulao-gate', label: 'setup.mode.hulaoGate', style: MODE_REGISTRATIONS['hulao-gate'].style, identityOnly: true },
];

let nextId = 0;

// One radio group choosing which mode a game is played in. Shared
// by every Game Setup screen; it only holds the choice, the screen decides what
// to do with it.
@Component({
  selector: 'app-deck-picker',
  imports: [MatRadioModule, ModeStyleBadge, TPipe],
  template: `
    <div class="deck">
      <span class="label" [id]="labelId">{{ 'setup.deck' | t }}</span>
      <mat-radio-group class="options" [attr.aria-labelledby]="labelId" [value]="value()" [disabled]="disabled()" (change)="value.set($event.value)">
        @for (option of options; track option.id) {
          <mat-radio-button [value]="option.id" [disabled]="!!option.identityOnly && !includeIdentity()">{{ option.label | t }} <app-mode-style-badge [modeStyle]="option.style" /></mat-radio-button>
        }
      </mat-radio-group>
    </div>
  `,
  styles: `
    .deck { margin-bottom: 12px; }
    .label { display: block; margin-bottom: 4px; font: var(--mat-sys-title-small); }
    .options { display: flex; flex-direction: column; }
  `,
})
export class DeckPicker {
  readonly value = model<string>('guozhan');
  readonly disabled = input(false);
  // Whether the Identity, Landlord and Hulao Gate radios can be chosen. Off unless the host turns it on.
  readonly includeIdentity = input(false);
  protected readonly options = OPTIONS;
  protected readonly labelId = `deck-label-${nextId++}`;
}
