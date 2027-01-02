import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { BOT_NAME_PREFIX } from 'protocol';
import { CardInstance, GeneralInstance, Seat, generalSlots } from 'engine';
import { AMBITIONIST_ICON_URL, equipSlotOf, generalFaceUrl, generalSkinUrl, HIDDEN_GENERAL_ART_URL, hpIconUrls } from 'content';
import { ArtSets } from '../../art-sets.service';
import { cardIdDisplayName, seatForce } from '../../labels';
import { I18n } from '../../i18n/i18n.service';
import { TPipe } from '../../i18n/t.pipe';
import { TMsgPipe } from '../../i18n/msg';
import type { MessageKey } from '../../i18n/messages';
import type { SeatCue } from '../playback/seat-cues';
import { ShownDamage } from '../damage-effects';
import { SpriteEffect } from '../sprite-effect';
import { RoleBadge } from '../role-badge';
import { shownSlots, SLOT_ICONS, underCountText } from '../equip-slots';
import { BigKingdomCrown } from '../big-kingdom-crown';
import { BarredMark, barredText } from '../barred-mark';
import { SiegeMark } from '../siege-mark';
import { LordBadge } from '../lord-badge';
import { seatPortraitGeneralId } from '../lubu-form';
import { TutorialAnchor } from '../../tutorial/tutorial-anchor';
import { anchor } from '../../tutorial/anchors';

// The HP ramp has this many icons (hpIconUrls in content).
const MAX_HP_ICONS = 8;
// Face crops are at most this many px square (spec 3g). Larger on screen uses the portrait instead of upscaling.
export const FACE_CROP_MAX_PX = 126;
// Name row, stats, equipment and gaps below the General pictures (phone-seat-tile layout).
export const PHONE_TILE_CHROME_PX = 66;

// `generals`: how many General pictures share the width (one on an Identity seat).
export function generalArtFitsFaceCrop(tileWidth: number, tileHeight: number, devicePixelRatio: number, generals = 2): boolean {
  const halfW = Math.max((tileWidth - 12) / generals, 0);
  const generalsH = Math.max(tileHeight - PHONE_TILE_CHROME_PX, 0);
  return Math.max(halfW, generalsH) * devicePixelRatio <= FACE_CROP_MAX_PX;
}

