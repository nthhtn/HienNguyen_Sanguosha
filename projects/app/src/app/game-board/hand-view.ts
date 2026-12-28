import { Component, DestroyRef, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { Action, CardInstance, ContentRegistry, GameState } from 'engine';
import { TutorialAnchor } from '../tutorial/tutorial-anchor';
import { anchor } from '../tutorial/anchors';
import { PlayingCard } from './playing-card';
import { HandCardActions, handCardViewModels } from './hand-card-actions';
import { I18n } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';

// The viewer's own hand as one row of cards. Hovering (or focusing, for touch)
// a card reveals its Play button (only when the card can be played), from the engine's legal actions for that card
// only, and Info. Discards and responses have their own dialogs.
// A hand card's width at its normal size, and the gap between cards in a row (styles below).
const CARD_WIDTH = 70;
const CARD_GAP = 8;

// The overlapping row's side padding (styles below: 4 px each side), which the cards cannot use.
const OVERLAP_ROW_PADDING = 8;

// What the divider before the cards under a Treasure takes of the overlapping row (styles below: 28 px and its margins).
const UNDER_DIVIDER_WIDTH = 36;

// The width the cards of an overlapping hand can use, from the hand's measured width.
export function overlapWidth(hostWidth: number): number {
  return Math.max(0, hostWidth - OVERLAP_ROW_PADDING);
}

// How far apart the left edges of neighbouring hand cards are: a card's width and the gap when they all fit, closer
// (overlapping) when they do not, but never closer than minStrip, and then the row scrolls.
export function handStep(width: number, count: number, cardWidth: number, gap: number, minStrip = 44): { step: number; scrolls: boolean } {
  const natural = cardWidth + gap;
  if (count <= 1) return { step: natural, scrolls: false };
  const fitting = (width - cardWidth) / (count - 1);
  if (fitting >= natural) return { step: natural, scrolls: false };
  if (fitting < minStrip) return { step: minStrip, scrolls: true };
  return { step: fitting, scrolls: false };
}

// handStep for a row that goes on, after the divider, with `under` cards. The divider lies over no card, so the last card
// before it shows whole: that card and the divider come off the width, and the other cards share the rest.
export function rowStep(width: number, hand: number, under: number, cardWidth: number, gap: number): { step: number; scrolls: boolean } {
  if (under === 0) return handStep(width, hand, cardWidth, gap);
  if (hand === 0) return handStep(width - UNDER_DIVIDER_WIDTH, under, cardWidth, gap);
  return handStep(width - UNDER_DIVIDER_WIDTH - cardWidth, hand + under - 1, cardWidth, gap);
}

@Component({
  selector: 'app-hand-view',
  imports: [PlayingCard, HandCardActions, TPipe, TutorialAnchor],
  template: `
    <div class="hand-row" role="list" [appTutorialAnchor]="anchor.hand()" [class.overlap]="fit() === 'overlap'">
      @for (vm of cardViewModels(); track vm.card.instanceId; let first = $first; let i = $index) {
        @if (underCards().length > 0 && i === cards().length) {
          <div class="under-divider" role="listitem">{{ underLabel() }}</div>
        }
        <div
          class="hand-card"
          [appTutorialAnchor]="anchor.handCard(vm.card.definitionId)"
          role="listitem"
          tabindex="0"
          [attr.data-card-id]="vm.card.instanceId"
          [class.picked]="vm.card.instanceId === pickedId()"
          [style.margin-left.px]="first || i === cards().length ? null : overlapMargin()"
          (click)="tap(vm.card.instanceId)"
          (keydown.enter)="keyTap($event, vm.card.instanceId)"
          (keydown.space)="keyTap($event, vm.card.instanceId)"
        >
          <app-playing-card [card]="vm.card" />
          @if (fit() === 'row') {
            <div class="overlay">
              <app-hand-card-actions [vm]="vm" [state]="state()" (played)="played.emit($event)" />
            </div>
          }
        </div>
      } @empty {
        <span class="empty">{{ 'hand.empty' | t }}</span>
      }
    </div>
  `,
  styles: `
    .hand-row {
      display: flex;
      flex-wrap: nowrap;
      gap: 8px;
      overflow-x: auto;
      padding: 16px 4px 8px;
    }
    .hand-card {
      position: relative;
      flex: 0 0 auto;
      border-radius: 6px;
      transition: transform 150ms;
      outline: none;
    }
    .hand-card:hover,
    .hand-card:focus-within { transform: translateY(-10px); }
    .overlay {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 6px;
      padding: 6px;
      border-radius: 6px;
      background: rgb(0 0 0 / 55%);
      opacity: 0;
      pointer-events: none;
      transition: opacity 150ms;
    }
    .hand-card:hover .overlay,
    .hand-card:focus-within .overlay { opacity: 1; pointer-events: auto; }
    .overlay ::ng-deep button {
      min-width: 0;
      height: 32px;
      padding: 0 6px;
      font-size: 12px;
      --mat-button-outlined-label-text-color: #fff;
    }
    .overlay ::ng-deep mat-icon { margin-right: 2px; font-size: 18px; width: 18px; height: 18px; }
    /* Between the hand and the cards under the Treasure: the label runs upwards, so it takes little of the row's width. */
    .under-divider {
      flex: none; box-sizing: border-box; width: 28px; max-height: 115px; align-self: stretch; overflow: hidden;
      writing-mode: vertical-rl; transform: rotate(180deg); text-align: center;
      font-size: 12px; line-height: 14px; font-weight: 600; color: var(--mat-sys-on-surface-variant);
    }
    .hand-row.overlap .under-divider { margin: 0 4px; max-height: 96px; color: #fbf7ec; }
    .empty { color: var(--mat-sys-on-surface-variant); }
    /* Large layout: the hand is the biggest thing in the bottom row, so its cards are drawn larger (84 by 115 px, not 70 by 96). */
    :host-context([data-layout='large']) .hand-row ::ng-deep .card-art { width: 84px; height: 115px; }
    /* Medium layout: a shorter row. */
    :host-context([data-layout='medium']) .hand-row { padding: 12px 4px 0; }
    /* Phone board: cards overlap when they do not fit (each card keeps at least 44 px showing, then the row scrolls). A
       tap picks a card (spec 3c): it lifts, is outlined and comes to the front; its buttons are in the action column. */
    .hand-row.overlap { gap: 0; padding: 12px 4px 0; }
    .hand-row.overlap .hand-card:hover,
    .hand-row.overlap .hand-card:focus-within { transform: none; }
    .hand-row.overlap .hand-card.picked { transform: translateY(-10px); z-index: 1; box-shadow: 0 0 0 3px #e0a92e; }
    /* A name stays inside its card: one line, 12 px, with an ellipsis (spec 3f). */
    .hand-row.overlap ::ng-deep app-playing-card .name-text {
      font-size: 12px; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
  `,
})
export class HandView {
  protected readonly anchor = anchor;
  readonly cards = input.required<CardInstance[]>();
  // The cards under the viewer's Treasure, used as if in hand: after the hand, behind a divider that says where they lie.
  readonly underCards = input<CardInstance[]>([]);
  readonly underLabel = input('');
  // 'row': side by side, the row scrolls (the web board). 'overlap': the phone board's hand, see handStep.
  readonly fit = input<'row' | 'overlap'>('row');
  private readonly width = signal(0);
  protected readonly overlapMargin = computed(() =>
    this.fit() === 'overlap' ? rowStep(overlapWidth(this.width()), this.cards().length, this.underCards().length, CARD_WIDTH, CARD_GAP).step - CARD_WIDTH : null
  );

  constructor() {
    // The overlap needs the row's width; jsdom has no ResizeObserver.
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(([entry]) => this.width.set(entry.contentRect.width));
    observer.observe(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement);
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }
  readonly actions = input.required<Action[]>();
  readonly state = input.required<GameState>();
  readonly registry = input.required<ContentRegistry>();
  readonly played = output<Action>();
  // The phone board's picked card (its buttons are in the action column), and a tap that picks or puts back a card.
  readonly pickedId = input<string | null>(null);
  readonly picked = output<string | null>();

  protected tap(cardId: string): void {
    if (this.fit() !== 'overlap') return;
    this.picked.emit(cardId === this.pickedId() ? null : cardId);
  }

  // Enter or Space on the card itself picks it on the phone board. Keys from a button inside the card (Play and Info on
  // tablets and computers) are left to that button.
  protected keyTap(event: Event, cardId: string): void {
    if (this.fit() !== 'overlap' || event.target !== event.currentTarget) return;
    event.preventDefault();
    this.tap(cardId);
  }

  private readonly i18n = inject(I18n);

  protected readonly cardViewModels = computed(() => handCardViewModels([...this.cards(), ...this.underCards()], this.actions(), this.state(), this.registry(), this.i18n.translator));
}
