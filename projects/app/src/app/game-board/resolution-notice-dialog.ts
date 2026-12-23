import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import type { CardInstance, GameState } from 'engine';
import { generalInstances } from 'engine';
import { CARD_BACK_ART_URL, NoticeText, ResolutionNoticeContent } from 'content';
import { abilityDisplayName, cardFaceLabel, cardIdDisplayName, generalDisplayName, seatForce, seatName } from '../labels';
import { isIdentityState } from '../identity-state';
import { seatPortraitGeneralId } from './lubu-form';
import type { Force } from '../labels';
import { I18n } from '../i18n/i18n.service';
import type { MessageKey } from '../i18n/messages';
import { TPipe } from '../i18n/t.pipe';
import { CardArt } from './card-art';
import { HpIcons } from '../hp-icons';
import { PlayingCard } from './playing-card';
import { SeatPortrait } from './seat-portrait';

// Seconds a notice stays before it closes itself, unless its content asks for another length
// (`ResolutionNoticeContent.seconds`). There is no button and no skip.
export const NOTICE_SECONDS = 5;

// The countdown starts once the popup has finished appearing: Material's open animation (about 150 ms) plus the
// staggered reveal of the steps and the outcome (the last starts at 0.8 s and runs 0.35 s). Starting it earlier
// ate into the time the player has to read.
export const NOTICE_ENTRY_MS = 1300;

export interface ResolutionNoticeDialogData {
  content: ResolutionNoticeContent;
  // The public state: names, Generals, force and HP are read from it.
  state: GameState;
}

// The force the popup is themed in (openForceDialog): the seat that caused the resolution.
export function noticeForce(content: ResolutionNoticeContent, state: GameState): Force {
  const seatId = content.source.kind === 'skill' ? content.source.seatId : content.seatIds[0];
  return seatForce(state.seats.find((s) => s.id === seatId));
}

