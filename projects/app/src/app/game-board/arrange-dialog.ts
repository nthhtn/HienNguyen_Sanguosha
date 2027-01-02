import { NgTemplateOutlet } from '@angular/common';
import { afterNextRender, Component, computed, ElementRef, inject, Injector, signal } from '@angular/core';
import { CdkDrag, CdkDragDrop, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { Action, CardInstance } from 'engine';
import { PlayingCard } from './playing-card';
import { DecisionCountdown } from './decision-countdown';
import { MinimizeButton } from './minimize-button';
import { ArrangeDescription } from './ability-description';
import { cardFaceLabel } from '../labels';
import { TPipe } from '../i18n/t.pipe';

type ArrangeAction = Extract<Action, { kind: 'ArrangeCardsAction' }>;

export interface ArrangeDialogData {
  description: ArrangeDescription;
  // Told the arrangement on every change, so a timeout can use it.
  arrangedChanged?: (action: Action) => void;
}

interface Placed {
  card: CardInstance;
  place: 'top' | 'bottom';
}

// Astrology: each card on top or at the bottom, in the order the row shows
// (drag, or the arrows, to reorder). When cards are to be taken (`take`), a Take
// row and a Bottom row instead. Closes only through Confirm, with the engine's
// own ArrangeCardsAction filled in.
@Component({
  selector: 'app-arrange-dialog',
  imports: [MatDialogModule, MatButtonModule, PlayingCard, DecisionCountdown, MinimizeButton, CdkDropList, CdkDrag, NgTemplateOutlet, TPipe],
  template: `
    <div class="title-row">
      <h2 mat-dialog-title>{{ data.description.title }}</h2>
      <app-decision-countdown class="header-timer" />
      <app-minimize-button />
    </div>
    <mat-dialog-content>
      <p class="prompt">{{ data.description.prompt }}</p>
      @if (take === 0) {
        <ol class="row" cdkDropList cdkDropListOrientation="horizontal" (cdkDropListDropped)="drop($event)">
          @for (item of items(); track item.card.instanceId; let i = $index) {
            <li class="item" cdkDrag [attr.data-card-id]="item.card.instanceId" [class.bottom]="item.place === 'bottom'">
              <app-playing-card [card]="item.card" />
              @if (!data.description.topOnly) {
                <div class="place" role="group" [attr.aria-label]="'arrangeDialog.where' | t: { card: faceOf(item.card) }">
                  <button type="button" class="top" [class.on]="item.place === 'top'" [attr.aria-pressed]="item.place === 'top'" (click)="place(i, 'top')">{{ 'arrangeDialog.top' | t }}</button>
                  <button type="button" class="bottom" [class.on]="item.place === 'bottom'" [attr.aria-pressed]="item.place === 'bottom'" (click)="place(i, 'bottom')">{{ 'arrangeDialog.bottom' | t }}</button>
                </div>
              }
              <ng-container [ngTemplateOutlet]="arrows" [ngTemplateOutletContext]="{ item, i }" />
            </li>
          }
        </ol>
      } @else {
        <section class="group">
          <h3>{{ 'arrangeDialog.take' | t }}</h3>
          <ol class="row">
            @for (item of taken(); track item.card.instanceId) {
              <li class="item fixed" [attr.data-card-id]="item.card.instanceId"><app-playing-card [card]="item.card" /></li>
            }
          </ol>
        </section>
        @if (left().length > 0) {
          <section class="group">
            <h3>{{ 'arrangeDialog.bottom' | t }}</h3>
            <ol class="row" cdkDropList cdkDropListOrientation="horizontal" (cdkDropListDropped)="drop($event)">
              @for (item of left(); track item.card.instanceId; let i = $index) {
                <li class="item" cdkDrag [attr.data-card-id]="item.card.instanceId">
                  <app-playing-card [card]="item.card" />
                  <div class="place">
                    <button type="button" class="take" [attr.aria-label]="'arrangeDialog.takeCard' | t: { card: faceOf(item.card) }" (click)="takeInstead(take + i)">{{ 'arrangeDialog.take' | t }}</button>
                  </div>
                  <ng-container [ngTemplateOutlet]="arrows" [ngTemplateOutletContext]="{ item, i: take + i }" />
                </li>
              }
            </ol>
          </section>
        }
      }
    </mat-dialog-content>
    <ng-template #arrows let-item="item" let-i="i">
      <div class="move">
        <button type="button" class="left" [disabled]="i === take" [attr.aria-label]="'arrangeDialog.left' | t: { card: faceOf(item.card) }" (click)="move(i, -1)">‹</button>
        <button type="button" class="right" [disabled]="i === items().length - 1" [attr.aria-label]="'arrangeDialog.right' | t: { card: faceOf(item.card) }" (click)="move(i, 1)">›</button>
      </div>
    </ng-template>
    <!-- At zero: the arrangement as it stands. -->
    <app-decision-countdown class="timer" />
    <mat-dialog-actions align="end">
      <button mat-flat-button type="button" class="confirm" (click)="confirm()">{{ 'ui.confirm' | t }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    .prompt { margin: 0 0 12px; font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); }
    .row { list-style: none; padding: 0; margin: 0; display: flex; gap: 12px; overflow-x: auto; }
    .item { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 6px; border-radius: 10px; background: var(--mat-sys-surface-container); cursor: grab; }
    .item.bottom { opacity: 0.7; }
    .item.fixed { cursor: default; }
    .group + .group { margin-top: 12px; }
    .group h3 { margin: 0 0 4px; font: var(--mat-sys-title-small); }
    .place, .move { display: flex; gap: 4px; }
    .place button, .move button {
      padding: 2px 8px; border: 1px solid var(--mat-sys-outline); border-radius: 12px; background: none; color: inherit; cursor: pointer; font: var(--mat-sys-label-medium);
    }
    .place button.on { background: var(--mat-sys-primary); color: var(--mat-sys-on-primary); border-color: var(--mat-sys-primary); }
    .move button:disabled { opacity: 0.4; cursor: default; }
    .timer { display: block; padding: 8px 24px 16px; }
    :host-context([data-layout='compact']) .timer { display: none; }
    .cdk-drag-preview { box-shadow: 0 4px 12px rgb(0 0 0 / 30%); }
    .cdk-drag-placeholder { opacity: 0.3; }
  `,
})
export class ArrangeDialog {
  protected readonly data = inject<ArrangeDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<ArrangeDialog, Action>>(MatDialogRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly items = signal<Placed[]>(this.data.description.cards.map((card) => ({ card, place: 'top' })));

  // How many cards are taken: always the first ones of `items`, the one taken longest ago first. 0 for an arrangement that takes none.
  protected readonly take = this.data.description.take ?? 0;
  protected readonly taken = computed(() => this.items().slice(0, this.take));
  protected readonly left = computed(() => this.items().slice(this.take));

  constructor() {
    this.changed();
  }

  protected faceOf(card: CardInstance): string {
    return cardFaceLabel(card);
  }

  protected place(index: number, place: Placed['place']): void {
    this.items.update((items) => items.map((item, i) => (i === index ? { ...item, place } : item)));
    this.changed();
  }

  // Takes the card at `index` instead of the one taken longest ago, which goes to its place: the number taken never changes,
  // so the arrangement is one a timeout may use at any time.
  // The button pressed goes with its card, so the focus moves to the one of the card now in its place.
  protected takeInstead(index: number): void {
    this.items.update((items) => {
      const [oldest, ...kept] = items.slice(0, this.take);
      return [...kept, items[index], ...items.slice(this.take).map((item, i) => (this.take + i === index ? oldest : item))];
    });
    this.changed();
    afterNextRender(() => this.host.nativeElement.querySelectorAll<HTMLButtonElement>('button.take')[index - this.take]?.focus(), { injector: this.injector });
  }

  protected move(index: number, by: number): void {
    this.items.update((items) => {
      const next = [...items];
      moveItemInArray(next, index, index + by);
      return next;
    });
    this.changed();
  }

  protected drop(event: CdkDragDrop<unknown>): void {
    this.move(this.take + event.previousIndex, event.currentIndex - event.previousIndex);
  }

  protected confirm(): void {
    this.dialogRef.close(this.action());
  }

  private action(): ArrangeAction {
    const items = this.items();
    if (this.take > 0) {
      const idsOf = (placed: Placed[]) => placed.map((i) => i.card.instanceId);
      return { ...this.data.description.template, top: [], taken: idsOf(this.taken()), bottom: idsOf(this.left()) };
    }
    return {
      ...this.data.description.template,
      top: items.filter((i) => i.place === 'top').map((i) => i.card.instanceId),
      bottom: items.filter((i) => i.place === 'bottom').map((i) => i.card.instanceId),
    };
  }

  private changed(): void {
    this.data.arrangedChanged?.(this.action());
  }
}
