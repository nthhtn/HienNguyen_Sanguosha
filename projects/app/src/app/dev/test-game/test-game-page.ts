import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { MODE_REGISTRATIONS, modeStyleOf, seatLimitsFor } from 'content';
import { createRng } from 'engine';
import { GameBoard } from '../../game-board/game-board';
import { GameService } from '../../game.service';
import { I18n } from '../../i18n/i18n.service';
import { TPipe } from '../../i18n/t.pipe';
import { generalDisplayName, kingdomDisplayName, roleDisplayName } from '../../labels';
import { roomModeLabel, roomPackLabel } from '../../online/room-labels';
import { GeneralOption, GeneralPicker } from './general-picker';
import { LineUp, Slot, addOnChoices, generalOptions, normalizeLineUp, roleOptions, withRole, withShuffledRoles } from './line-up';
import { loadLineUp, saveLineUp } from './line-up-store';
import { startLineUp } from './start-line-up';

const newSeed = (): number => Math.floor(Math.random() * 2 ** 31);

// /preview/test-game: a game against bots with the Generals and roles named here. Development only, like every dev page.
// The form holds the line-up (`line-up.ts` says what is allowed); the game is the real board on the real GameService.
@Component({
  selector: 'app-test-game-page',
  imports: [GameBoard, GeneralPicker, MatButtonModule, MatButtonToggleModule, MatCheckboxModule, MatFormFieldModule, MatIconModule, MatSelectModule, RouterLink, TPipe],
  template: `
    @if (run() > 0) {
      <nav class="bar">
        <button mat-button type="button" class="change" (click)="changeLineUp()"><mat-icon>arrow_back</mat-icon><span class="text">{{ 'preview.testGame.change' | t }}</span></button>
        <strong class="name">{{ 'preview.testGame.title' | t }}</strong>
        <button mat-stroked-button type="button" class="restart" (click)="start()"><mat-icon>replay</mat-icon><span class="text">{{ 'preview.testGame.restart' | t }}</span></button>
      </nav>
      @for (current of [run()]; track current) {
        <app-game-board />
      }
    } @else {
      <main class="form">
        <a mat-button class="back" routerLink="/preview"><mat-icon>arrow_back</mat-icon><span class="text">{{ 'preview.allScenarios' | t }}</span></a>
        <h1>{{ 'preview.testGame.title' | t }}</h1>
        <p class="hint">{{ 'preview.testGame.intro' | t }}</p>

        <div class="field">
          <span class="label" id="test-mode">{{ 'roomMode.label' | t }}</span>
          <mat-button-toggle-group class="modes" aria-labelledby="test-mode" [hideSingleSelectionIndicator]="true" [value]="lineUp().modeId" (change)="setMode($event.value)">
            @for (id of modeIds; track id) {
              <mat-button-toggle [value]="id">{{ modeLabel(id) }}</mat-button-toggle>
            }
          </mat-button-toggle-group>
        </div>

        @if (packs().length > 0) {
          <div class="field">
            <span class="label" id="test-packs">{{ 'setup.expansion' | t }}</span>
            <div role="group" class="packs" aria-labelledby="test-packs">
              @for (id of packs(); track id) {
                <mat-checkbox [checked]="lineUp().addOnPackIds.includes(id)" (change)="togglePack(id, $event.checked)">{{ packLabel(id) }}</mat-checkbox>
              }
            </div>
          </div>
        }

        @if (seatCounts().length > 1) {
          <div class="field">
            <span class="label" id="test-seats">{{ 'setup.seats' | t }}</span>
            <mat-button-toggle-group class="seats" aria-labelledby="test-seats" [hideSingleSelectionIndicator]="true" [value]="lineUp().seats.length" (change)="setSeatCount($event.value)">
              @for (n of seatCounts(); track n) {
                <mat-button-toggle [value]="n">{{ n }}</mat-button-toggle>
              }
            </mat-button-toggle-group>
          </div>
        }

        <ul class="rows">
          @for (row of rows(); track row.index) {
            <li class="row">
              <span class="seat">{{ row.name }}</span>
              @if (row.role; as role) {
                <mat-form-field class="role" appearance="outline" subscriptSizing="dynamic">
                  <mat-label>{{ 'preview.testGame.role' | t }}</mat-label>
                  <mat-select [value]="role" (selectionChange)="setRole(row.index, $event.value)">
                    @for (option of roles(); track option) {
                      <mat-option [value]="option">{{ roleLabel(option) }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
              }
              @if (row.role === 'lubu') {
                <span class="fixed">{{ 'preview.testGame.fixed' | t }}</span>
              } @else {
                <app-general-picker class="main" [label]="(dual() ? 'preview.testGame.main' : 'preview.testGame.general') | t" [ariaLabel]="row.name + ': ' + ((dual() ? 'preview.testGame.main' : 'preview.testGame.general') | t)" [options]="row.mainOptions" [value]="row.main" (picked)="setGeneral(row.index, 'main', $event)" />
                @if (dual()) {
                  <app-general-picker class="deputy" [label]="'preview.testGame.deputy' | t" [ariaLabel]="row.name + ': ' + ('preview.testGame.deputy' | t)" [options]="row.deputyOptions" [value]="row.deputy" (picked)="setGeneral(row.index, 'deputy', $event)" />
                }
              }
            </li>
          }
        </ul>

        <div class="actions">
          <button mat-button type="button" class="clear" (click)="clearGenerals()">{{ 'preview.testGame.clear' | t }}</button>
          @if (roles().length > 0) {
            <button mat-button type="button" class="shuffle" (click)="shuffleRoles()">{{ 'preview.testGame.shuffleRoles' | t }}</button>
          }
          <button mat-flat-button type="button" class="start" (click)="start()"><mat-icon>play_arrow</mat-icon>{{ 'setup.start' | t }}</button>
        </div>
      </main>
    }
  `,
  styles: `
    :host { display: block; }
    .bar { display: flex; align-items: center; gap: 12px; padding: 8px 0; }
    .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: var(--mat-sys-title-medium); }
    .form { max-width: 880px; margin: 0 auto; padding: 16px 0 40px; }
    h1 { margin: 8px 0 4px; font: var(--mat-sys-headline-medium); }
    .hint { margin: 0 0 20px; color: var(--mat-sys-on-surface-variant); }
    .field { margin-bottom: 16px; }
    .label { display: block; margin-bottom: 4px; font: var(--mat-sys-title-small); }
    .packs { display: flex; flex-wrap: wrap; gap: 0 16px; }
    .rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
    .seat { flex: 0 0 120px; font: var(--mat-sys-title-medium); }
    .role { flex: 0 0 170px; }
    .main, .deputy { flex: 1 1 200px; }
    .fixed { flex: 1 1 200px; color: var(--mat-sys-on-surface-variant); }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 20px; }
  `,
})
export class TestGamePage {
  private readonly game = inject(GameService);
  private readonly i18n = inject(I18n);
  private readonly registry = this.game.registry;
  protected readonly modeIds = Object.keys(MODE_REGISTRATIONS);