// A Resolution Notice, laid out like the Compete and Judgment popups: the source (a card, or a General's
// skill), the seats involved side by side, what happened step by step, the cards that matter, then the
// outcome, with the countdown to closing itself at the foot. Informational: it asks nothing of the player.
// Everything on it comes from the content the registry described and the public state; its frame is the
// source seat's force (openForceDialog).
@Component({
  selector: 'app-resolution-notice-dialog',
  imports: [MatDialogModule, CardArt, PlayingCard, SeatPortrait, HpIcons, TPipe],
  template: `
    <h2 mat-dialog-title>{{ 'notice.title' | t }}</h2>
      <mat-dialog-content class="body" [class.has-cards]="data.content.cards.length > 0">
      <section class="source">
        @if (sourceArt(); as art) {
          <app-card-art [cropped]="art.cropped" [skin]="!art.cropped" [id]="art.id" [label]="sourceTitle()" size="small" />
        }
        <div class="words">
          <div class="who">{{ sourceTitle() }}</div>
        </div>
      </section>

      @if (seatCards().length) {
        <section class="seat-cards rise">
          @for (item of seatCards(); track item.id) {
            <div class="seat-card" [attr.data-force]="item.force">
              @if (item.card; as card) {
                <app-playing-card [card]="card" size="small" />
              } @else {
                <img class="card-back" [src]="cardBackUrl" alt="" />
              }
              <span class="name">{{ item.name }}</span>
              @if (item.generalNames) {
                <span class="generals">{{ item.generalNames }}</span>
              }
            </div>
          }
        </section>
      } @else {
        <section class="actors">
          @for (actor of actors(); track actor.id) {
            <div class="side" [attr.data-force]="actor.force">
              <app-seat-portrait [generals]="actor.generals" [seat]="actor.seat" [oneGeneral]="oneGeneral" />
              <span class="name">{{ actor.name }}</span>
            </div>
          }
        </section>
      }

      @if (steps().length) {
        <ul class="steps rise">
          @for (step of steps(); track $index) {
            <li>{{ step }}</li>
          }
        </ul>
      }
      @if (data.content.cards.length) {
        <div class="cards rise">
          @for (c of data.content.cards; track $index) {
            <figure class="notice-card">
              @if (c.card; as card) {
                <app-playing-card [card]="card" size="small" />
                <figcaption>{{ cardCaption(card) }}</figcaption>
              } @else {
                <img class="card-back" [src]="cardBackUrl" alt="" />
              }
            </figure>
          }
        </div>
      }

      <section class="outcome later" [attr.data-tone]="data.content.outcome.tone">
        <span class="symbol" aria-hidden="true">{{ data.content.outcome.symbol }}</span>
        <div class="words">
          <span class="label headline">{{ headline() }}</span>
          <p class="text">{{ text() }}</p>
        </div>
        @if (hp(); as hp) {
          <div class="hp">
            <span>{{ hp.name }}</span>
            <app-hp-icons [hp]="hp.current" [max]="hp.max" [size]="16" />
          </div>
        }
      </section>
    </mat-dialog-content>
    <div class="timer" role="timer" [attr.aria-label]="'countdown.aria' | t: { n: seconds() }">
      <span class="seconds">{{ seconds() }}s</span>
      <span class="bar"><span class="fill" [class.running]="running()" [style.animation-duration.s]="total"></span></span>
    </div>
  `,
  styles: `
    .body { display: flex; flex-direction: column; gap: 16px; --good: #1c8a4b; }
    .source { display: flex; gap: 12px; align-items: center; padding: 12px; border-radius: 12px; background: color-mix(in srgb, var(--force) 12%, transparent); }
    .who { font: var(--mat-sys-title-medium); color: var(--force-text); }
    .actors { display: flex; align-items: center; justify-content: center; gap: 12px; flex-wrap: wrap; }
    .side { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 12px 14px; min-width: 0; border-radius: 14px; border: 2px solid transparent; background: var(--mat-sys-surface-container-low); }
    .side[data-force='Wei'] { --force: var(--force-wei); --force-text: var(--force-wei); }
    .side[data-force='Shu'] { --force: var(--force-shu); --force-text: var(--force-shu); }
    .side[data-force='Wu'] { --force: var(--force-wu); --force-text: var(--force-wu); }
    .side[data-force='Qun'] { --force: var(--force-qun); --force-text: var(--force-qun); }
    .side[data-force='God'] { --force: var(--force-god); --force-text: var(--force-god-text); }
    .side[data-force='Ambitionist'] { --force: var(--force-ambitionist); --force-text: var(--force-ambitionist); }
    .name { font: var(--mat-sys-title-small); color: var(--force-text, inherit); max-width: 140px; overflow-wrap: anywhere; text-align: center; }
    .seat-cards { display: flex; flex-wrap: wrap; justify-content: center; gap: 14px; }
    .seat-card { --force-text: var(--mat-sys-on-surface-variant); display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; max-width: 110px; text-align: center; }
    .seat-card[data-force='Wei'] { --force-text: var(--force-wei); }
    .seat-card[data-force='Shu'] { --force-text: var(--force-shu); }
    .seat-card[data-force='Wu'] { --force-text: var(--force-wu); }
    .seat-card[data-force='Qun'] { --force-text: var(--force-qun); }
    .seat-card[data-force='God'] { --force-text: var(--force-god-text); }
    .seat-card[data-force='Ambitionist'] { --force-text: var(--force-ambitionist); }
    .seat-card > .name { font: var(--mat-sys-title-small); font-weight: 700; color: inherit; overflow-wrap: anywhere; }
    .seat-card > .generals { font: var(--mat-sys-label-large); color: var(--force-text); line-height: 1.2; overflow-wrap: anywhere; }
    .steps { margin: 0; padding-left: 20px; font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); }
    .cards { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
    .notice-card { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 2px; }
    .notice-card figcaption { font: var(--mat-sys-label-medium); text-align: center; white-space: nowrap; }
    .card-back { width: 44px; height: 60px; object-fit: cover; border-radius: 6px; }
    .outcome { --tone: var(--force); display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: 12px; border-left: 4px solid var(--tone); background: color-mix(in srgb, var(--tone) 10%, transparent); }
    .outcome[data-tone='good'] { --tone: var(--good); }
    .outcome[data-tone='bad'] { --tone: var(--mat-sys-error); }
    .symbol { flex: none; width: 36px; height: 36px; display: grid; place-items: center; border-radius: 50%; background: var(--tone); color: #fff; font-weight: 700; }
    .outcome .words { min-width: 0; }
    .outcome .label { font: var(--mat-sys-label-large); color: var(--tone); }
    .outcome .text { margin: 2px 0 0; font: var(--mat-sys-body-large); }
    .hp { margin-left: auto; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; font: var(--mat-sys-label-medium); color: var(--mat-sys-on-surface-variant); white-space: nowrap; }
    .rise { animation: rise 0.35s 0.3s both; }
    .later { animation: rise 0.35s 0.8s both; }
    @keyframes rise { from { opacity: 0; transform: translateY(8px); } }
    .timer { display: flex; align-items: center; gap: 8px; padding: 8px 24px 16px; font: var(--mat-sys-label-large); color: var(--force-text); }
    /* Phone board: a short stack. Blaze drops the seat portraits when the cards already say who showed what.
       Harvest keeps one line under each card (the name) and lets the cards wrap. */
    :host-context([data-layout='compact']) .body { gap: 6px; }
    :host-context([data-layout='compact']) .source { padding: 4px 8px; gap: 8px; }
    :host-context([data-layout='compact']) .source app-card-art { display: none; }
    :host-context([data-layout='compact']) .has-cards .actors { display: none; }
    :host-context([data-layout='compact']) .side { padding: 6px 8px; gap: 4px; }
    :host-context([data-layout='compact']) .seat-cards { gap: 8px; }
    :host-context([data-layout='compact']) .seat-card { max-width: 84px; gap: 2px; }
    :host-context([data-layout='compact']) .seat-card > .generals {
      display: -webkit-box; -webkit-line-clamp: 1; line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden;
    }
    :host-context([data-layout='compact']) .steps { margin: 0; }
    :host-context([data-layout='compact']) .outcome { padding: 8px; gap: 8px; }
    :host-context([data-layout='compact']) .outcome .text { font: var(--mat-sys-body-medium); }
    :host-context([data-layout='compact']) .symbol { width: 28px; height: 28px; }
    :host-context([data-layout='compact']) .timer { padding: 4px 12px 8px; }
    .seconds { min-width: 3ch; font-variant-numeric: tabular-nums; }
    .bar { flex: 1; height: 6px; border-radius: 3px; background: var(--mat-sys-surface-container-highest); overflow: hidden; }
    /* The bar drains over the whole countdown in one linear run, so it empties at the moment the popup closes. */
    .fill { display: block; width: 100%; height: 100%; background: var(--force); transform-origin: left; animation: drain linear forwards paused; }
    .fill.running { animation-play-state: running; }
    @keyframes drain { to { transform: scaleX(0); } }
    @media (prefers-reduced-motion: reduce) { .rise, .later { animation: none; } }
  `,
})
export class ResolutionNoticeDialog {
  protected readonly data = inject<ResolutionNoticeDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<ResolutionNoticeDialog>>(MatDialogRef);
  private readonly i18n = inject(I18n);
  protected readonly cardBackUrl = CARD_BACK_ART_URL;
  protected readonly total = this.data.content.seconds ?? NOTICE_SECONDS;
  protected readonly seconds = signal(this.total);
  // The popup has finished appearing: the label counts down and the bar drains together.
  protected readonly running = signal(false);

