import { Component, computed, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { DEFAULT_DECK_ID, FIRST_REVEAL_MIN_SEATS } from 'content';
import { DISPLAY_NAME_MAX } from 'protocol';
import type { LandlordChoice, SeatLimits } from 'protocol';
import { errorMsg } from '../auth/auth.service';
import { TMsgPipe, type Msg } from '../i18n/msg';
import { TPipe } from '../i18n/t.pipe';
import { ModePicker } from './mode-picker';
import { RoomsService } from './rooms.service';

export interface CreateRoomDialogData {
  seatLimits: SeatLimits;
  displayName: string;
}

// Your name, the seat count and the table rules for a new open room. Closes
// with the new room's id.
@Component({
  selector: 'app-create-room-dialog',
  imports: [ModePicker, MatDialogModule, MatButtonModule, MatButtonToggleModule, MatCheckboxModule, MatFormFieldModule, MatInputModule, TPipe, TMsgPipe],
  template: `
    <h2 mat-dialog-title>{{ 'rooms.create' | t }}</h2>
    <mat-dialog-content>
      <form id="create-room-form" (submit)="$event.preventDefault(); submit()">
        <mat-form-field appearance="outline" class="name-field">
          <mat-label>{{ 'auth.yourName' | t }}</mat-label>
          <input matInput class="name" autocomplete="nickname" [maxLength]="nameMax" [value]="displayName()" (input)="displayName.set($any($event.target).value)" />
        </mat-form-field>
        <app-mode-picker [offers]="offers()" [(modeId)]="modeId" [(packId)]="packId" [(addOnPackIds)]="addOnPackIds" [(landlord)]="landlord" />
        <div class="field seats-field">
          <span class="label" id="create-room-seats">{{ 'setup.seats' | t }}</span>
          <mat-button-toggle-group
            class="seats"
            aria-labelledby="create-room-seats"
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
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>{{ 'ui.cancel' | t }}</button>
      <button mat-flat-button type="submit" class="submit" form="create-room-form" [disabled]="busy() || !canSubmit()">{{ 'rooms.create' | t }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    .name-field { width: 100%; margin-top: 8px; }
    .field { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 12px; }
    .label { font: var(--mat-sys-title-small); }
    .seats-field { display: block; }
    .seats-field .label { display: block; margin-bottom: 4px; }
    .hint { margin: 0 0 12px; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .error { margin: 0 0 12px; color: var(--mat-sys-error); font: var(--mat-sys-body-medium); }
  `,
})
export class CreateRoomDialog {
  protected readonly data = inject<CreateRoomDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<CreateRoomDialog, string>>(MatDialogRef);
  private readonly rooms = inject(RoomsService);
  protected readonly nameMax = DISPLAY_NAME_MAX;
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

  readonly displayName = signal(this.data.displayName);
  readonly seatCount = signal(Math.min(Math.max(4, this.data.seatLimits.min), this.data.seatLimits.max));
  // Not a choice: the bonus applies at a big table and nowhere else.
  protected readonly firstRevealDraw = computed(() => this.guozhan() && this.seatCount() >= FIRST_REVEAL_MIN_SEATS);
  readonly error = signal<Msg | null>(null);
  readonly busy = signal(false);
  protected readonly canSubmit = computed(() => this.displayName().trim() !== '');

  constructor() {
    // Another mode may seat fewer or more: keep the seat count inside its limits.
    effect(() => {
      const { min, max } = this.limits();
      const seatCount = this.seatCount();
      const clamped = Math.min(Math.max(seatCount, min), max);
      if (clamped !== seatCount) this.seatCount.set(clamped);
    });
  }

  async submit(): Promise<void> {
    if (this.busy() || !this.canSubmit()) return;
    this.busy.set(true);
    this.error.set(null);
    const seatCount = this.seatCount();
    try {
      const id = await this.rooms.create({
        seatCount,
        // Guozhan with Kingdom Wars is what the server assumes: say nothing about the mode then.
        ...(this.guozhan() && this.packId() === DEFAULT_DECK_ID ? {} : { modeId: this.modeId(), contentPackIds: [this.packId(), ...this.addOnPackIds()] }),
        rules: {
          ...(this.firstRevealDraw() ? { firstRevealDraw: true } : {}),
          ...(this.modeId() === 'landlord' ? { landlord: this.landlord() } : {}),
        },
        displayName: this.displayName(),
      });
      this.dialogRef.close(id);
    } catch (err) {
      this.error.set(errorMsg(err));
    } finally {
      this.busy.set(false);
    }
  }
}