  protected readonly lineUp = signal<LineUp>(loadLineUp(this.registry));
  // Counts games started, so Restart gives the board a fresh component. 0 shows the form.
  protected readonly run = signal(0);

  protected readonly dual = computed(() => modeStyleOf(this.lineUp().modeId) === 'dual');
  protected readonly packs = computed(() => addOnChoices(this.lineUp().modeId));
  protected readonly roles = computed(() => roleOptions(this.lineUp()));
  protected readonly seatCounts = computed(() => {
    const { min, max } = seatLimitsFor(this.lineUp().modeId, this.registry, this.lineUp().addOnPackIds);
    return Array.from({ length: max - min + 1 }, (_, i) => i + min);
  });
  protected readonly rows = computed(() =>
    this.lineUp().seats.map((seat, index) => ({
      ...seat,
      index,
      name: index === 0 ? this.i18n.translator('preview.testGame.you') : this.seatName(index),
      mainOptions: this.options(index, 'main'),
      deputyOptions: this.options(index, 'deputy'),
    })),
  );

  constructor() {
    // Leaving takes the test game with it, so Play does not offer it as a game in progress.
    inject(DestroyRef).onDestroy(() => {
      if (this.run() > 0) this.game.discardGame();
    });
  }

  protected modeLabel(id: string): string {
    return roomModeLabel(id, this.i18n.translator);
  }

  protected packLabel(id: string): string {
    return roomPackLabel(id, this.i18n.translator);
  }

  protected roleLabel(role: string): string {
    return roleDisplayName(role, this.i18n.translator);
  }

  protected setMode(modeId: string): void {
    this.update({ ...this.lineUp(), modeId });
  }

  protected togglePack(id: string, on: boolean): void {
    const others = this.lineUp().addOnPackIds.filter((pack) => pack !== id);
    this.update({ ...this.lineUp(), addOnPackIds: on ? [...others, id] : others });
  }

  protected setSeatCount(count: number): void {
    const { seats } = this.lineUp();
    this.update({ ...this.lineUp(), seats: Array.from({ length: count }, (_, i) => seats[i] ?? { main: null, deputy: null }) });
  }

  protected setRole(index: number, role: string): void {
    this.update(withRole(this.lineUp(), index, role, this.registry));
  }

  protected setGeneral(index: number, slot: Slot, id: string | null): void {
    this.update({ ...this.lineUp(), seats: this.lineUp().seats.map((s, i) => (i === index ? { ...s, [slot]: id } : s)) });
  }

  protected clearGenerals(): void {
    this.update({ ...this.lineUp(), seats: this.lineUp().seats.map((s) => ({ ...s, main: null, deputy: null })) });
  }

  protected shuffleRoles(): void {
    this.update(withShuffledRoles(this.lineUp(), this.registry, createRng(newSeed())));
  }

  // Start and Restart: the same line-up, a new shuffle (and new Generals for the Random picks).
  protected start(): void {
    this.game.startFromState(startLineUp(this.lineUp(), this.registry, newSeed(), (i) => this.seatName(i)));
    this.run.update((n) => n + 1);
  }

  protected changeLineUp(): void {
    this.run.set(0);
    this.game.discardGame();
  }

  private update(lineUp: LineUp): void {
    const next = normalizeLineUp(lineUp, this.registry);
    this.lineUp.set(next);
    saveLineUp(next);
  }

  private seatName(index: number): string {
    return this.i18n.translator('label.seat', { n: index });
  }

  private options(index: number, slot: Slot): GeneralOption[] {
    const tr = this.i18n.translator;
    return generalOptions(this.lineUp(), index, slot, this.registry)
      .map((id) => ({ id, name: generalDisplayName(id, tr), force: kingdomDisplayName(this.registry.generals.get(id)!.kingdom, tr) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
}
