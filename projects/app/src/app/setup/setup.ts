import { Layout } from '../layout.service';
import { SmallScreenNotice } from '../small-screen-notice';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { DEFAULT_DECK_ID, FIRST_REVEAL_MIN_SEATS, generalsPerSeat, identityMode, MODE_REGISTRATIONS, modeForDeck, PACKS } from 'content';
import type { DeckId } from 'content';
import { DeckPicker } from '../deck-picker';
import { FEATURE_FLAGS } from '../feature-flags';
import { GameService } from '../game.service';
import { I18n } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';
import { roomPackLabel } from '../online/room-labels';

@Component({
  selector: 'app-setup',
  imports: [MatButtonModule, MatCheckboxModule, MatButtonToggleModule, MatCardModule, MatFormFieldModule, MatIconModule, MatInputModule, DeckPicker, SmallScreenNotice, TPipe],
  template: `
    <div class="home">
      <mat-card class="hero" appearance="raised">
        <div class="kingdoms" aria-hidden="true">
          <span class="wei"></span><span class="shu"></span><span class="wu"></span><span class="qun"></span>
        </div>
        <mat-card-header>
          <mat-card-title>{{ 'app.title' | t }}</mat-card-title>
          <mat-card-subtitle>{{ 'setup.subtitle.bots' | t }}</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <ul class="how">
            <li><mat-icon>groups</mat-icon>{{ (identity() ? 'setup.how.identity.groups' : 'setup.how.groups') | t }}</li>
            <li><mat-icon>smart_toy</mat-icon>{{ 'setup.how.bots' | t }}</li>
            <li><mat-icon>emoji_events</mat-icon>{{ (identity() ? 'setup.how.identity.win' : 'setup.how.win') | t }}</li>
          </ul>

          <p class="mode-hint">
            {{ 'setup.hint.bots' | t }}
          </p>
          <div class="field">
            <span class="label" id="seat-label">{{ 'setup.seats' | t }}</span>
            <mat-button-toggle-group
              class="seats"
              aria-labelledby="seat-label"
              [hideSingleSelectionIndicator]="true"
              [value]="seatCount()"
              (change)="seatCount.set($event.value)"
            >
              @for (n of seatOptions(); track n) {
                <mat-button-toggle [value]="n">{{ n }}</mat-button-toggle>
              }
            </mat-button-toggle-group>
          </div>

          <app-deck-picker [(value)]="deck" [includeIdentity]="flags.identity" />
          @if (addOnChoices().length > 0) {
            <div class="expansion">
              <span class="label" id="expansion-label">{{ 'setup.expansion' | t }}</span>
              <div class="boxes" role="group" aria-labelledby="expansion-label">
                @for (pack of addOnChoices(); track pack.id) {
                  <mat-checkbox class="add-on" [checked]="addOnPackIds().includes(pack.id)" (change)="toggleAddOn(pack.id, $event.checked)">{{ packLabel(pack.id) }}</mat-checkbox>
                }
              </div>
            </div>
          }
          @if (!identity()) {
            <p class="generals-dealt">{{ 'setup.generalsDealt.hint' | t: { n: generalsDealt() } }}</p>

            <div class="field">
              <mat-checkbox class="first-reveal" [checked]="firstRevealDraw()" [disabled]="true">{{ 'setup.firstReveal' | t }}</mat-checkbox>
            </div>
            <p class="rule-hint">{{ 'setup.firstReveal.hint' | t }}</p>
          }

          <div class="names">
            <mat-form-field appearance="outline" class="name-field">
              <mat-label>{{ 'setup.name.you' | t }}</mat-label>
              <input
                matInput
                class="name"
                maxlength="24"
                [placeholder]="'label.seat' | t: { n: 0 }"
                [value]="name()"
                (input)="name.set($any($event.target).value)"
              />
            </mat-form-field>
          </div>

        </mat-card-content>
        <mat-card-actions align="end">
          <app-small-screen-notice />
          <button mat-flat-button type="button" class="start" [disabled]="!layout.canPlay()" (click)="startGame()">
            <mat-icon>play_arrow</mat-icon> {{ 'setup.start' | t }}
          </button>
        </mat-card-actions>
      </mat-card>
    </div>
  `,
  styles: `
    .home {
      /* Full-bleed: cancel the app shell's content padding. */
      margin: 0 -16px -16px;
      min-height: calc(100vh - 64px);
      display: grid;
      place-items: center;
      padding: 24px 16px;
      box-sizing: border-box;
      /* The picture is a fixed layer the size of the window (below), so the page's height never resizes it. */
      position: relative;
      isolation: isolate;
      background-color: var(--mat-sys-surface-container-low);
    }
    .home::before {
      content: '';
      position: fixed;
      inset: var(--mat-toolbar-standard-height, 64px) 0 0 0;
      z-index: -1;
      pointer-events: none;
      background: url('/images/ui/brand/landing.jpg') center / cover no-repeat;
    }
    .hero { width: min(100%, 520px); overflow: hidden; }
    .kingdoms { display: flex; height: 6px; }
    .kingdoms span { flex: 1; }
    .wei { background: #3f6fd8; }
    .shu { background: #d84a3f; }
    .wu { background: #2f9e58; }
    .qun { background: #8a7f8c; }
    mat-card-header { padding-top: 20px; }
    mat-card-title { font: var(--mat-sys-headline-medium) !important; }
    .how { list-style: none; padding: 0; margin: 16px 0 24px; }
    .how li { display: flex; align-items: center; gap: 12px; margin: 10px 0; color: var(--mat-sys-on-surface-variant); }
    .how mat-icon { color: var(--mat-sys-primary); }
    .field { display: flex; align-items: center; gap: 16px; margin-bottom: 20px; flex-wrap: wrap; }
    .label { font: var(--mat-sys-title-small); min-width: 48px; }
    .names { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); column-gap: 12px; }
    .generals-dealt { margin: -12px 0 16px; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .expansion { margin-bottom: 12px; }
    .expansion .label { display: block; margin-bottom: 4px; }
    .boxes { display: flex; flex-wrap: wrap; gap: 0 16px; }
    .rule-hint { margin: -12px 0 16px; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .mode-hint { margin: -12px 0 16px; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .start { padding: 0 24px; }
  `,
})
export class Setup {
  protected readonly layout = inject(Layout);
  private readonly gameService = inject(GameService);
  private readonly router = inject(Router);
  protected readonly maxSeats = this.gameService.maxSeats;
  protected readonly flags = inject(FEATURE_FLAGS);

