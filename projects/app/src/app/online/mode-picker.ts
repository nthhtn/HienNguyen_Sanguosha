import { Component, computed, effect, inject, input, model, output } from '@angular/core';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatRadioModule } from '@angular/material/radio';
import type { LandlordChoice, ModeOffer, SeatLimits } from 'protocol';
import { FEATURE_FLAGS } from '../feature-flags';
import { I18n } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';
import { ModeStyleBadge } from '../mode-style-badge';
import { roomModeLabel, roomPackLabel } from './room-labels';

let nextId = 0;

// The mode radios of an online room dialog, set up like the offline Setup: a mode is the only choice, and its content
// pack follows from it (its default). Add-on packs the mode accepts are checkboxes beside it. It lists only what the
// server offers (`offers`), minus the development-only entries unless the Identity flag is on. It only holds the
// choice; the dialog decides what to do with it.
@Component({
  selector: 'app-mode-picker',
  imports: [MatCheckboxModule, MatRadioModule, ModeStyleBadge, TPipe],
  template: `
    @if (modes().length > 0) {
      <div class="picker">
        <span class="label" [id]="modeLabelId">{{ 'roomMode.label' | t }}</span>
        <mat-radio-group class="modes options" [attr.aria-labelledby]="modeLabelId" [value]="modeId()" [disabled]="disabled()" (change)="choose($event.value)">
          @for (mode of modes(); track mode.id) {
            <mat-radio-button [value]="mode.id">{{ label(mode.id) }} <app-mode-style-badge [modeStyle]="mode.style" /></mat-radio-button>
          }
          @if (kept(); as kept) {
            <mat-radio-button [value]="kept" [disabled]="true">{{ label(kept) }}</mat-radio-button>
          }
        </mat-radio-group>
        @if (modeId() === 'landlord') {
          <span class="label" [id]="landlordLabelId">{{ 'setup.landlord' | t }}</span>
          <mat-radio-group class="landlord-choice options" [attr.aria-labelledby]="landlordLabelId" [value]="landlord()" [disabled]="disabled()" (change)="chooseLandlord($event.value)">
            <mat-radio-button value="host">{{ (soloHost() ? 'setup.landlord.you' : 'setup.landlord.host') | t }}</mat-radio-button>
            <mat-radio-button value="random">{{ 'setup.landlord.random' | t }}</mat-radio-button>
          </mat-radio-group>
        }
        @if (addOns().length > 0) {
          <span class="label" [id]="expansionLabelId">{{ 'setup.expansion' | t }}</span>
          <div class="boxes" role="group" [attr.aria-labelledby]="expansionLabelId">
            @for (pack of addOns(); track pack.id) {
              <mat-checkbox class="add-on" [checked]="addOnPackIds().includes(pack.id)" [disabled]="disabled()" (change)="toggleAddOn(pack.id, $event.checked)">{{ packLabel(pack.id) }}</mat-checkbox>
            }
          </div>
        }
      </div>
    }
  `,
  styles: `
    .picker { margin-bottom: 12px; }
    .label { display: block; margin-bottom: 4px; font: var(--mat-sys-title-small); }
    .options { display: flex; flex-direction: column; margin-bottom: 8px; }
    .boxes { display: flex; flex-wrap: wrap; gap: 0 16px; }
  `,
})
export class ModePicker {
  readonly offers = input.required<ModeOffer[]>();
  readonly disabled = input(false);
  // A lobby shows the room's own mode even when the server no longer offers it: as a radio that cannot be chosen, with
  // no fallback to another mode. A dialog leaves it off, so a stale choice falls back to an offered one.
  readonly keepCurrent = input(false);
  readonly modeId = model<string>('guozhan');
  readonly packId = model<string>('kingdomWars');
  // What the person picked, as one change: only a click fires it, never the fallback below. A parent that
  // saves each pick (the lobby) listens here instead of to the two models, so a new mode and its pack arrive together.
  readonly picked = output<{ modeId: string; packId: string; landlord?: LandlordChoice }>();
  // Who is the Landlord, when the mode is Landlord: the room's host or a random seat. A choice of the person, like the mode.
  readonly landlord = model<LandlordChoice>('host');
  // The person's own change of that choice. It leaves the mode and packs alone, so a parent keeps the add-ons already ticked.
  readonly landlordPicked = output<LandlordChoice>();
  // The solo dialog calls the host "You", since the one human is the host.
  readonly soloHost = input(false);
  // The add-on packs ticked (a room's `contentPackIds` after its base pack), and the person's own tick or untick of one.
  readonly addOnPackIds = model<string[]>([]);
  readonly addOnsPicked = output<string[]>();

