import { Component, computed, effect, inject, input, model, output } from '@angular/core';
import { MatRadioModule } from '@angular/material/radio';
import type { ModeOffer, SeatLimits } from 'protocol';
import { FEATURE_FLAGS } from '../feature-flags';
import { I18n } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';
import { roomModeLabel, roomPackLabel } from './room-labels';

let nextId = 0;

// The mode radios of an online room dialog, and under them the content packs the chosen mode accepts. It lists only
// what the server offers (`offers`), minus the development-only entries unless the Identity flag is on. It only holds
// the choice; the dialog decides what to do with it.
@Component({
  selector: 'app-mode-picker',
  imports: [MatRadioModule, TPipe],
  template: `
    @if (modes().length > 0) {
      <div class="picker">
        <span class="label" [id]="modeLabelId">{{ 'roomMode.label' | t }}</span>
        <mat-radio-group class="modes options" [attr.aria-labelledby]="modeLabelId" [value]="modeId()" [disabled]="disabled()" (change)="choose($event.value)">
          @for (mode of modes(); track mode.id) {
            <mat-radio-button [value]="mode.id">{{ label(mode.id) }}</mat-radio-button>
          }
        </mat-radio-group>
        @if (packs().length > 1) {
          <span class="label" [id]="packLabelId">{{ 'roomPack.label' | t }}</span>
          <mat-radio-group class="packs options" [attr.aria-labelledby]="packLabelId" [value]="packId()" [disabled]="disabled()" (change)="choosePack($event.value)">
            @for (pack of packs(); track pack.id) {
              <mat-radio-button [value]="pack.id">{{ packLabel(pack.id) }}</mat-radio-button>
            }
          </mat-radio-group>
        }
      </div>
    }
  `,
  styles: `
    .picker { margin-bottom: 12px; }
    .label { display: block; margin-bottom: 4px; font: var(--mat-sys-title-small); }
    .options { display: flex; flex-wrap: wrap; gap: 0 16px; margin-bottom: 8px; }
  `,
})
export class ModePicker {
  readonly offers = input.required<ModeOffer[]>();
  readonly disabled = input(false);
  readonly modeId = model<string>('guozhan');
  readonly packId = model<string>('kingdomWars');
  // What the person picked, as one change: only a click fires it, never the fallback below. A parent that
  // saves each pick (the lobby) listens here instead of to the two models, so a new mode and its pack arrive together.
  readonly picked = output<{ modeId: string; packId: string }>();

  private readonly identity = inject(FEATURE_FLAGS).identity;
  private readonly i18n = inject(I18n);
  protected readonly modeLabelId = `mode-label-${nextId}`;
  protected readonly packLabelId = `pack-label-${nextId++}`;

  // The modes shown: what the server offers, development-only ones only with the flag.
  protected readonly modes = computed(() => this.offers().filter((offer) => this.identity || !offer.developmentOnly));
  // The packs of the chosen mode that the flag allows.
  protected readonly packs = computed(() => this.allowedPacks(this.modes().find((offer) => offer.id === this.modeId())));

  constructor() {
    // A choice the server no longer offers (or the flag no longer allows) falls back to the first allowed mode.
    effect(() => {
      const modes = this.modes();
      if (modes.length === 0) return;
      const mode = modes.find((offer) => offer.id === this.modeId());
      if (!mode) {
        this.modeId.set(modes[0].id);
        this.packId.set(modes[0].defaultPackId);
      } else if (!this.allowedPacks(mode).some((pack) => pack.id === this.packId())) {
        this.packId.set(mode.defaultPackId);
      }
    });
  }

  // The seat limits of an offered mode, for the dialogs; null when the server does not offer it.
  seatLimitsOf(modeId: string): SeatLimits | null {
    return this.offers().find((offer) => offer.id === modeId)?.seatLimits ?? null;
  }

  protected label(modeId: string): string {
    return roomModeLabel(modeId, this.i18n.translator);
  }

  protected packLabel(packId: string): string {
    return roomPackLabel(packId, this.i18n.translator);
  }

  protected choose(modeId: string): void {
    const mode = this.modes().find((offer) => offer.id === modeId);
    if (!mode) return;
    this.modeId.set(mode.id);
    this.packId.set(mode.defaultPackId);
    this.picked.emit({ modeId: mode.id, packId: mode.defaultPackId });
  }

  protected choosePack(packId: string): void {
    this.packId.set(packId);
    this.picked.emit({ modeId: this.modeId(), packId });
  }

  private allowedPacks(mode: ModeOffer | undefined): ModeOffer['packs'] {
    return (mode?.packs ?? []).filter((pack) => this.identity || !pack.developmentOnly);
  }
}
