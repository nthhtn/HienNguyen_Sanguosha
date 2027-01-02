import { Component, computed, inject, input, output } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Action, CardInstance, Seat } from 'engine';
import { abilityName, AMBITIONIST_ICON_URL, CHAIN_LEFT_URL, CHAIN_RIGHT_URL, equipSlotOf, generalDisplayData, hpIconUrls, kingdomBannerUrl, playerSkillLines, type SkillNote } from 'content';
import { cardIdDisplayName, seatForce, seatKingdomLabel } from '../labels';
import { TutorialAnchor } from '../tutorial/tutorial-anchor';
import { anchor } from '../tutorial/anchors';
import { SeatAvatar } from './seat-avatar';
import { RoleBadge } from './role-badge';
import { shownSlots, SLOT_ICONS, underCountText } from './equip-slots';
import { BigKingdomCrown } from './big-kingdom-crown';
import { BarredMark, barredText } from './barred-mark';
import { SiegeMark } from './siege-mark';
import { LordBadge } from './lord-badge';
import { AvatarSkill } from './avatar-skills';
import { PlayingCard } from './playing-card';
import { CardInfoDialog, CardInfoDialogData } from './card-info-dialog';
import { I18n } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';
import { TMsgPipe } from '../i18n/msg';
import type { SeatCue } from './playback/seat-cues';
import { ShownDamage } from './damage-effects';
import { SpriteEffect } from './sprite-effect';

