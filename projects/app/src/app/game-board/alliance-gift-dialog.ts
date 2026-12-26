import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { AllianceGiftPick, CardInstance, GameState, generalInstances } from 'engine';
import { cardFaceLabel, cardIdDisplayName, generalDisplayName, seatForce, seatName } from '../labels';
import { I18n } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';
import { PlayingCard } from './playing-card';
import { SeatPortrait } from './seat-portrait';

export interface AllianceGiftDialogData {
  pick: AllianceGiftPick;
  state: GameState;
}

export interface AllianceGiftPicks {
  cardInstanceIds: string[];
  toSeatId: string;
}

// Giving cards with an alliance mark: first the cards, up to the limit, then the player who receives them, with what the
// giver draws in return. Closes with the picks, or with nothing on Cancel. Nothing is sent before Give, so no other seat
// learns that it was opened; the engine checks the picks again.
@Component({
  selector: 'app-alliance-gift-dialog',
  imports: [MatButtonModule, MatDialogModule, PlayingCard, SeatPortrait, TPipe],
  template: `
    <h2 mat-dialog-title>{{ 'label.action.giveAlliance' | t }}</h2>
    <mat-dialog-content>
      @if (step() === 'cards') {
        <p>{{ 'allianceGift.cards' | t: { n: data.pick.max } }}</p>
        <div class="cards">
          @for (card of cards; track card.instanceId) {
            <button
              type="button"
              class="gift-card"
              [class.picked]="picked().includes(card.instanceId)"
              [attr.aria-pressed]="picked().includes(card.instanceId)"
              [attr.aria-label]="labelOf(card)"
              [disabled]="!picked().includes(card.instanceId) && picked().length >= data.pick.max"
              (click)="toggle(card.instanceId)"
            >
              <app-playing-card [card]="card" />
            </button>
          }
        </div>
      } @else {
        <p>{{ 'allianceGift.player' | t }}</p>
        <div class="receivers">
          @for (receiver of receivers; track receiver.seatId) {
            <button type="button" class="receiver" [attr.data-force]="receiver.force" [class.picked]="to() === receiver.seatId" [attr.aria-pressed]="to() === receiver.seatId" (click)="to.set(receiver.seatId)">
              <app-seat-portrait [generals]="receiver.seat?.generals ?? null" [seat]="receiver.seat" size="fill" />
              <span class="receiver-text">
                <span class="receiver-name">{{ receiver.name }}</span>
                <span class="generals">{{ receiver.generals || ('targets.generalsHidden' | t) }}</span>
                <span class="draws">{{ drawsText(receiver.draws) }}</span>
              </span>
            </button>
          }
        </div>
      }
    </mat-dialog-content>
    <mat-dialog-actions>
      <span class="count" aria-live="polite">{{ 'targets.selected' | t: { n: picked().length, max: data.pick.max } }}</span>
      <button mat-button type="button" (click)="ref.close()">{{ 'ui.cancel' | t }}</button>
      @if (step() === 'cards') {
        <button mat-flat-button type="button" [disabled]="picked().length === 0" (click)="step.set('player')">{{ 'ui.next' | t }}</button>
      } @else {
        <button mat-button type="button" (click)="step.set('cards')">{{ 'ui.back' | t }}</button>
        <button mat-flat-button type="button" [disabled]="!to()" (click)="give()">{{ 'allianceGift.give' | t }}</button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    .cards { display: flex; flex-wrap: wrap; gap: 12px; }
    .gift-card { width: 88px; padding: 4px; border: 2px solid var(--mat-sys-outline-variant); border-radius: 8px; background: transparent; cursor: pointer; }
    .gift-card.picked { border-color: var(--mat-sys-primary); background: color-mix(in srgb, var(--mat-sys-primary) 18%, transparent); }
    .gift-card:disabled { opacity: 0.45; cursor: not-allowed; }
    .receivers { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 10px; }
    .receiver {
      --force: var(--force-none); --force-text: var(--force-none-text);
      display: flex; align-items: center; gap: 10px; min-width: 0; min-height: 44px; padding: 8px; text-align: left; font: inherit; color: inherit; cursor: pointer;
      background: var(--mat-sys-surface-container-low); border: 2px solid var(--mat-sys-outline-variant); border-radius: 14px;
    }
    .receiver app-seat-portrait { width: 64px; flex: none; }
    .receiver.picked { border-color: var(--force); background: color-mix(in srgb, var(--force) 12%, var(--mat-sys-surface-container-low)); }
    .receiver[data-force='Wei'] { --force: var(--force-wei); --force-text: var(--force-wei); }
    .receiver[data-force='Shu'] { --force: var(--force-shu); --force-text: var(--force-shu); }
    .receiver[data-force='Wu'] { --force: var(--force-wu); --force-text: var(--force-wu); }
    .receiver[data-force='Qun'] { --force: var(--force-qun); --force-text: var(--force-qun); }
    .receiver[data-force='Ambitionist'] { --force: var(--force-ambitionist); --force-text: var(--force-ambitionist); }
    .gift-card:focus-visible, .receiver:focus-visible { outline: 3px solid var(--mat-sys-primary); outline-offset: 2px; }
    .receiver-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .receiver-name { font: var(--mat-sys-title-small); font-weight: 700; overflow-wrap: anywhere; }
    .generals { font: var(--mat-sys-label-medium); color: var(--force-text); }
    .draws { font: var(--mat-sys-label-large); }
    mat-dialog-actions { display: flex; align-items: center; gap: 8px; }
    .count { margin-right: auto; padding-left: 8px; font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); }
  `,
})
export class AllianceGiftDialog {
  protected readonly data = inject<AllianceGiftDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<AllianceGiftDialog, AllianceGiftPicks>>(MatDialogRef);
  private readonly i18n = inject(I18n);

  protected readonly step = signal<'cards' | 'player'>('cards');
  protected readonly picked = signal<string[]>([]);
  protected readonly to = signal<string | null>(null);

  protected readonly cards: CardInstance[] = this.data.state.zones.flatMap((z) => z.cards).filter((c) => this.data.pick.cardIds.includes(c.instanceId));

  protected readonly receivers = this.data.pick.receivers.map(({ seatId, draws }) => {
    const { state } = this.data;
    const tr = this.i18n.translator;
    const seat = state.seats.find((s) => s.id === seatId) ?? null;
    // Only the Generals that are face up.
    const generals = seat?.generals ? generalInstances(seat.generals).filter((g) => g.revealed).map((g) => generalDisplayName(g.generalDefinitionId, tr)).join(' / ') : '';
    return { seatId, draws, seat, generals, name: seatName(state.players, seatId, tr), force: seatForce(seat ?? undefined) };
  });

  private readonly count = computed(() => this.picked().length);

  protected labelOf(card: CardInstance): string {
    return this.i18n.t('card.named', { name: cardIdDisplayName(card.definitionId, this.i18n.translator), face: cardFaceLabel(card) });
  }

  protected drawsText(draws: boolean): string {
    if (!draws) return this.i18n.t('allianceGift.drawsNothing');
    return this.i18n.t(this.count() === 1 ? 'allianceGift.draws.one' : 'allianceGift.draws.other', { n: this.count() });
  }

  protected toggle(id: string): void {
    this.picked.update((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }

  protected give(): void {
    const toSeatId = this.to();
    if (toSeatId) this.ref.close({ cardInstanceIds: this.picked(), toSeatId });
  }
}
