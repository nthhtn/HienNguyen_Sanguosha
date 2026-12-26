import { Component, Signal, effect, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogActions, MatDialogClose, MatDialogContent, MatDialogRef, MatDialogTitle } from '@angular/material/dialog';
import { CardInstance } from 'engine';
import { cardFaceLabel, cardIdDisplayName } from '../labels';
import { I18n } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';
import { CardInfoDialog, CardInfoDialogData } from './card-info-dialog';

// Both live, so the window follows the game: the cards under the viewer's own Treasure, and its name.
export interface TreasureCardsData {
  cards: Signal<CardInstance[]>;
  treasure: Signal<string>;
}

export function openTreasureCards(dialog: MatDialog, data: TreasureCardsData): MatDialogRef<TreasureCardsDialog> {
  return dialog.open<TreasureCardsDialog, TreasureCardsData>(TreasureCardsDialog, { data, width: 'min(92vw, 420px)' });
}

// What the number on the viewer's own Treasure opens: the cards under it by name, each opening its info window. They are
// played from the hand row, not from here.
@Component({
  selector: 'app-treasure-cards-dialog',
  imports: [MatDialogTitle, MatDialogContent, MatDialogActions, MatDialogClose, MatButtonModule, TPipe],
  template: `
    <h2 mat-dialog-title>{{ 'hand.under' | t: { treasure: data.treasure(), n: data.cards().length } }}</h2>
    <mat-dialog-content>
      @for (card of data.cards(); track card.instanceId) {
        <button type="button" class="card" (click)="openCard(card)">{{ 'card.named' | t: { name: nameOf(card), face: faceOf(card) } }}</button>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-flat-button mat-dialog-close type="button" class="close">{{ 'ui.close' | t }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    .card {
      display: block; width: 100%; min-height: 44px; margin-bottom: 4px; padding: 4px 10px; text-align: left;
      border: 1px solid var(--mat-sys-outline-variant); border-radius: 8px; background: transparent; color: inherit; font-size: 14px; cursor: pointer;
    }
  `,
})
export class TreasureCardsDialog {
  protected readonly data = inject<TreasureCardsData>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18n);
  protected readonly faceOf = cardFaceLabel;

  constructor() {
    // Nothing left to list: played, or gone with the Treasure.
    const ref = inject(MatDialogRef<TreasureCardsDialog>);
    effect(() => {
      if (this.data.cards().length === 0) ref.close();
    });
  }

  protected nameOf(card: CardInstance): string {
    return cardIdDisplayName(card.definitionId, this.i18n.translator);
  }

  protected openCard(card: CardInstance): void {
    this.dialog.open<CardInfoDialog, CardInfoDialogData>(CardInfoDialog, { data: { card, name: this.nameOf(card) }, width: 'min(92vw, 480px)' });
  }
}