// One seat at the round table, compact enough to sit on the table's rim.
@Component({
  selector: 'app-seat-tile',
  imports: [SeatAvatar, RoleBadge, BarredMark, BigKingdomCrown, SiegeMark, LordBadge, PlayingCard, SpriteEffect, MatIconModule, TPipe, TMsgPipe, TutorialAnchor],
  template: `
    <div
      class="tile"
      [appTutorialAnchor]="anchor.seat(seat().id)"
      [class.turn-owner]="isTurnOwner()"
      [class.responding]="isResponding()"
      [class.eliminated]="seat().eliminated"
      [class.retreating]="!!seat().retreat"
      [class.lured]="lured()"
      [class.viewer]="isViewer()"
      [class.dying]="showDying()"
      [class.hit]="cue()?.impact === 'hit'"
      [class.heal]="cue()?.impact === 'heal'"
      [class.dimmed]="dimmed()"
      [class.has-banner]="bannerUrl()"
      [attr.data-force]="force()"
    >
      @if (bannerUrl(); as banner) {
        <img class="kingdom-banner" [src]="banner" alt="" />
      }
      @if (seat().allegiance === 'ambitionist') {
        <img class="ambitionist-icon" [src]="ambitionistIcon" [alt]="'label.kingdom.Ambitionist' | t" />
      }
      <div class="sections">
      <section class="panel general" [appTutorialAnchor]="anchor.generals(seat().id)" [attr.aria-label]="'seat.generalAria' | t">
        <!-- Chained (Chains): a chain hangs from each top corner of the holder, with a text badge below. -->
        @if (seat().chained) {
          <img class="chain chain-left" [src]="chainLeft" alt="" aria-hidden="true" />
          <img class="chain chain-right" [src]="chainRight" alt="" aria-hidden="true" />
        }
        <div class="header">
          <strong>{{ name() }}</strong>
          @if (isBot()) {
            <mat-icon class="bot-icon" [attr.aria-label]="'seat.computerAria' | t">smart_toy</mat-icon>
          }
          @if (isViewer()) {
            <span class="you">{{ 'seat.you' | t }}</span>
          }
          <!-- Only a role the view carries: your own, the Lord's, a dead seat's (Identity). -->
          @if (seat().role; as role) {
            <app-role-badge class="role" [class.flip]="cue()?.roleReveal" [role]="role" />
          }
          <!-- A Kingdom Wars Lord, from his reveal on. -->
          @if (seat().generals?.main?.lord) {
            <app-lord-badge class="role" />
          }
        </div>
        <div class="generals" [appTutorialAnchor]="anchor.generalInfo(seat().id)" [class.face-down]="seat().faceDown" [class.flip]="cue()?.reveal">
          @if (seat().generals; as generals) {
            <app-seat-avatar [generals]="generals" [seat]="seat()" [skills]="skills()" [gainedSkills]="seat().gainedSkills ?? []" [skillNotes]="skillNotes()" (useSkill)="useSkill.emit($event)" />
          } @else {
            <span class="choosing">{{ 'seat.choosing' | t }}</span>
          }
          @if (seat().faceDown) {
            <span class="face-down-badge">{{ 'seat.faceDown' | t }}</span>
          }
          <!-- The picture of the last hit, over the Generals, fading out over a few seconds whatever playback does next. -->
          @for (fx of shownDamage(); track fx.id) {
            <app-sprite-effect class="damage-fx" [image]="fx.image" />
          }
        </div>
        @if (pile().length) {
          <div class="pile" [attr.aria-label]="'seat.underGeneral' | t">
            @for (card of pile(); track card.instanceId) {
              <app-playing-card size="small" [card]="card" />
            }
          </div>
        }
        @if (stash().length) {
          <div class="pile" [attr.aria-label]="'seat.farms' | t">
            @for (card of stash(); track card.instanceId) {
              <app-playing-card size="small" [card]="card" />
            }
          </div>
        }
        @if (seat().chained) {
          <!-- Fire or thunder damage to this seat passes along the chain. -->
          <span class="chain-badge" [appTutorialAnchor]="anchor.chainBadge(seat().id)" [attr.title]="'seat.chainedTitle' | t">{{ 'seat.chained' | t }}</span>
        }
        @if (formName(); as form) {
          <span class="form-badge">{{ 'seat.form' | t: { form: form } }}</span>
        }
        <!-- A skill the player holds, whatever becomes of the Generals (Bold Resolve). -->
        @for (skill of playerSkills(); track skill.name) {
          <button type="button" class="player-skill" [attr.aria-label]="'ui.info' | t: { name: skill.name }" [attr.title]="('seat.playerSkills' | t) + ': ' + skill.text" (click)="openDetails.emit(seat().id)">{{ skill.name }}</button>
        }
        @if (seat().silenced) {
          <span class="silenced-badge">{{ 'seat.noSkills' | t }}</span>
        } @else {
          <!-- One General lost its skills (Kingdom Wars Sorrow). -->
          @for (slot of seat().silencedSlots ?? []; track slot) {
            <span class="silenced-badge">{{ (slot === 'main' ? 'seat.noSkillsMain' : 'seat.noSkillsDeputy') | t }}</span>
          }
        }
        <div class="stats" [appTutorialAnchor]="anchor.hp(seat().id)">
          <span class="kingdom-name">
            <span class="kingdom-box">
              <span class="kingdom kingdom-{{ seat().allegiance === 'ambitionist' ? 'Ambitionist' : seat().kingdom }}">{{ kingdomName(seat()) }}</span>
              @if (besieged()) {
                <app-siege-mark />
              }
            </span>
            @if (bigKingdom()) {
              <app-big-kingdom-crown />
            }
          </span>
          @if (hpIcons().length) {
            <span class="hp-icons">
              @for (src of hpIcons(); track src) {
                <img class="hp-icon" [src]="src" alt="" />
              }
            </span>
          }
          <span>{{ 'seat.hp' | t: { hp: seat().combinedHp, max: seat().maxCombinedHp } }}</span>
          <span class="hand-count" role="img" [attr.title]="'seat.handTitle' | t" [attr.aria-label]="handLabel()">
            <!-- The mark takes the icon's place, so the stats row does not wrap when a colour is barred. -->
            @for (colour of barredColours(); track colour) {
              <app-barred-mark [colour]="colour" />
            } @empty {
              <mat-icon aria-hidden="true">style</mat-icon>
            }
            {{ handCount() }}
          </span>
        </div>
      </section>
        <section class="panel equipment" [appTutorialAnchor]="anchor.equipment(seat().id)" [attr.aria-label]="'seat.equipment' | t">
          <!-- Weapon, Armor on top; Defensive Mount, Offensive Mount below; a Treasure beside both rows. -->
          <div class="equip" [class.with-treasure]="!!seat().underTreasure">
            @for (s of slots(); track s.slot) {
              <div
                class="slot"
                [class.empty]="!s.card"
                [attr.data-slot]="s.slot"
                [attr.title]="s.card ? ('seat.slotTitle' | t: { slot: s.label, card: cardName(s.card.definitionId) }) : ('seat.slotEmpty' | t: { slot: s.label })"
              >
                @if (s.card; as card) {
                  <!-- Its rules text is in the Info popup. -->
                  <button type="button" class="slot-card" [attr.aria-label]="'ui.info' | t: { name: cardName(card.definitionId) }" (click)="openInfo(card)">
                    <app-playing-card size="small" [card]="card" />
                  </button>
                  <!-- How many cards lie under a Treasure: everyone sees the number, only its wearer can open them. -->
                  @if (s.slot === 'treasure' && underCount() > 0) {
                    @if (isViewer()) {
                      <button type="button" class="under-count" [attr.aria-label]="underCountLabel()" [attr.title]="underCountLabel()" (click)="openUnder.emit()">{{ underCount() }}</button>
                    } @else {
                      <span class="under-count" role="img" [attr.aria-label]="underCountLabel()" [attr.title]="underCountLabel()">{{ underCount() }}</span>
                    }
                  }
                } @else {
                  <mat-icon>{{ s.icon }}</mat-icon>
                }
              </div>
            }
          </div>
        </section>
        <section class="panel judgment-section" [appTutorialAnchor]="anchor.judgmentArea(seat().id)" [attr.aria-label]="'seat.judgment' | t">
          <div class="judgment" [attr.aria-label]="'seat.judgmentArea' | t">
            @for (card of judgment(); track card.instanceId) {
              @let countsAs = judgmentCountsAs()[card.instanceId];
              <div class="slot" [attr.title]="countsAs ? ('seat.judgmentTitleAs' | t: { card: cardName(card.definitionId), as: cardName(countsAs) }) : ('seat.judgmentTitle' | t: { card: cardName(card.definitionId) })">
                <button type="button" class="slot-card" [attr.aria-label]="'ui.info' | t: { name: cardName(card.definitionId) }" (click)="openInfo(card)">
                  <app-playing-card size="small" [card]="card" />
                </button>
                @if (countsAs) {
                  <span class="counts-as">{{ 'seat.countsAs' | t: { card: cardName(countsAs) } }}</span>
                }
              </div>
            } @empty {
              <div class="slot empty" [attr.title]="'seat.judgmentEmpty' | t"><mat-icon>balance</mat-icon></div>
            }
          </div>
        </section>
      </div>
      <!-- What the seat just did or took, while playback shows it. -->
      @if (cue(); as c) {
        @if (c.floatText) {
          <div class="float" [class.up]="c.impact === 'heal'" aria-hidden="true">{{ c.floatText }}</div>
        }
        @if (c.callout; as callout) {
          <div class="callout {{ callout.tone }}" role="status">{{ callout.text | tm }}</div>
        }
      }
      <!-- Status lines in the seat's force colour. -->
      @if (seat().eliminated) {
        <div class="status force-status" [attr.data-force]="force()">{{ 'seat.eliminated' | t }}</div>
      } @else if (seat().retreat) {
        <div class="status force-status retreat-status" role="status" [attr.data-force]="force()" [attr.aria-label]="'seat.retreatAria' | t">{{ 'seat.retreat' | t }} <small class="retreat-turns">{{ retreatTurns() }}</small></div>
      } @else if (showDying()) {
        <div class="status force-status dying" [attr.data-force]="force()">{{ 'seat.dying' | t }}</div>
      } @else if (lured()) {
        <div class="status force-status" role="status" [attr.data-force]="force()">{{ 'seat.luredAway' | t }}</div>
      } @else if (isResponding()) {
        <div class="status force-status" [attr.data-force]="force()">{{ 'seat.responding' | t }}</div>
      }
    </div>
  `,
  styles: `
    .tile {
      position: relative;
      box-sizing: border-box;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: center;
      background: #fffdf7;
      border: 2px solid var(--force);
      border-radius: 14px;
      padding: 8px 10px;
      box-shadow: 0 2px 6px rgb(0 0 0 / 25%);
      font-size: 1.1em;
      text-align: center;
    }
    /* The border and name are the seat's force colour (data-force, styles.scss);
       a hidden or force-less seat is yellow. */
    .header strong { color: var(--force-text); }
    /* Highlights add to the force colour rather than replacing it. */
    .tile.turn-owner { border-width: 4px; padding: 6px 8px; box-shadow: 0 0 0 4px color-mix(in srgb, var(--force) 40%, transparent), 0 2px 6px rgb(0 0 0 / 25%); }
    .tile.responding { box-shadow: 0 0 0 3px #fff, 0 0 0 6px rgb(230 81 0 / 70%); }
    /* Faded, but the status line keeps its force colour. */
    .tile.eliminated > :not(.status):not(.callout):not(.float), .tile.retreating > :not(.status):not(.callout):not(.float) { opacity: 0.45; filter: grayscale(1); }
    /* Lured away: faded, but in colour, as it is back next turn. */
    .tile.lured > :not(.status):not(.callout):not(.float) { opacity: 0.45; }
    /* The Eliminated line is stamped over the greyed tile. */
    .tile.eliminated .status, .tile.retreating .status, .tile.lured .status { position: absolute; left: 50%; top: 50%; margin: 0; padding: 0 12px; border: 3px solid currentColor; border-radius: 8px; background: rgb(255 255 255 / 88%); transform: translate(-50%, -50%) rotate(-12deg); pointer-events: none; z-index: 4; font-size: 1.3em; letter-spacing: 0.06em; text-transform: uppercase; animation: stamp 0.35s ease-out; }
    .retreat-turns { display: block; font-size: 0.55em; letter-spacing: 0; text-transform: none; text-align: center; }
    /* A seat outside the current resolution steps back. */
    .tile { transition: opacity 0.25s; }
    .tile.dimmed { opacity: 0.4; }
    /* Centred on the Generals; appears at once, then fades out, and the board removes it when the fade is done. */
    .damage-fx { position: absolute; left: 50%; top: 50%; max-width: 100%; max-height: 100%; transform: translate(-50%, -50%); pointer-events: none; z-index: 5; animation: damage-fade 3s ease-in forwards; }
    @keyframes damage-fade { from { opacity: 1; } to { opacity: 0; } }
    .tile.dying { animation: dying 1s infinite; }
    .tile.hit { animation: shake 0.45s; }
    .tile.hit::after, .tile.heal::after { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 3; animation: flash 0.6s forwards; }
    .tile.hit::after { background: rgb(229 57 53 / 55%); }
    .tile.heal { box-shadow: 0 0 14px 4px rgb(76 175 80 / 70%); }
    .tile.heal::after { background: rgb(76 175 80 / 45%); }
    .tile.hit .hp-icon:last-child { animation: pop 0.5s; }
    .tile.heal .hp-icon:last-child { animation: pop 0.5s; }
    .generals.flip { animation: flip 0.7s; }
    .role.flip { animation: flip 0.7s; }
    .float { position: absolute; left: 50%; top: 0; transform: translate(-50%, -50%); z-index: 6; pointer-events: none; font-weight: 700; font-size: 1.8em; color: #ff6b5e; text-shadow: 0 2px 4px rgb(0 0 0 / 60%); animation: float 0.9s ease-out forwards; }
    .float.up { color: #7fdc7f; }
    /* The viewer's tile sits in a clipped box (the board's .your-seat), so its cues stay inside the tile. */
    .tile.viewer .callout { bottom: auto; top: 4px; }
    .tile.viewer .float { top: 45%; animation-name: float-in; }
    @keyframes float-in { from { transform: translate(-50%, -50%); opacity: 1; } to { transform: translate(-50%, -120%); opacity: 0; } }
    .callout { position: absolute; left: 50%; bottom: calc(100% + 6px); transform: translateX(-50%); z-index: 7; padding: 2px 10px; border-radius: 10px; white-space: nowrap; font-weight: 700; background: #fff; color: #3b2f2a; box-shadow: 0 2px 6px rgb(0 0 0 / 35%); animation: bubble 0.25s ease-out; }
    .callout.red { background: #c62828; color: #fff; }
    .callout.pass { background: #e6e1e5; color: #555; }
    @keyframes shake { 0%, 100% { transform: translateX(0); } 20% { transform: translateX(-6px); } 40% { transform: translateX(5px); } 60% { transform: translateX(-3px); } 80% { transform: translateX(2px); } }
    @keyframes flash { from { opacity: 1; } to { opacity: 0; } }
    @keyframes dying { 0%, 100% { box-shadow: 0 0 0 2px #e53935; } 50% { box-shadow: 0 0 0 2px #e53935, 0 0 16px 6px #e53935; } }
    @keyframes pop { 0% { transform: scale(1); } 40% { transform: scale(2); } 100% { transform: scale(1); } }
    @keyframes flip { 0% { transform: rotateY(0); } 50% { transform: rotateY(90deg); } 100% { transform: rotateY(0); } }
    @keyframes float { from { transform: translate(-50%, -50%); opacity: 1; } to { transform: translate(-50%, -190%); opacity: 0; } }
    @keyframes bubble { from { transform: translateX(-50%) scale(0.6); opacity: 0; } to { transform: translateX(-50%) scale(1); opacity: 1; } }
    @keyframes stamp { from { transform: translate(-50%, -50%) rotate(-12deg) scale(2); opacity: 0; } to { transform: translate(-50%, -50%) rotate(-12deg) scale(1); opacity: 1; } }
    /* Reduced motion: the end state, no movement. */
    @media (prefers-reduced-motion: reduce) {
      .tile, .tile.hit, .tile.dying, .tile.eliminated .status, .generals.flip, .role.flip, .tile.hit .hp-icon:last-child, .tile.heal .hp-icon:last-child, .float, .tile.viewer .float, .callout { animation: none; transition: none; }
      .tile.hit::after, .tile.heal::after { display: none; }
      .tile.dying { box-shadow: 0 0 0 3px #e53935; }
      .float { opacity: 1; }
    }
    /* Marks an Ambitionist, over the tile's top left corner (inside it: the seat panels clip their edges). */
    .ambitionist-icon { position: absolute; top: 3px; left: 3px; height: 44px; width: auto; z-index: 1; pointer-events: none; filter: drop-shadow(0 1px 2px rgb(0 0 0 / 40%)); }
    /* The kingdom's banner, inside the tile along its left edge; the sections make room for it. */
    .kingdom-banner { position: absolute; top: 6px; left: 6px; width: 18px; height: 90px; z-index: 1; pointer-events: none; filter: drop-shadow(0 1px 2px rgb(0 0 0 / 35%)); }
    .tile.has-banner .sections { margin-left: 22px; }
    .bot-icon { font-size: 18px; width: 18px; height: 18px; vertical-align: middle; margin-left: 3px; color: #666; }
    .you { margin-left: 4px; color: var(--mat-sys-primary); }
    .role { margin-left: 4px; }
    .generals { display: flex; gap: 6px; justify-content: center; margin: 4px 0; align-items: center; }
    .choosing { font-style: italic; color: #666; }
    .stats { display: flex; flex-wrap: wrap; gap: 2px 8px; justify-content: center; align-items: center; white-space: nowrap; }
    .hp-icons { display: inline-flex; gap: 1px; vertical-align: middle; }
    .hp-icon { height: 20px; width: auto; }
    .kingdom { padding: 0 5px; border-radius: 6px; background: #e6e1e5; }
    .kingdom-Wei { background: #d6e4ff; }
    .kingdom-Shu { background: #ffd9d6; }
    .kingdom-Wu { background: #d6f5dc; }
    .kingdom-Ambitionist { background: #e6dcf7; }
    .hand-count { display: inline-flex; align-items: center; gap: 2px; }
    /* The Kingdom name and its crown wrap as one. */
    .kingdom-name { display: inline-flex; align-items: center; gap: 2px; }
    /* The siege bracket's sides stand in the Kingdom name's side padding (5px each), so it takes no room and covers
       nothing: the stats row must not wrap when a siege starts. */
    .kingdom-box { display: inline-flex; position: relative; }
    .kingdom-box app-siege-mark { position: absolute; inset: 0; width: auto; height: auto; padding: 0; background: none; }
    .hand-count mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .status { font-weight: bold; margin-top: 2px; }
    .sections { flex: 1; min-height: 0; display: flex; gap: 6px; align-items: stretch; }
    /* Three equal-height panels: General, Equipment, Judgment. */
    .panel { box-sizing: border-box; padding: 4px 6px; border: 1px solid #d5c8ad; border-radius: 8px; background: #fbf7ec; display: flex; flex-direction: column; justify-content: center; align-items: center; }
    .general { flex: 1; min-width: 0; }
    .equipment, .judgment-section { flex: none; }
    .equip { display: grid; grid-template-columns: repeat(2, 44px); gap: 5px; justify-content: center; }
    /* A third column for the Treasure, centred over both rows, so the tile keeps its height. */
    .equip.with-treasure { grid-template-columns: repeat(3, 44px); }
    .equip .slot[data-slot='treasure'] { grid-column: 3; grid-row: 1 / span 2; align-self: center; }
    /* The third column's width comes out of the gaps and side padding: the General pictures keep their size. */
    .sections:has(.with-treasure) { gap: 3px; }
    .sections:has(.with-treasure) :is(.equipment, .judgment-section) { padding-inline: 2px; }
    .equip.with-treasure { column-gap: 2px; }
    .generals { position: relative; }
    .generals.face-down app-seat-avatar { filter: grayscale(0.6) brightness(0.8); }
    .form-badge, .silenced-badge, .player-skill { align-self: center; padding: 0 6px; border-radius: 6px; font-size: 11px; background: #3b2f2a; color: #fbf7ec; }
    .player-skill { border: 0; font-family: inherit; cursor: pointer; }
    /* The two chain pieces hang from the holder's top corners, over its border; the holder is the General panel. */
    .panel.general { position: relative; }
    .chain { position: absolute; top: -6px; width: 44%; max-width: 120px; height: auto; z-index: 2; pointer-events: none; filter: drop-shadow(0 1px 2px rgb(0 0 0 / 45%)); }
    .chain-left { left: -6px; }
    .chain-right { right: -6px; }
    .chain-badge { align-self: center; padding: 0 6px; border-radius: 6px; font-size: 11px; background: #5a4a3a; color: #fbf7ec; border: 1px dashed #d5c8ad; }
    .chain-badge::before { content: '⛓ '; }
    .face-down-badge { position: absolute; top: 2px; left: 50%; transform: translateX(-50%); padding: 0 6px; border-radius: 6px; font-size: 11px; background: #3b2f2a; color: #fbf7ec; }
    .pile { display: flex; gap: 2px; flex-wrap: wrap; justify-content: center; }
    .slot { position: relative; width: 44px; height: 60px; border-radius: 3px; overflow: hidden; display: grid; place-items: center; background: #f1ece2; border: 1px solid #d5c8ad; }
    /* A card placed as another (Country Scene's Capture): named over its bottom edge. */
    .counts-as { position: absolute; left: 0; right: 0; bottom: 0; font-size: 9px; line-height: 1.2; text-align: center; background: rgb(251 247 236 / 0.9); pointer-events: none; }
    .slot-card { padding: 0; border: none; background: none; cursor: pointer; display: block; }
    .slot-card:focus-visible, button.under-count:focus-visible, .player-skill:focus-visible { outline: 2px solid var(--mat-sys-primary); outline-offset: -2px; }
    .under-count {
      position: absolute; right: 0; bottom: 0; min-width: 24px; height: 24px; padding: 0 4px; box-sizing: border-box;
      border: 1px solid #fbf7ec; border-radius: 6px 0 0 0; background: #3b2f2a; color: #fbf7ec; font: inherit; font-size: 15px; font-weight: 700; line-height: 22px; text-align: center;
    }
    button.under-count { cursor: pointer; }
    .judgment { display: flex; flex-direction: column; gap: 5px; align-items: center; }
    .slot.empty mat-icon { font-size: 22px; width: 22px; height: 22px; color: #b9a37a; }
  `,
})
export class SeatTile {
  protected readonly anchor = anchor;
  readonly seat = input.required<Seat>();
  readonly name = input.required<string>();
  readonly handCount = input.required<number>();
  readonly isTurnOwner = input(false);
  // The viewer's own active skills, shown on the avatar.
  readonly skills = input<AvatarSkill[]>([]);
  readonly useSkill = output<Action>();
  readonly isResponding = input(false);
  readonly isViewer = input(false);
  readonly isBot = input(false);
  // Whether the seat's Kingdom is a big one, where the game marks it (big-kingdom.ts).
  readonly bigKingdom = input(false);
  // Whether the seat is besieged, as content works it out.
  readonly besieged = input(false);
  // The colours of hand cards the seat cannot use or play this turn, as the engine reads them.
  readonly barredColours = input<readonly ('red' | 'black')[]>([]);
  protected readonly handLabel = computed(() => [this.i18n.t('seat.handAria', { n: this.handCount() }), ...this.barredColours().map((colour) => this.i18n.t(barredText(colour)))].join('. '));
  // What the game has done to the seat's skills, as content works it out.
  readonly skillNotes = input<readonly SkillNote[]>([]);
  // Whether the seat is away from the table until the end of the turn (Lure Tiger).
  readonly away = input(false);
  protected readonly lured = computed(() => this.away() && !this.seat().eliminated);
  readonly equipment = input<CardInstance[]>([]);
  readonly judgment = input<CardInstance[]>([]);
  // How many cards lie under the seat's Treasure, and a press on that number, offered on the viewer's own seat only.
  readonly underCount = input(0);
  readonly openUnder = output<void>();
  // A press on a skill the player holds: the board opens the seat's details, where its text is.
  readonly openDetails = output<string>();
  protected readonly underCountLabel = computed(() => underCountText(this.underCount(), this.equipment(), this.i18n.translator));
  // The cards kept face up under the seat's General (Refusing Death).
  readonly pile = input<CardInstance[]>([]);
  // Cards in the seat's stash pile (Deng Ai's Farms), face up.
  readonly stash = input<CardInstance[]>([]);
  // The General whose skill Zuo Ci holds now (his chosen Form), shown to everyone.
  readonly formName = computed(() => {
    const chosen = this.seat().forms?.chosen;
    return chosen ? this.i18n.t('seat.formName', { general: generalDisplayData(chosen.generalId, this.i18n.locale())?.name ?? this.i18n.t('seat.formFallback'), skill: abilityName(chosen.skillId, this.i18n.locale()) }) : null;
  });
  protected readonly playerSkills = computed(() => playerSkillLines(this.seat(), this.i18n.locale()));
  // A retreating seat's turns still to skip (Hulao Gate), as the tile's second line.
  protected readonly retreatTurns = computed(() => {
    const n = this.seat().retreat?.turnsLeft ?? 0;
    return this.i18n.t(n === 1 ? 'seat.retreatTurns.one' : 'seat.retreatTurns.other', { n });
  });
  // Whether the seat is dying, when the parent knows (a seat Refusing Death
  // keeps alive below 1 HP isn't); null: judged by its HP.
  readonly dying = input<boolean | null>(null);
  // What each Judgment slot card counts as, when placed as another card.
  readonly judgmentCountsAs = input<Record<string, string>>({});
  // What playback shows on the seat now (a hit, a bubble, a flip), and whether it steps back while
  // a resolution is in progress that it is not part of.
  readonly cue = input<SeatCue | null>(null);
  readonly dimmed = input(false);
  // The last hit's picture, shown until the board clears it.
  readonly damageEffect = input<ShownDamage | null>(null);
  protected readonly shownDamage = computed(() => {
    const fx = this.damageEffect();
    return fx ? [fx] : [];
  });
  // A hidden pick during an Identity selection has no HP at all (0 of 0): that is not a seat in trouble.
  protected readonly showDying = computed(() => !this.seat().eliminated && !this.seat().retreat && (this.dying() ?? (this.seat().maxCombinedHp > 0 && this.seat().combinedHp <= 0)));