// One seat on the phone board, laid out to be read at arm's length (spec, "The phone board"): the name with up to three
// Judgment boxes, both Generals, HP and hand count with the chained mark, and four Equipment boxes (five with a
// Treasure slot). Nothing in it is scaled down; a slim tile is narrower, not smaller. Every tile is one tap target that
// opens Seat Details.
@Component({
  selector: 'app-phone-seat-tile',
  imports: [NgTemplateOutlet, MatIconModule, SpriteEffect, RoleBadge, BarredMark, BigKingdomCrown, SiegeMark, LordBadge, TPipe, TMsgPipe, TutorialAnchor],
  template: `
    <ng-template #body>
      <div class="name-row">
        @if (seat().allegiance === 'ambitionist') {
          <img class="ambitionist-mark" [src]="ambitionistIcon" [alt]="'label.kingdom.Ambitionist' | t" />
        }
        @if (seat().generals?.main?.lord) {
          <app-lord-badge class="mark" [compact]="true" />
        }
        @if (bigKingdom()) {
          <app-big-kingdom-crown class="mark" />
        }
        @if (besieged()) {
          <app-siege-mark class="mark" />
        }
        <span class="name" [attr.title]="name()">{{ shownName() }}</span>
        @if (isBot()) {
          <mat-icon class="bot" [attr.aria-label]="'seat.computerAria' | t">smart_toy</mat-icon>
        }
        @if (isViewer()) {
          <span class="you">{{ 'seat.you' | t }}</span>
        }
        @if (seat().role; as role) {
          <app-role-badge class="role" [role]="role" />
        }
        <span class="judgment" [appTutorialAnchor]="anchor.judgmentArea(seat().id)" [attr.aria-label]="'seat.judgment' | t">
          @for (box of judgment(); track box.instanceId) {
            <span class="judgment-box filled" [attr.title]="'seat.judgmentTitle' | t: { card: cardName(box) }"></span>
          }
        </span>
      </div>
      <div class="generals" [appTutorialAnchor]="anchor.generalInfo(seat().id)">
        @for (g of generals(); track g.slot) {
          <span class="general" [attr.data-slot]="g.slot" [class.own-hidden]="g.ownHidden" [class.portrait]="g.portrait">
            <img [src]="g.url" alt="" (error)="faceFailed(g.face)" />
            @for (badge of g.badges; track badge) {
              <span class="badge">{{ badge | t }}</span>
            }
          </span>
        }
        @if (acrossBadges().length) {
          <span class="badges-across">
            @for (badge of acrossBadges(); track badge.key) {
              <span class="badge" [class.red]="badge.red">{{ badge.key | t }}</span>
            }
          </span>
        }
        @for (fx of shownDamage(); track fx.id) {
          <app-sprite-effect class="damage-fx" [image]="fx.image" />
        }
      </div>
      <div class="stats" [appTutorialAnchor]="anchor.hp(seat().id)">
        @if (slim()) {
          <span class="hp" [attr.aria-label]="'seat.hp' | t: { hp: seat().combinedHp, max: seat().maxCombinedHp }"><mat-icon aria-hidden="true">favorite</mat-icon>{{ seat().combinedHp }}/{{ seat().maxCombinedHp }}</span>
        } @else {
          <span class="hp" role="img" [attr.aria-label]="'seat.hp' | t: { hp: seat().combinedHp, max: seat().maxCombinedHp }">
            @for (icon of hpIcons(); track $index) {
              <img class="hp-icon" [class.lost]="icon.lost" [src]="icon.url" alt="" />
            }
            @if (seat().maxCombinedHp > maxHpIcons) {
              <span class="hp-numbers">{{ seat().combinedHp }}/{{ seat().maxCombinedHp }}</span>
            }
          </span>
        }
        <span class="hand" [attr.aria-label]="'seat.handAria' | t: { n: handCount() }">@for (colour of barredColours(); track colour) {<app-barred-mark [colour]="colour" />} @empty {<mat-icon aria-hidden="true">style</mat-icon>}{{ handCount() }}</span>
        @if (seat().chained) {
          <mat-icon class="chain-mark" [appTutorialAnchor]="anchor.chainBadge(seat().id)" role="img" [attr.aria-label]="'seat.chained' | t">link</mat-icon>
        }
      </div>
      <div class="equipment" [class.with-treasure]="!!seat().underTreasure" [appTutorialAnchor]="anchor.equipment(seat().id)" [attr.aria-label]="'seat.equipment' | t">
        @for (s of slots(); track s.slot) {
          <span
            class="equip-box filled"
            [attr.data-slot]="s.slot"
            [style.grid-column]="s.column"
            [attr.title]="'seat.slotTitle' | t: { slot: s.label, card: cardName(s.card) }"
          >
            <mat-icon aria-hidden="true">{{ s.icon }}</mat-icon>
            <!-- How many cards lie under a Treasure; the wearer opens them from Seat Details. -->
            @if (s.slot === 'treasure' && underCount() > 0) {
              <span class="under-count" role="img" [attr.aria-label]="underCountLabel()" [attr.title]="underCountLabel()">{{ underCount() }}</span>
            }
          </span>
        }
      </div>
      @if (seat().eliminated) {
        <span class="stamp">{{ 'seat.eliminated' | t }}</span>
      } @else if (seat().retreat) {
        <span class="stamp retreat-stamp" role="status" [attr.aria-label]="'seat.retreatAria' | t">{{ 'seat.retreat' | t }} <small class="retreat-turns">{{ retreatTurns() }}</small></span>
      } @else if (lured() && !showDying()) {
        <span class="stamp" role="status">{{ 'seat.luredAway' | t }}</span>
      }
      @if (cue(); as c) {
        @if (c.floatText) {
          <span class="float" [class.up]="c.impact === 'heal'" aria-hidden="true">{{ c.floatText }}</span>
        }
        @if (c.callout; as callout) {
          <span class="callout {{ callout.tone }}" role="status">{{ callout.text | tm }}</span>
        }
      }
    </ng-template>
    <button type="button" class="tile" [appTutorialAnchor]="anchor.seat(seat().id)" [class]="tileClasses()" [attr.data-force]="force()" [attr.aria-label]="name()" [attr.aria-description]="barredNote()" (click)="opened.emit()">
      <ng-container [ngTemplateOutlet]="body" />
    </button>
  `,
  styles: `
    :host { display: block; height: 100%; min-width: 0; }
    .tile {
      position: relative; box-sizing: border-box; width: 100%; height: 100%; padding: 0; margin: 0;
      display: flex; flex-direction: column; gap: 2px; overflow: hidden; text-align: left; cursor: pointer;
      font: inherit; font-size: 14px; line-height: 1.2; color: #2b2520;
      background: #fbf7ec; border: 1px solid #b9a37a; border-radius: 7px;
    }
    .tile.turn-owner { border: 2px solid #e0a92e; box-shadow: 0 0 0 2px rgb(224 169 46 / 0.35); }
    .tile.responding { outline: 2px dashed var(--force, #e0a92e); outline-offset: -4px; }
    .tile.dimmed { opacity: 0.55; }
    /* Lured away: everything but its stamp steps back. */
    .lured > :not(.stamp, .float, .callout, .badges-across) { opacity: 0.45; }
    .tile.eliminated, .tile.retreating { filter: grayscale(1); }
    .tile.hit { animation: hit 0.4s; }
    @keyframes hit { 30% { transform: translateX(-3px); } 60% { transform: translateX(3px); } }
    .name-row {
      display: flex; align-items: center; gap: 4px; min-height: 20px; padding: 1px 5px;
      background: var(--force, #6b6058); color: #fff; font-weight: 700;
    }
    .name { flex: 1 1 auto; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .you { flex: none; font-size: 12px; font-weight: 500; }
    .role { flex: 0 0 auto; }
    .ambitionist-mark { flex: none; width: 14px; height: 14px; }
    .bot { flex: none; width: 16px; height: 16px; font-size: 16px; }
    /* On the name row, which is the Kingdom's colour. */
    .mark { flex: none; width: 16px; height: 16px; }
    .judgment { flex: none; display: inline-flex; gap: 2px; }
    .judgment-box { width: 12px; height: 16px; border: 1px solid rgb(255 255 255 / 0.8); border-radius: 3px; box-sizing: border-box; background: #e9d49a; }
    .generals { position: relative; flex: 1 1 auto; min-height: 0; display: flex; gap: 2px; padding: 0 5px; }
    .general { position: relative; flex: 1 1 0; min-width: 0; border-radius: 4px; overflow: hidden; background: var(--force, #6b6058); }
    .general img { width: 100%; height: 100%; object-fit: cover; object-position: center; display: block; }
    .general.portrait img { object-position: top; }
    .general.own-hidden img { opacity: 0.6; }
    .damage-fx { position: absolute; inset: 0; pointer-events: none; }
    .stats { display: flex; align-items: center; gap: 6px; padding: 0 5px; white-space: nowrap; font-weight: 500; }
    .hp { display: inline-flex; align-items: center; color: #b23a2e; }
    .hp mat-icon { width: 14px; height: 14px; font-size: 14px; }
    .hp-icon { width: 9px; height: 12px; margin-right: 1px; }
    .hp-icon.lost { filter: brightness(0.35) saturate(0); }
    .hp-numbers { margin-left: 3px; }
    .slim .stats { gap: 4px; padding: 0 3px; }
    .slim .name-row { padding: 1px 3px; }
    .hand { display: inline-flex; align-items: center; }
    .hand mat-icon { width: 14px; height: 14px; font-size: 14px; }
    .hand app-barred-mark { width: 14px; height: 14px; border-width: 1px; }
    .chain-mark { margin-left: auto; width: 16px; height: 16px; font-size: 16px; color: #4a443d; }
    /* One column per slot, four or five; the row keeps its height when no slot holds a card. */
    .equipment { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px; min-height: 18px; padding: 0 5px 4px; box-sizing: content-box; }
    .equipment.with-treasure { grid-template-columns: repeat(5, 1fr); }
    .equip-box {
      min-width: 0; height: 18px; display: flex; align-items: center; justify-content: center;
      border: 1px solid #b9a37a; border-radius: 3px; box-sizing: border-box; background: #efe7d4; color: #2b2520;
    }
    .equip-box mat-icon { width: 14px; height: 14px; font-size: 14px; }
    .under-count { font-size: 12px; font-weight: 700; line-height: 1; }
    /* A slim tile's box has room for one of the two: the number. */
    .slim .equip-box:has(.under-count) mat-icon { display: none; }
    .stamp {
      position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%) rotate(-12deg);
      padding: 0 6px; border: 2px solid #b23a2e; border-radius: 6px; background: rgb(251 247 236 / 0.9);
      color: #b23a2e; font-size: 13px; font-weight: 700; white-space: nowrap;
    }
    .retreat-turns { display: block; font-size: 12px; font-weight: 500; text-align: center; }
    .badge {
      display: block; padding: 1px 3px; border-radius: 4px; text-align: center; overflow-wrap: anywhere;
      background: rgb(43 37 32 / 0.9); color: #fbf7ec; font-size: 12px; font-weight: 500; line-height: 1.1;
    }
    .general .badge { position: absolute; left: 2px; right: 2px; top: 2px; }
    .badge.red { background: #b23a2e; }
    .badges-across {
      position: absolute; left: 6px; right: 6px; top: 50%; transform: translateY(-50%); z-index: 1;
      display: flex; flex-direction: column; align-items: center; gap: 2px; pointer-events: none;
    }
    .float { position: absolute; left: 0; right: 0; top: 30%; text-align: center; font-size: 18px; font-weight: 700; color: #b23a2e; pointer-events: none; }
    .float.up { color: #2e7d4f; }
    .callout {
      position: absolute; left: 4px; right: 4px; bottom: 26px; padding: 2px 4px; border-radius: 6px;
      background: rgb(43 37 32 / 0.9); color: #fbf7ec; font-size: 12px; text-align: center;
    }
  `,
})
export class PhoneSeatTile {
  protected readonly anchor = anchor;
  readonly seat = input.required<Seat>();
  readonly name = input.required<string>();
  readonly handCount = input.required<number>();
  readonly isTurnOwner = input(false);
  readonly isResponding = input(false);
  readonly isViewer = input(false);
  readonly isBot = input(false);
  readonly bigKingdom = input(false);
  readonly besieged = input(false);
  readonly barredColours = input<readonly ('red' | 'black')[]>([]);
  protected readonly barredNote = computed(() => this.barredColours().map((colour) => this.i18n.t(barredText(colour))).join('. ') || null);
  // As SeatTile: away from the table until the end of the turn (Lure Tiger).
  readonly away = input(false);
  protected readonly lured = computed(() => this.away() && !this.seat().eliminated);
  readonly equipment = input<CardInstance[]>([]);
  readonly judgment = input<CardInstance[]>([]);
  // How many cards lie under the seat's Treasure.
  readonly underCount = input(0);
  protected readonly underCountLabel = computed(() => underCountText(this.underCount(), this.equipment(), this.i18n.translator));
  // As SeatTile: whether the seat is dying, when the parent knows; null: judged by its HP.
  readonly dying = input<boolean | null>(null);
  readonly cue = input<SeatCue | null>(null);
  readonly damageEffect = input<ShownDamage | null>(null);
  readonly dimmed = input(false);
  readonly slim = input(false);
  // The tile's box on the board, for choosing face crop versus full portrait (spec 3g).
  readonly tileWidth = input(100);
  readonly tileHeight = input(100);
  // A tap on the tile (any seat, the viewer's included): Seat Details.
  readonly opened = output<void>();

