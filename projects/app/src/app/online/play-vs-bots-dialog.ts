import { Component, computed, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { DEFAULT_DECK_ID, FIRST_REVEAL_MIN_SEATS } from 'content';
import type { LandlordChoice, SeatLimits } from 'protocol';
import { ApiError, errorMsg } from '../auth/auth.service';
import { TMsgPipe, type Msg } from '../i18n/msg';
import { TPipe } from '../i18n/t.pipe';
import { ModePicker } from './mode-picker';
import { RoomsService } from './rooms.service';

export interface PlayVsBotsDialogData {
  seatLimits: SeatLimits;
  // Your running game against bots, if there is one.
  existingRoomId: string | null;
}

// The seat count and table rules for a game against bots, played on the
// server. With one already running, it offers that game first. Closes with
// the room to open.
@Component({
  selector: 'app-play-vs-bots-dialog',
  imports: [ModePicker, MatDialogModule, MatButtonModule, MatButtonToggleModule, MatCheckboxModule, TPipe, TMsgPipe],
  template: `
    <h2 mat-dialog-title>{{ 'setup.mode.bots' | t }}</h2>
    <mat-dialog-content>
      @if (offerResume()) {
        <p class="in-progress">{{ 'rooms.inProgress' | t }}</p>
      } @else {
        <form id="play-vs-bots-form" (submit)="$event.preventDefault(); submit()">
          <app-mode-picker [offers]="offers()" [(modeId)]="modeId" [(packId)]="packId" [(addOnPackIds)]="addOnPackIds" [(landlord)]="landlord" [soloHost]="true" />
          <div class="field seats-field">
            <span class="label" id="play-vs-bots-seats">{{ 'setup.seats' | t }}</span>
            <mat-button-toggle-group
              class="seats"
              aria-labelledby="play-vs-bots-seats"
              [hideSingleSelectionIndicator]="true"
              [value]="seatCount()"
              (change)="seatCount.set($event.value)"
            >
              @for (n of seatOptions(); track n) {
                <mat-button-toggle [value]="n">{{ n }}</mat-button-toggle>
              }
            </mat-button-toggle-group>
          </div>
          @if (guozhan()) {
            <mat-checkbox class="first-reveal" [checked]="firstRevealDraw()" [disabled]="true">{{ 'setup.firstReveal' | t }}</mat-checkbox>
          }
          @if (error()) {
            <p class="error" role="alert">{{ error() | tm }}</p>
          }
        </form>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>{{ 'ui.cancel' | t }}</button>
      @if (offerResume()) {
        <button mat-stroked-button type="button" class="abandon" (click)="startingNew.set(true)">{{ 'rooms.abandon' | t }}</button>
        <button mat-flat-button type="button" class="resume" (click)="resume()">{{ 'rooms.resume' | t }}</button>
      } @else {
        <button mat-flat-button type="submit" class="submit" form="play-vs-bots-form" [disabled]="busy()">{{ 'setup.start' | t }}</button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    .field { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 12px; }
    .label { font: var(--mat-sys-title-small); }
    .seats-field { display: block; }
    .seats-field .label { display: block; margin-bottom: 4px; }
    .hint { margin: 0 0 12px; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .error { margin: 0 0 12px; color: var(--mat-sys-error); font: var(--mat-sys-body-medium); }
  `,
})
export class PlayVsBotsDialog {
  protected readonly data = inject<PlayVsBotsDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<PlayVsBotsDialog, string>>(MatDialogRef);
  private readonly rooms = inject(RoomsService);
  protected readonly offers = this.rooms.modes;
  readonly modeId = signal<string>('guozhan');
  readonly packId = signal<string>(DEFAULT_DECK_ID);
  // The add-on packs ticked beside the base pack.
  readonly addOnPackIds = signal<string[]>([]);
  // Who is the Landlord (Landlord mode only).
  readonly landlord = signal<LandlordChoice>('host');
  // The Guozhan-only rows (Generals dealt, First Reveal Bonus) show for Guozhan alone.
  protected readonly guozhan = computed(() => this.modeId() === 'guozhan');
  // The server's limits for the chosen mode; the dialog's data until a list says otherwise.
  protected readonly limits = computed(() => this.offers().find((offer) => offer.id === this.modeId())?.seatLimits ?? this.data.seatLimits);
  protected readonly seatOptions = computed(() => Array.from({ length: this.limits().max - this.limits().min + 1 }, (_, i) => this.limits().min + i));

  readonly seatCount = signal(Math.min(Math.max(4, this.data.seatLimits.min), this.data.seatLimits.max));
  // Not a choice: the bonus applies at a big table and nowhere else.
  protected readonly firstRevealDraw = computed(() => this.guozhan() && this.seatCount() >= FIRST_REVEAL_MIN_SEATS);
  readonly startingNew = signal(false);
  readonly error = signal<Msg | null>(null);
  readonly busy = signal(false);
  // Your running game against bots: from the data, or found after Start Game
  // learns of one the room list didn't show yet.
  readonly existingRoomId = signal(this.data.existingRoomId);
  protected readonly offerResume = () => this.existingRoomId() !== null && !this.startingNew();

  constructor() {
    // Another mode may seat fewer or more: keep the seat count inside its limits.
    effect(() => {
      const { min, max } = this.limits();
      const seatCount = this.seatCount();
      const clamped = Math.min(Math.max(seatCount, min), max);
      if (clamped !== seatCount) this.seatCount.set(clamped);
    });
  }

  resume(): void {
    const id = this.existingRoomId();
    if (id) this.dialogRef.close(id);
  }

  async submit(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    const seatCount = this.seatCount();
    try {
      const id = await this.rooms.createSolo({
        seatCount,
        // Guozhan with Kingdom Wars is what the server assumes: say nothing about the mode then.
        ...(this.guozhan() && this.packId() === DEFAULT_DECK_ID ? {} : { modeId: this.modeId(), contentPackIds: [this.packId(), ...this.addOnPackIds()] }),
        rules: {
          ...(this.firstRevealDraw() ? { firstRevealDraw: true } : {}),
          ...(this.modeId() === 'landlord' ? { landlord: this.landlord() } : {}),
        },
        ...(this.existingRoomId() ? { replace: true } : {}),
      });
      this.dialogRef.close(id);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'solo_exists' && (await this.findRunning())) return;
      this.error.set(errorMsg(err));
    } finally {
      this.busy.set(false);
    }
  }

  // Offers your running game against bots, if the room list now shows one.
  private async findRunning(): Promise<boolean> {
    await this.rooms.refresh();
    const running = this.rooms.list()?.rooms.find((room) => room.visibility === 'solo' && room.youAreMember && room.status === 'playing');
    if (!running) return false;
    this.existingRoomId.set(running.id);
    this.startingNew.set(false);
    return true;
  }
}
