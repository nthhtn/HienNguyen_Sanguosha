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
import { DEFAULT_DECK_ID, FIRST_REVEAL_MIN_SEATS, generalsPerSeat, identityMode, modeForDeck } from 'content';
import type { DeckId } from 'content';
import { DeckPicker } from '../deck-picker';
import { FEATURE_FLAGS } from '../feature-flags';
import { GameMode, GameService } from '../game.service';
import { TPipe } from '../i18n/t.pipe';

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
          <mat-card-subtitle>{{ (mode() === 'vs-bots' ? 'setup.subtitle.bots' : 'setup.subtitle.pass') | t }}</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <ul class="how">
            <li><mat-icon>groups</mat-icon>{{ (identity() ? 'setup.how.identity.groups' : 'setup.how.groups') | t }}</li>
            @if (mode() === 'vs-bots') {
              <li><mat-icon>smart_toy</mat-icon>{{ 'setup.how.bots' | t }}</li>
            } @else {
              <li><mat-icon>swap_horiz</mat-icon>{{ 'setup.how.pass' | t }}</li>
            }
            <li><mat-icon>emoji_events</mat-icon>{{ (identity() ? 'setup.how.identity.win' : 'setup.how.win') | t }}</li>
          </ul>

          <div class="field">
            <span class="label" id="mode-label">{{ 'setup.mode' | t }}</span>
            <mat-button-toggle-group
              class="mode"
              aria-labelledby="mode-label"
              [hideSingleSelectionIndicator]="true"
              [value]="mode()"
              (change)="mode.set($event.value)"
            >
              <mat-button-toggle value="vs-bots"><mat-icon>smart_toy</mat-icon> {{ 'setup.mode.bots' | t }}</mat-button-toggle>
              <mat-button-toggle value="pass-and-play"><mat-icon>groups</mat-icon> {{ 'setup.mode.pass' | t }}</mat-button-toggle>
            </mat-button-toggle-group>
          </div>
          <p class="mode-hint">
            {{ (mode() === 'vs-bots' ? 'setup.hint.bots' : 'setup.hint.pass') | t }}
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
          @if (identity()) {
            <p class="identity-hint">{{ 'setup.identity.hint' | t }}</p>
          } @else {
            <p class="generals-dealt">{{ 'setup.generalsDealt.hint' | t: { n: generalsDealt() } }}</p>

            <div class="field">
              <mat-checkbox class="first-reveal" [checked]="firstRevealDraw()" [disabled]="true">{{ 'setup.firstReveal' | t }}</mat-checkbox>
            </div>
            <p class="rule-hint">{{ 'setup.firstReveal.hint' | t }}</p>
          }

          <div class="names">
            @for (i of nameSlots(); track i) {
              <mat-form-field appearance="outline" class="name-field">
                <mat-label>{{ mode() === 'vs-bots' ? ('setup.name.you' | t) : ('setup.name.seat' | t: { n: i }) }}</mat-label>
                <input
                  matInput
                  class="name"
                  maxlength="24"
                  [placeholder]="'label.seat' | t: { n: i }"
                  [value]="names()[i] ?? ''"
                  (input)="setName(i, $any($event.target).value)"
                />
              </mat-form-field>
            }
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
    .identity-hint { margin: -12px 0 16px; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .rule-hint { margin: -12px 0 16px; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .mode-hint { margin: -12px 0 16px; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .mode mat-icon { margin-right: 4px; font-size: 18px; width: 18px; height: 18px; vertical-align: middle; }
    .start { padding: 0 24px; }
  `,
})
export class Setup {
  protected readonly layout = inject(Layout);
  private readonly gameService = inject(GameService);
  private readonly router = inject(Router);
  protected readonly maxSeats = this.gameService.maxSeats;
  protected readonly flags = inject(FEATURE_FLAGS);

  readonly mode = signal<GameMode>('vs-bots');
  readonly seatCount = signal(4);
  readonly deck = signal<DeckId>(DEFAULT_DECK_ID);
  protected readonly identity = computed(() => modeForDeck(this.deck()) === identityMode);
  // The seat range of the chosen deck: Guozhan 2 to its cap, Identity 4 to what its pool can deal.
  private readonly seatRange = computed(() => ({ min: this.gameService.minSeatsFor(this.deck()), max: this.gameService.maxSeatsFor(this.deck()) }));
  protected readonly seatOptions = computed(() => {
    const { min, max } = this.seatRange();
    return Array.from({ length: max - min + 1 }, (_, i) => i + min);
  });
  protected readonly generalsDealt = computed(() => generalsPerSeat(this.seatCount(), this.deck()));
  // Not a choice: the bonus applies at a big table and nowhere else.
  protected readonly firstRevealDraw = computed(() => this.seatCount() >= FIRST_REVEAL_MIN_SEATS);
  // Typed names by seat index; blanks fall back to "Seat N".
  readonly names = signal<(string | undefined)[]>([]);
  // Vs bots asks only for the human's name (seat 0); pass-and-play asks for every seat's.
  protected readonly nameSlots = computed(() =>
    this.mode() === 'vs-bots' ? [0] : Array.from({ length: this.seatCount() }, (_, i) => i)
  );

  constructor() {
    // A deck change never leaves a seat count outside the new range; one that is still in range is kept.
    effect(() => {
      const { min, max } = this.seatRange();
      const current = untracked(() => this.seatCount());
      const clamped = Math.min(max, Math.max(min, current));
      if (clamped !== current) this.seatCount.set(clamped);
    });
  }

  setName(index: number, value: string): void {
    const names = [...this.names()];
    names[index] = value;
    this.names.set(names);
  }

  startGame(): void {
    const { min, max } = this.seatRange();
    const clamped = Math.min(max, Math.max(min, this.seatCount() || min));
    const rules = {
      ...(this.deck() !== DEFAULT_DECK_ID ? { deck: this.deck() } : {}),
      ...(!this.identity() && clamped >= FIRST_REVEAL_MIN_SEATS ? { firstRevealDraw: true } : {}),
    };
    this.gameService.startGame(clamped, undefined, this.mode(), this.nameSlots().map((i) => this.names()[i] ?? ''), Object.keys(rules).length > 0 ? rules : undefined);
    this.router.navigateByUrl('/game');
  }
}