  private readonly i18n = inject(I18n);
  private readonly artSets = inject(ArtSets);
  protected readonly ambitionistIcon = AMBITIONIST_ICON_URL;
  // A bot is marked by the robot icon, so the "[Bot] " text is dropped from its name; any other name stays as it is.
  protected readonly shownName = computed(() => {
    const name = this.name();
    return this.isBot() && name.startsWith(BOT_NAME_PREFIX) ? name.slice(BOT_NAME_PREFIX.length) : name;
  });
  protected readonly force = computed(() => seatForce(this.seat()));
  protected readonly showDying = computed(() => !this.seat().eliminated && !this.seat().retreat && (this.dying() ?? this.seat().combinedHp <= 0));
  // A retreating seat's turns still to skip (Hulao Gate), under the Retreat stamp.
  protected readonly retreatTurns = computed(() => {
    const n = this.seat().retreat?.turnsLeft ?? 0;
    return this.i18n.t(n === 1 ? 'seat.retreatTurns.one' : 'seat.retreatTurns.other', { n });
  });
  protected readonly shownDamage = computed(() => {
    const fx = this.damageEffect();
    return fx ? [fx] : [];
  });
  protected readonly tileClasses = computed(() => {
    const cue = this.cue();
    return {
      tile: true,
      slim: this.slim(),
      'turn-owner': this.isTurnOwner(),
      responding: this.isResponding(),
      eliminated: this.seat().eliminated,
      retreating: !!this.seat().retreat,
      lured: this.lured(),
      dying: this.showDying(),
      dimmed: this.dimmed(),
      hit: cue?.impact === 'hit',
      heal: cue?.impact === 'heal',
    };
  });
  protected readonly maxHpIcons = MAX_HP_ICONS;
  // One ramp icon per point of maximum HP (up to the ramp's 8): held points as they are, lost ones dark (spec 3b).
  protected readonly hpIcons = computed(() => {
    const { combinedHp, maxCombinedHp } = this.seat();
    return hpIconUrls(maxCombinedHp).map((url, i) => ({ url, lost: i >= combinedHp }));
  });
  // Only the slots that hold a card, each in its own fixed column so a lone mount does not slide to the left.
  protected readonly slots = computed(() =>
    shownSlots(this.seat()).flatMap((slot, i) => {
      const card = this.equipment().find((c) => equipSlotOf(c.definitionId) === slot);
      return card ? [{ slot, column: i + 1, label: this.i18n.t(SLOT_ICONS[slot].label), icon: SLOT_ICONS[slot].icon, card }] : [];
    })
  );
  protected readonly generals = computed(() => {
    const generals = this.seat().generals;
    if (!generals) return [];
    const slots = generalSlots(generals);
    const useFace = this.isViewer() || this.slim() || generalArtFitsFaceCrop(this.tileWidth(), this.tileHeight(), this.pixelRatio(), slots.length);
    return slots.map((slot) => this.general(slot, generals[slot]!, useFace));
  });

