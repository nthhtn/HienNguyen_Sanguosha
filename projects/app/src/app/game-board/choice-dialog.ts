import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { Action, CardInstance, SeatGenerals } from 'engine';
import { CARD_BACK_ART_URL, HIDDEN_GENERAL_ART_URL } from 'content';
import { PlayingCard } from './playing-card';
import { CardArt } from './card-art';
import { SeatPortrait } from './seat-portrait';
import { DecisionCountdown } from './decision-countdown';
import { MinimizeButton } from './minimize-button';
import { ChoiceDescription } from './choice-description';
import { Force } from '../labels';
import { anchor } from '../tutorial/anchors';

export interface ChoiceDialogOption {
  id: string;
  action: Action;
  // A face-up card; or one card of a hand, face down.
  card?: CardInstance;
  faceDown?: true;
  label: string;
  // A seat's force colour.
  force?: Force;
  // A seat's Generals, shown as its portrait; null when they are not known.
  generals?: SeatGenerals | null;
  // A suit to name.
  suit?: CardInstance['suit'];
  // A General's card, shown with its art (a secret look at a hidden General).
  generalId?: string;
  // Shown but not pickable (Recover 1 HP at full HP): the engine does not offer it.
  disabled?: true;
}

export interface ChoiceDialogData {
  description: ChoiceDescription;
  options: ChoiceDialogOption[];
  // Told the picked option's action on every change, so a timeout can use it.
  pickedChanged?: (action: Action) => void;
}

// A pick: a card (Steal, Break, Harvest), a seat, a suit or one of several
// labels; then the confirm button.
// Closes only through that button, with the engine's own ChooseOptionAction.
@Component({
  selector: 'app-choice-dialog',
  // A block, so the host has a box the Tutorial's spotlight can cut a hole around (an inline host has none).
  host: { 'data-tutorial': anchor.choiceDialog(), style: 'display: block' },
  imports: [MatDialogModule, MatButtonModule, PlayingCard, CardArt, SeatPortrait, DecisionCountdown, MinimizeButton],
  template: `
    <div class="title-row">
      <h2 mat-dialog-title>{{ data.description.title }}</h2>
      <app-decision-countdown class="header-timer" />
      <app-minimize-button />
    </div>
    <mat-dialog-content>
      <p class="prompt">{{ data.description.prompt }}</p>
      <ul class="options">
        @for (option of data.options; track option.id) {
          <li>
            <button
              type="button"
              class="option"
              [disabled]="option.disabled === true"
              [class.picked]="picked() === option.id"
              [attr.aria-pressed]="picked() === option.id"
              [attr.aria-label]="option.label"
              [attr.data-option-id]="option.id"
              [attr.data-force]="option.force ?? null"
              [class.red-suit]="option.suit === 'heart' || option.suit === 'diamond'"
              (click)="pick(option)"
            >
              @if (option.card; as card) {
                <app-playing-card [card]="card" />
              } @else if (option.faceDown) {
                <img class="card-back" [src]="cardBackUrl" alt="" />
              } @else if (option.generalId === 'hidden') {
                <img class="card-back" [src]="hiddenGeneralUrl" alt="" />
              } @else if (option.generalId; as generalId) {
                <app-card-art [skin]="true" [id]="generalId" [label]="option.label" />
              }
              @if (option.generals !== undefined) {
                <app-seat-portrait [generals]="option.generals" />
              } @else if (option.force) {
                <span class="swatch" aria-hidden="true"></span>
              }
              <span class="label">{{ option.label }}</span>
            </button>
          </li>
        }
      </ul>
    </mat-dialog-content>
    <!-- At zero: the picked option, else the first. -->
    <app-decision-countdown class="timer" />
    <mat-dialog-actions align="end">
      <button mat-flat-button type="button" class="confirm" [disabled]="!picked()" (click)="confirm()">{{ data.description.confirmLabel }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    .prompt { margin: 0 0 12px; font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); }
    .options { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 12px; }
    .option {
      display: flex; flex-direction: column; align-items: center; gap: 4px; width: 100%;
      padding: 6px 4px; border: 2px solid transparent; border-radius: 10px; background: none; color: inherit; cursor: pointer;
    }
    .option:disabled { opacity: 0.45; cursor: not-allowed; }
    .option:focus-visible { outline: 3px solid var(--mat-sys-primary); outline-offset: 2px; }
    .option.picked { border-color: var(--mat-sys-primary); background: var(--mat-sys-primary-container); }
    .card-back { display: block; width: 72px; height: 100px; object-fit: cover; border-radius: 6px; }
    .label { font: var(--mat-sys-body-small); text-align: center; }
    .timer { display: block; padding: 8px 24px 16px; }
    :host-context([data-layout='compact']) .timer { display: none; }
    .option[data-force] { --force: var(--force-none); --force-text: var(--force-none-text); }
    .option[data-force='Wei'] { --force: var(--force-wei); --force-text: var(--force-wei); }
    .option[data-force='Shu'] { --force: var(--force-shu); --force-text: var(--force-shu); }
    .option[data-force='Wu'] { --force: var(--force-wu); --force-text: var(--force-wu); }
    .option[data-force='Qun'] { --force: var(--force-qun); --force-text: var(--force-qun); }
    .option[data-force='God'] { --force: var(--force-god); --force-text: var(--force-god-text); }
    .option[data-force='Ambitionist'] { --force: var(--force-ambitionist); --force-text: var(--force-ambitionist); }
    .swatch { width: 28px; height: 28px; border-radius: 50%; background: var(--force); }
    .option[data-force] .label { color: var(--force-text); font-weight: 500; }
    .red-suit .label { color: #c62828; }
    /* The phone board (spec 3h): portrait tiles are taller than 44 px; do not clip the pick highlight. */
    :host-context([data-layout='compact']) .option {
      box-sizing: border-box; min-height: unset; overflow: hidden; align-items: stretch;
    }
  `,
})
export class ChoiceDialog {
  protected readonly data = inject<ChoiceDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<ChoiceDialog, Action>>(MatDialogRef);

  protected readonly cardBackUrl = CARD_BACK_ART_URL;
  protected readonly hiddenGeneralUrl = HIDDEN_GENERAL_ART_URL;
  protected readonly picked = signal<string | null>(null);

  protected pick(option: ChoiceDialogOption): void {
    if (option.disabled) return;
    this.picked.set(option.id);
    this.data.pickedChanged?.(option.action);
  }

  protected confirm(): void {
    const option = this.data.options.find((o) => o.id === this.picked());
    if (option) this.dialogRef.close(option.action);
  }
}