  readonly seatCount = signal(4);
  readonly deck = signal<DeckId>(DEFAULT_DECK_ID);
  protected readonly identity = computed(() => modeForDeck(this.deck()) === identityMode);
  private readonly i18n = inject(I18n);
  // The add-on packs of the chosen deck that its mode accepts (this screen is development only, so none is hidden), and the ones ticked.
  protected readonly addOnChoices = computed(() => Object.values(PACKS).filter((pack) => pack.addOn && pack.deckId === this.deck() && MODE_REGISTRATIONS[modeForDeck(this.deck()).id].packIds.includes(pack.id)));
  protected readonly addOnPackIds = signal<string[]>([]);
  // The seat range of the chosen deck: Guozhan 2 to its cap, Identity 4 to what its pool can deal.
  private readonly seatRange = computed(() => ({ min: this.gameService.minSeatsFor(this.deck()), max: this.gameService.maxSeatsFor(this.deck(), this.activeAddOns()) }));
  protected readonly seatOptions = computed(() => {
    const { min, max } = this.seatRange();
    return Array.from({ length: max - min + 1 }, (_, i) => i + min);
  });
  // The ticked add-ons that belong to the chosen deck (a deck change drops the others).
  private readonly activeAddOns = computed(() => this.addOnPackIds().filter((id) => this.addOnChoices().some((pack) => pack.id === id)));
  protected readonly generalsDealt = computed(() => generalsPerSeat(this.seatCount(), this.deck()));
  // Not a choice: the bonus applies at a big table and nowhere else.
  protected readonly firstRevealDraw = computed(() => this.seatCount() >= FIRST_REVEAL_MIN_SEATS);
  // The human's typed name (Seat 0); a blank one falls back to "Seat 0".
  readonly name = signal('');

  constructor() {
    // A deck change never leaves a seat count outside the new range; one that is still in range is kept.
    effect(() => {
      const { min, max } = this.seatRange();
      const current = untracked(() => this.seatCount());
      const clamped = Math.min(max, Math.max(min, current));
      if (clamped !== current) this.seatCount.set(clamped);
    });
  }

  protected packLabel(packId: string): string {
    return roomPackLabel(packId, this.i18n.translator);
  }

  protected toggleAddOn(packId: string, on: boolean): void {
    this.addOnPackIds.update((ids) => (on ? [...ids.filter((id) => id !== packId), packId] : ids.filter((id) => id !== packId)));
  }

  startGame(): void {
    const { min, max } = this.seatRange();
    const clamped = Math.min(max, Math.max(min, this.seatCount() || min));
    const rules = {
      ...(this.deck() !== DEFAULT_DECK_ID ? { deck: this.deck() } : {}),
      ...(!this.identity() && clamped >= FIRST_REVEAL_MIN_SEATS ? { firstRevealDraw: true } : {}),
      ...(this.activeAddOns().length > 0 ? { addOnPackIds: this.activeAddOns() } : {}),
    };
    this.gameService.startGame(clamped, undefined, [this.name()], Object.keys(rules).length > 0 ? rules : undefined);
    this.router.navigateByUrl('/game');
  }
}