  private readonly identity = inject(FEATURE_FLAGS).identity;
  private readonly i18n = inject(I18n);
  protected readonly modeLabelId = `mode-label-${nextId++}`;
  protected readonly landlordLabelId = `landlord-label-${nextId++}`;
  protected readonly expansionLabelId = `expansion-label-${nextId++}`;

  // The modes shown: what the server offers, development-only ones only with the flag.
  protected readonly modes = computed(() => this.offers().filter((offer) => this.identity || !offer.developmentOnly));

  // The add-on packs the chosen mode offers, development-only ones only with the Identity flag.
  protected readonly addOns = computed(() => this.allowedPacks(this.modes().find((offer) => offer.id === this.modeId())).filter((pack) => pack.addOn));

  // The room's mode when it is kept although not offered (see keepCurrent).
  protected readonly kept = computed(() => (this.keepCurrent() && this.modes().length > 0 && !this.modes().some((offer) => offer.id === this.modeId()) ? this.modeId() : null));

  constructor() {
    // A choice the server no longer offers (or the flag no longer allows) falls back to the first allowed mode.
    effect(() => {
      const modes = this.modes();
      if (modes.length === 0 || this.keepCurrent()) return;
      const mode = modes.find((offer) => offer.id === this.modeId());
      if (!mode) {
        this.modeId.set(modes[0].id);
        this.packId.set(modes[0].defaultPackId);
      } else if (!this.allowedPacks(mode).some((pack) => pack.id === this.packId())) {
        this.packId.set(mode.defaultPackId);
      }
    });
    // A tick the mode no longer offers (another mode, or the server stopped offering the add-on) is dropped.
    effect(() => {
      if (this.modes().length === 0 || this.keepCurrent()) return;
      const offered = new Set(this.addOns().map((pack) => pack.id));
      const kept = this.addOnPackIds().filter((id) => offered.has(id));
      if (kept.length !== this.addOnPackIds().length) this.addOnPackIds.set(kept);
    });
  }

  // The seat limits of an offered mode, for the dialogs; null when the server does not offer it.
  seatLimitsOf(modeId: string): SeatLimits | null {
    return this.offers().find((offer) => offer.id === modeId)?.seatLimits ?? null;
  }

  protected label(modeId: string): string {
    return roomModeLabel(modeId, this.i18n.translator);
  }

  protected choose(modeId: string): void {
    const mode = this.modes().find((offer) => offer.id === modeId);
    if (!mode) return;
    this.modeId.set(mode.id);
    this.packId.set(mode.defaultPackId);
    this.addOnPackIds.set([]);
    this.landlord.set('host');
    this.picked.emit({ modeId: mode.id, packId: mode.defaultPackId, ...(mode.id === 'landlord' ? { landlord: 'host' as const } : {}) });
  }

  protected chooseLandlord(choice: LandlordChoice): void {
    this.landlord.set(choice);
    this.landlordPicked.emit(choice);
  }

  protected packLabel(packId: string): string {
    return roomPackLabel(packId, this.i18n.translator);
  }

  protected toggleAddOn(packId: string, on: boolean): void {
    const next = on ? [...this.addOnPackIds().filter((id) => id !== packId), packId] : this.addOnPackIds().filter((id) => id !== packId);
    this.addOnPackIds.set(next);
    this.addOnsPicked.emit(next);
  }

  private allowedPacks(mode: ModeOffer | undefined): ModeOffer['packs'] {
    return (mode?.packs ?? []).filter((pack) => this.identity || !pack.developmentOnly);
  }
}