  // A badge about the whole seat lies across both Generals (spec): Face Down, No Skills for the seat, Dying.
  protected readonly acrossBadges = computed(() => {
    const seat = this.seat();
    const badges: { key: MessageKey; red: boolean }[] = [];
    if (seat.faceDown) badges.push({ key: 'seat.faceDown', red: false });
    if (seat.silenced) badges.push({ key: 'seat.noSkills', red: false });
    if (this.showDying()) badges.push({ key: 'seat.dying', red: true });
    return badges;
  });

  private general(slot: 'main' | 'deputy', general: GeneralInstance, useFace: boolean) {
    const seat = this.seat();
    const hidden = general.generalDefinitionId === 'hidden';
    // A badge about one General lies on that General: No Skills for it alone, and Form on the one that changed.
    const badges: MessageKey[] = [];
    if (!seat.silenced && seat.silencedSlots?.includes(slot)) badges.push('seat.noSkills');
    if (seat.forms?.chosen && seat.forms.slot === slot) badges.push('phone.badge.form');
    return { slot, ...this.art(general.generalDefinitionId, useFace), ownHidden: !hidden && !general.revealed, badges };
  }

  // The face crop when the tile is small enough (spec 3g), else the portrait; the hidden art for a hidden General.
  private readonly failedFaces = signal<ReadonlySet<string>>(new Set());

  private pixelRatio(): number {
    return typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  }

  private art(id: string, useFace: boolean): { url: string | null; face: string | null; portrait: boolean } {
    if (id === 'hidden') return { url: HIDDEN_GENERAL_ART_URL, face: null, portrait: false };
    const choice = this.artSets.choice();
    const portraitId = seatPortraitGeneralId(this.seat(), id);
    if (useFace) {
      const face = generalFaceUrl(portraitId, choice);
      if (face && !this.failedFaces().has(face)) return { url: face, face, portrait: false };
    }
    return { url: generalSkinUrl(portraitId, choice), face: null, portrait: true };
  }

  protected faceFailed(face: string | null): void {
    if (face) this.failedFaces.update((failed) => new Set(failed).add(face));
  }

  protected cardName(card: CardInstance): string {
    return cardIdDisplayName(card.definitionId, this.i18n.translator);
  }
}
