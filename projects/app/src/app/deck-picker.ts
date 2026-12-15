import { Component, input, model } from '@angular/core';
import { MatRadioModule } from '@angular/material/radio';
import { DEFAULT_DECK_ID, modeForDeck, modeStyleOf } from 'content';
import type { DeckId, ModeStyle } from 'content';
import type { MessageKey } from './i18n/messages';
import { TPipe } from './i18n/t.pipe';
import { ModeStyleBadge } from './mode-style-badge';
import { ModeStyleLegend } from './mode-style-legend';

// The decks the host can pick, in the order shown. A new deck is one line here
// plus its catalog keys (and the engine's own list of decks). `identityOnly`:
// listed always, but choosable only when the host sets `includeIdentity` (the
// local Setup screen behind the development flag; online dialogs wait for Stage 4).
const OPTIONS: { id: DeckId; label: MessageKey; style: ModeStyle; identityOnly?: true }[] = [
  { id: 'kingdomWars', label: 'setup.deck.kingdomWars', style: modeStyleOf(modeForDeck('kingdomWars').id) },
  { id: 'identity', label: 'setup.deck.identity', style: modeStyleOf(modeForDeck('identity').id), identityOnly: true },
];

let nextId = 0;

// One radio group choosing which card distribution a game is dealt from. Shared
// by every Game Setup screen; it only holds the choice, the screen decides what
// to do with it.
@Component({
  selector: 'app-deck-picker',
  imports: [MatRadioModule, ModeStyleBadge, ModeStyleLegend, TPipe],
  template: `
    <div class="deck">
      <span class="label" [id]="labelId">{{ 'setup.deck' | t }}</span>
      <mat-radio-group class="options" [attr.aria-labelledby]="labelId" [value]="value()" [disabled]="disabled()" (change)="value.set($event.value)">
        @for (option of options; track option.id) {
          <mat-radio-button [value]="option.id" [disabled]="!!option.identityOnly && !includeIdentity()">{{ option.label | t }} <app-mode-style-badge [modeStyle]="option.style" /></mat-radio-button>
        }
      </mat-radio-group>
      <app-mode-style-legend />
      <p class="hint">{{ 'setup.deck.hint' | t }}</p>
    </div>
  `,
  styles: `
    .deck { margin-bottom: 12px; }
    .label { display: block; margin-bottom: 4px; font: var(--mat-sys-title-small); }
    .options { display: flex; flex-wrap: wrap; gap: 0 16px; }
    .hint { margin: 0; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
  `,
})
export class DeckPicker {
  readonly value = model<DeckId>(DEFAULT_DECK_ID);
  readonly disabled = input(false);
  // Whether the Identity radio can be chosen. Off unless the host turns it on.
  readonly includeIdentity = input(false);
  protected readonly options = OPTIONS;
  protected readonly labelId = `deck-label-${nextId++}`;
}