  // Wei, Shu, Wu or Qun once known to the viewer; 'none' while hidden (or for a
  // seat that belongs to no force).
  protected readonly force = computed(() => seatForce(this.seat()));
  protected readonly ambitionistIcon = AMBITIONIST_ICON_URL;
  protected readonly chainLeft = CHAIN_LEFT_URL;
  protected readonly chainRight = CHAIN_RIGHT_URL;
  // An Ambitionist keeps its icon instead; a hidden kingdom shows nothing. The viewer's own seat is not masked, so it
  // knows its Kingdom before showing it: the banner waits until one of its Generals is revealed.
  protected readonly bannerUrl = computed(() => {
    const seat = this.seat();
    if (seat.allegiance === 'ambitionist') return null;
    if (this.isViewer() && !(seat.generals?.main.revealed || seat.generals?.deputy?.revealed)) return null;
    return kingdomBannerUrl(seat.kingdom);
  });
  protected readonly hpIcons = computed(() => hpIconUrls(this.seat().combinedHp));


  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18n);

  protected openInfo(card: CardInstance): void {
    this.dialog.open<CardInfoDialog, CardInfoDialogData>(CardInfoDialog, {
      data: { card, name: CardInfoDialog.nameFor(card.definitionId, undefined, this.i18n.translator) },
      width: 'min(92vw, 480px)',
    });
  }


  protected readonly slots = computed(() =>
    shownSlots(this.seat()).map((slot) => ({
      slot,
      label: this.i18n.t(SLOT_ICONS[slot].label),
      icon: SLOT_ICONS[slot].icon,
      card: this.equipment().find((c) => equipSlotOf(c.definitionId) === slot) ?? null,
    }))
  );
  protected cardName(definitionId: string): string {
    return cardIdDisplayName(definitionId, this.i18n.translator);
  }

  protected kingdomName(seat: Parameters<typeof seatKingdomLabel>[0]): string {
    return seatKingdomLabel(seat, this.i18n.translator);
  }
}