  constructor() {
    let interval: ReturnType<typeof setInterval> | undefined;
    let closer: ReturnType<typeof setTimeout> | undefined;
    const start = setTimeout(() => {
      this.running.set(true);
      interval = setInterval(() => this.seconds.update((s) => Math.max(0, s - 1)), 1000);
      closer = setTimeout(() => this.dialogRef.close(), this.total * 1000);
    }, NOTICE_ENTRY_MS);
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(start);
      clearTimeout(closer);
      clearInterval(interval);
    });
  }

  // A param named `…Seat` holds a seat id, one named `card` or `…Card` a card id and `skill` a skill id: each is shown by name.
  private line(t: NoticeText): string {
    const tr = this.i18n.translator;
    const params = Object.fromEntries(
      Object.entries(t.params ?? {}).map(([name, value]) => [
        name,
        /Seat$/.test(name)
          ? seatName(this.data.state.players, String(value), tr)
          : name === 'card' || /Card$/.test(name)
            ? cardIdDisplayName(String(value), tr)
            : name === 'skill'
              ? abilityDisplayName(String(value), tr)
              : value,
      ])
    );
    return tr(t.key as MessageKey, params);
  }

  protected readonly headline = computed(() => this.line(this.data.content.outcome.headline));
  protected readonly text = computed(() => this.line(this.data.content.outcome.text));
  protected readonly steps = computed(() => this.data.content.steps.map((s) => this.line(s)));

  protected cardCaption(card: CardInstance): string {
    const tr = this.i18n.translator;
    return `${cardIdDisplayName(card.definitionId, tr)} (${cardFaceLabel(card)})`;
  }

  private readonly sourceGeneral = computed(() => {
    const source = this.data.content.source;
    if (source.kind !== 'skill') return null;
    const id = this.data.state.seats.find((s) => s.id === source.seatId)?.generals?.main.generalDefinitionId;
    return id && id !== 'hidden' ? id : null;
  });

  protected readonly sourceTitle = computed(() => {
    const source = this.data.content.source;
    const tr = this.i18n.translator;
    if (source.kind === 'card') return cardIdDisplayName(source.id, tr);
    const general = this.sourceGeneral();
    return general ? `${generalDisplayName(general, tr)} · ${abilityDisplayName(source.id, tr)}` : abilityDisplayName(source.id, tr);
  });

  // A card's art, or the skill owner's General skin.
  protected readonly sourceArt = computed<{ id: string; cropped: boolean } | null>(() => {
    const source = this.data.content.source;
    if (source.kind === 'card') return { id: source.id, cropped: true };
    const general = this.sourceGeneral();
    if (!general) return null;
    // The picture follows the seat's form (Hulao Gate); the title above keeps the General's own id.
    const seat = this.data.state.seats.find((s) => s.id === source.seatId);
    return { id: seat ? seatPortraitGeneralId(seat, general) : general, cropped: false };
  });

  // A card per seat, with the seat's name and its Generals that are face up, in the force's colour (as in the target picker).
  protected readonly seatCards = computed(() =>
    (this.data.content.seatCards ?? []).map(({ seatId, card }) => {
      const seat = this.data.state.seats.find((s) => s.id === seatId);
      const tr = this.i18n.translator;
      const generalNames = seat?.generals ? generalInstances(seat.generals).filter((g) => g.revealed).map((g) => generalDisplayName(g.generalDefinitionId, tr)).join(' / ') : '';
      return { id: seatId, card, name: seatName(this.data.state.players, seatId, tr), generalNames, force: seatForce(seat) };
    })
  );

  // An Identity table deals one General per seat (read off the state, not decided here).
  protected readonly oneGeneral = isIdentityState(this.data.state);

  protected readonly actors = computed(() =>
    this.data.content.seatIds.map((id) => {
      const seat = this.data.state.seats.find((s) => s.id === id);
      return { id, name: seatName(this.data.state.players, id, this.i18n.translator), seat: seat ?? null, generals: seat?.generals ?? null, force: seatForce(seat) };
    })
  );

  protected readonly hp = computed(() => {
    const change = this.data.content.outcome.hp;
    const seat = change ? this.data.state.seats.find((s) => s.id === change.seatId) : undefined;
    if (!change || !seat) return null;
    return { name: seatName(this.data.state.players, change.seatId, this.i18n.translator), current: seat.combinedHp, max: seat.maxCombinedHp };
  });
}
