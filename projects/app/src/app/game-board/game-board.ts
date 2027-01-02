import { PhoneBoard } from './phone/phone-board';
import { SeatDetailsDialog, SeatDetailsData } from './phone/seat-details-dialog';
import { TutorialAnchor } from '../tutorial/tutorial-anchor';
import { anchor } from '../tutorial/anchors';
import { ScreenWakeLock } from '../screen-wake-lock.service';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, HostListener, Injector, afterNextRender, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Action, barredColours, borrowedCards, CardInstance, ChooseGeneralsAction, GameState, Seat, describeDecision, discardOwed, handCardBarred, isAway, isSeatDying, generalSlots, lordVersionOf } from 'engine';

type DiscardCardAction = Extract<Action, { kind: 'DiscardCardAction' }>;
import { finalSeatViews } from 'protocol';
import { GameService } from '../game.service';
import { Layout } from '../layout.service';
import { BoardPanel } from './board-panel';
import { preloadCardArt } from './card-art-preload';
import { SmallScreenPrompt } from './small-screen-prompt';
import { ActionList } from './action-list';
import { RoundTable } from './round-table';
import { SeatTile } from './seat-tile';
import { besiegedSeatIds, skillNotes, type SkillNote } from 'content';
import { bigKingdomSeatIds } from './big-kingdom';
import { HandView } from './hand-view';
import { treasureName, wornTreasure } from './equip-slots';
import { TreasureCardsDialog, openTreasureCards } from './treasure-cards-dialog';
import { GameOver } from './game-over';
import { GeneralSelection } from './general-selection';
import { SelectionRoster, SelectionRosterRow } from './selection-roster';
import { RoleBadge } from './role-badge';
import { lubuForm } from './lubu-form';
import { GameStartCountdown } from './game-start-countdown';
import { PhaseIndicator } from './phase-indicator';
import { DiscardPile } from './discard-pile';
import { conversionLabel, seatForce, generalDisplayName, seatName } from '../labels';
import { isIdentityState, roleOf } from '../identity-state';
import { discardHistory } from './discard-history';
import { ActionHistoryPanel } from './action-history-panel';
import { actionHistory } from './action-history';
import { DiscardDialog, DiscardDialogData } from './discard-dialog';
import { ResponseDialog, ResponseDialogData, ResponseOption } from './response-dialog';
import { describeResponse, startsOnNoResponse } from './response-description';
import { FEATURE_FLAGS } from '../feature-flags';
import { autoPassAction } from './auto-pass-window';
import { blazeShownCard } from './blaze-shown';
import { ChoiceDialog, ChoiceDialogData } from './choice-dialog';
import { AskDialog, AskDialogData } from './ask-dialog';
import { SelectionDialog, SelectionDialogData } from './selection-dialog';
import { describeArrangement, describeAsk, describeSelection } from './ability-description';
import { ArrangeDialog, ArrangeDialogData } from './arrange-dialog';
import { avatarSkills, extraSkillsOf } from './avatar-skills';
import { choiceDialogOptions, describeChoice } from './choice-description';
import { DecisionBanner } from './decision-banner';
import { DecisionDock } from './decision-dock';
import { openForceDialog } from './force-dialog';
import { CompeteDialog } from './compete-dialog';
import { JudgmentDialog, JudgmentDialogData } from './judgment-dialog';
import { StartRevealDialog, StartRevealDialogData, StartRevealPick } from './start-reveal-dialog';
import { judgmentDecision } from './judgment-decision';
import { JudgmentDescription, judgmentDescription, keepsChainPopupOpen } from './judgment-description';
import { CompeteResult, competeResults } from './compete-result';
import { chainEffectsFor, damageEffectsFor, ShownDamage } from './damage-effects';
import { spriteDurationMs } from './sprite-plan';
import { deathSoundsFor, soundsFor, voicesFor } from './event-sounds';
import { MusicService, SoundEffects } from '../music.service';
import { SpritePreload } from '../sprite-preload.service';
import { DecisionTimer } from '../decision-timer.service';
import { I18n } from '../i18n/i18n.service';
import { TMsgPipe } from '../i18n/msg';
import { TPipe } from '../i18n/t.pipe';
import type { ResolutionNoticeContent } from 'content';
import { PlaybackDirector } from './playback/playback-director';
import { ResolutionNoticeDialog, ResolutionNoticeDialogData, noticeForce } from './resolution-notice-dialog';
import { TILE_HEIGHT } from './table-layout';
import { NO_CENTRE, nextCentre, ResolutionCentre, SeatCue, seatCues } from './playback/seat-cues';
import { hidesAnswerer, respondingSeatId } from './responding-seat';

// How long the flip notice stays on screen.
const FLIP_NOTICE_MS = 6000;

@Component({
  selector: 'app-game-board',
  // The board's own playback: it lives as long as the board does, and reads the board's GameService (online, the remote one).
  providers: [PlaybackDirector],
  imports: [TPipe, TMsgPipe, TutorialAnchor, DecisionBanner, ActionList, PhaseIndicator, RoundTable, SeatTile, HandView, GameOver, GeneralSelection, SelectionRoster, RoleBadge, GameStartCountdown, DiscardPile, ActionHistoryPanel, BoardPanel, SmallScreenPrompt, PhoneBoard, CdkTrapFocus, NgTemplateOutlet, RouterLink, MatButtonModule, MatIconModule, MatCardModule, MatProgressSpinnerModule],
  template: `
    <!-- On the phone board (fixed over the page) these must sit above it; elsewhere the wrapper adds nothing. -->
    <div class="banners">
    @if (lastError(); as error) {
      <div class="error-banner" role="alert">
        <mat-icon>error</mat-icon>
        <span class="message">{{ error | tm }}@if (error.detail; as detail) {<small class="detail">{{ 'error.detail' | t: { text: detail } }}</small>}</span>
        @if (gameService.offersNewGame && gameService.state() && !gameService.state()!.result) {
          <!-- A failed bot move stops the bots, so give the player a way out. -->
          <button mat-button type="button" (click)="goToSetup()">{{ 'ui.newGame' | t }}</button>
        }
        <button mat-button type="button" (click)="dismissError()">{{ 'ui.dismiss' | t }}</button>
      </div>
    }

    @if (flipNotice(); as notice) {
      <!-- Hulao Gate: Lü Bu's flip is announced from his form changing (the mark), which the board shows at the flip's own beat and also finds in a restored game. -->
      <div class="flip-notice" role="status">{{ notice }}</div>
    }
    <app-decision-banner />
    </div>
    @if (gameService.gameStartsAt(); as startsAt) {
      <app-game-start-countdown [startsAt]="startsAt" />
    }

    @if (gameService.state(); as state) {
      @if (!layout.canPlay() && !gameOver()) {
        <app-small-screen-prompt />
      }
      @if (gameOver(); as result) {
        <app-game-over [result]="result" [players]="state.players" [seats]="finalSeats()" [youSeatId]="gameService.humanSeatId()" (newGame)="goToSetup()" />
      } @else if (shownSeatId(); as activeSeatId) {
        @if (visibleState(); as visible) {
          @if (visible.phase === 'GeneralSelection') {
            <div class="selecting">
              <div class="selecting-main">
                @if (activeSeatId !== viewerSeatId()) {
                  @if (identitySelection() && (lordChoosing() || !rosterRows())) {
                    <!-- Identity while the Lord chooses alone: the line names the Lord. Once the others choose together, online shows its roster card. -->
                    <mat-card appearance="outlined" class="waiting-choice">
                      <mat-progress-spinner mode="indeterminate" diameter="28" />
                      <div>
                        <span class="waiting-line">{{ 'select.waitingFor' | t: { name: nameOf(activeSeatId) } }}</span>
                        @if (viewerRole()) {
                          <app-role-badge class="own-role" [role]="viewerRole()" [you]="true" />
                        }
                      </div>
                    </mat-card>
                  } @else if (rosterRows()) {
                    <mat-card appearance="outlined" class="waiting-others">
                      <mat-progress-spinner mode="indeterminate" diameter="28" />
                      <span>{{ 'board.selection.waiting' | t }}</span>
                    </mat-card>
                  } @else {
                    <mat-card appearance="outlined" class="bots-choosing">
                      <mat-progress-spinner mode="indeterminate" diameter="28" />
                      <span>{{ 'board.botsChoosing' | t }}</span>
                    </mat-card>
                  }
                } @else if (selectionCandidates().length === 0) {
                  <!-- Identity: the seat's turn to choose has come, but the view being shown (playback lags the game) has not dealt its Generals yet. -->
                  <mat-card appearance="outlined" class="dealing-generals">
                    <mat-progress-spinner mode="indeterminate" diameter="28" />
                    <span>{{ 'select.dealing' | t }}</span>
                  </mat-card>
                } @else {
                  <app-general-selection
                    [candidates]="selectionCandidates()"
                    [actions]="generalChoices()"
                    [registry]="gameService.registry"
                    [seatId]="activeSeatId"
                    [seatName]="nameOf(activeSeatId)"
                    [role]="viewerRole()"
                    [hpBonus]="selectionHpBonus()"
                    [lordCandidateIds]="lordCandidateIds()"
                    (chosen)="submit($event)"
                  />
                }
              </div>
              @if (rosterRows(); as rows) {
                <app-selection-roster class="selecting-roster" [rows]="rows" />
              }
            </div>
          } @else {
            <ng-template #seatTpl>
                @if (viewerSeat(); as seat) {
                  <div class="your-seat" [attr.data-seat-id]="seat.id" [style.--seat-zoom]="ownSeatScale()" [style.--seat-height]="ownSeatHeight()">
                    <app-seat-tile
                      [seat]="seat"
                      [name]="nameOf(seat.id)"
                      [handCount]="ownHand().length"
                      [isViewer]="true"
                      [isTurnOwner]="seat.id === visible.turn.ownerSeatId"
                      [isResponding]="seat.id === respondingSeatId(visible)"
                      [isBot]="gameService.botSeatIds().includes(seat.id)"
                      [bigKingdom]="bigKingdoms().has(seat.id)"
                      [besieged]="besieged().has(seat.id)"
                      [barredColours]="barredColours(visible, seat.id)"
                      [skillNotes]="seatSkillNotes().get(seat.id) ?? []"
                      [away]="isAway(visible, seat.id)"
                      [equipment]="zoneCards(seat.equipped.zoneId)"
                      [judgment]="zoneCards(seat.judgment.zoneId)"
                      [judgmentCountsAs]="countsAsOf(seat.judgment.zoneId)"
                      [underCount]="ownUnder().length"
                      (openUnder)="openTreasureCards()"
                      (openDetails)="openSeatDetails($event)"
                      [pile]="zoneCards(seat.pile?.zoneId ?? '')"
                      [stash]="[...zoneCards(seat.stash?.zoneId ?? ''), ...zoneCards(seat.stars?.zoneId ?? '')]"
                      [dying]="dyingOf(seat)"
                      [cue]="seatCueMap()[seat.id] ?? null"
                      [damageEffect]="damageEffects()[seat.id] ?? null"
                      [dimmed]="resolving() && !seatCueMap()[seat.id]?.involved"
                      [skills]="viewerSkills()"
                      (useSkill)="submit($event)"
                    />
                  </div>
                }
            </ng-template>
            @if (layout.kind() === 'compact') {
              <!-- The installed app on a phone: its own board (phone/phone-board.ts). -->
              <app-phone-board
                [state]="visible"
                [viewerSeatId]="viewerSeatId()"
                [botSeatIds]="gameService.botSeatIds()"
                [bigKingdomSeatIds]="bigKingdoms()"
                [besiegedSeatIds]="besieged()"
                [cues]="seatCueMap()"
                [damageEffects]="damageEffects()"
                [resolving]="resolving()"
                [hand]="usableHand()"
                [underCards]="ownUnder()"
                [underLabel]="underLabel()"
                [handActions]="legalActions()"
                [boardActions]="boardActions()"
                [skills]="viewerSkills()"
                [registry]="gameService.registry"
                (played)="submit($event)"
                (actionChosen)="submit($event)"
              />
              @if (layout.panelOpen()) {
                <div class="panel-scrim" role="presentation" (click)="layout.closePanel()"></div>
                <aside class="panel" cdkTrapFocus [cdkTrapFocusAutoCapture]="true">
                  <app-board-panel [actionHistory]="actionHistory()" [discardHistory]="discardHistory()" [drawPileCount]="drawPileCount()" />
                </aside>
              }
            } @else {
            <div class="board">
              <app-phase-indicator [appTutorialAnchor]="anchor.phaseIndicator()" [state]="visible" [viewerSeatId]="viewerSeatId()" />
              <div class="board-grid">
                <app-round-table class="battlefield" [reserveBottom]="seatReserve()" [state]="visible" [viewerSeatId]="viewerSeatId()!" [thinkingSeatId]="director.idle() && !hidesAnswerer(visible.pendingResponse) ? gameService.botThinkingSeatId() : null" [botSeatIds]="gameService.botSeatIds()" [bigKingdomSeatIds]="bigKingdoms()" [besiegedSeatIds]="besieged()" [skillNotes]="seatSkillNotes()" [registry]="gameService.registry" [cues]="seatCueMap()" [damageEffects]="damageEffects()" [resolving]="resolving()" (openDetails)="openSeatDetails($event)">
                  @if (layout.panelAsOverlay()) {
                    <div viewerSeat><ng-container [ngTemplateOutlet]="seatTpl" /></div>
                  }
                </app-round-table>
                <!-- Large layout: the viewer's own seat in the bottom-left corner, off the table. -->
                @if (!layout.panelAsOverlay()) {
                  <ng-container [ngTemplateOutlet]="seatTpl" />
                }
                <section class="your-hand">
                  <div class="hand">
                    <h3>{{ 'board.yourHand' | t }}</h3>
                    <app-hand-view
                      [cards]="usableHand()"
                      [underCards]="ownUnder()"
                      [underLabel]="underLabel()"
                      [actions]="legalActions()"
                      [state]="visible"
                      [registry]="gameService.registry"
                      (played)="submit($event)"
                    />
                  </div>
                  <app-action-list
                    class="actions"
                    [actions]="boardActions()"
                    [state]="visible"
                    [registry]="gameService.registry"
                    (actionChosen)="submit($event)"
                  />
                  @if (layout.panelAsOverlay()) {
                    <!-- Phone and medium layouts: the two tiles' full lists live in a panel that slides over the table. -->
                    <button type="button" mat-icon-button class="panel-toggle" [attr.aria-label]="'board.panel.open' | t" [attr.aria-expanded]="layout.panelOpen()" (click)="layout.togglePanel()">
                      <mat-icon>history</mat-icon>
                    </button>
                  }
                </section>
                <!-- Bottom right: the action history, then the discard pile; same height. -->
                @if (!layout.panelAsOverlay()) {
                  <app-action-history class="history" [appTutorialAnchor]="anchor.actionHistory()" [history]="actionHistory()" />
                  <app-discard-pile class="discard" [appTutorialAnchor]="anchor.discardPile()" [cards]="discardPile()?.cards ?? []" [history]="discardHistory()" />
                }
              </div>
              @if (layout.panelAsOverlay() && layout.panelOpen()) {
                <div class="panel-scrim" role="presentation" (click)="layout.closePanel()"></div>
                <aside class="panel" cdkTrapFocus [cdkTrapFocusAutoCapture]="true">
                  <app-board-panel [actionHistory]="actionHistory()" [discardHistory]="discardHistory()" />
                </aside>
              }
            </div>
            }
          }
        }
      }
    } @else {
      <p>{{ 'board.noGame' | t }}</p>
      <a mat-flat-button routerLink="/setup">{{ 'board.startNewGame' | t }}</a>
    }
  `,
  styles: `
    .banners { display: contents; }
    :host-context([data-layout='compact']) .banners {
      display: block; position: fixed; z-index: 3;
      top: env(safe-area-inset-top, 0px); left: env(safe-area-inset-left, 0px); right: env(safe-area-inset-right, 0px);
    }
    .error-banner {
      display: flex; align-items: center; gap: 12px; margin: 8px 0; padding: 8px 12px; border-radius: 12px;
      background: var(--mat-sys-error-container); color: var(--mat-sys-on-error-container);
    }
    .flip-notice { margin: 8px 0; padding: 8px 12px; border-radius: 12px; background: var(--mat-sys-tertiary-container); color: var(--mat-sys-on-tertiary-container); font-weight: 600; text-align: center; }
    .error-banner .message { flex: 1; }
    .error-banner .detail { display: block; opacity: 0.8; font: var(--mat-sys-body-small); overflow-wrap: anywhere; }
    .selecting { display: flex; gap: 16px; align-items: flex-start; }
    .selecting-main { flex: 1; min-width: 0; }
    .selecting-roster { flex: 0 0 240px; }
    @media (max-width: 899px) { .selecting { flex-direction: column; align-items: stretch; } .selecting-roster { flex: none; width: 100%; } }
    .waiting-others { display: flex; align-items: center; gap: 16px; padding: 24px; margin: 24px auto; max-width: 420px; }
    .waiting-choice, .dealing-generals { display: flex; align-items: center; gap: 16px; padding: 24px; margin: 24px auto; max-width: 420px; }
    .waiting-choice .own-role { display: flex; margin-top: 6px; }
    .bots-choosing { display: flex; align-items: center; gap: 16px; padding: 24px; margin: 24px auto; max-width: 420px; }
    /* The game board fits the window below the app bar: no page scroll. The
       battlefield takes the room the hand row and the side column leave. */
    :host:has(.board) {
      display: flex; flex-direction: column;
      height: calc(100dvh - var(--mat-toolbar-standard-height, 64px) - 16px);
    }
    .board { flex: 1; min-height: 0; display: flex; flex-direction: column; }
    /* Bottom row: Player Seat, Hand (the rest of the width), Action History, Discard Pile.
       All four sections share one fixed height, so the battlefield gets the rest. */
    .board-grid {
      --bottom-height: 200px;
      flex: 1; min-height: 0;
      display: grid; gap: 8px;
      grid-template-columns: auto minmax(0, 1fr) auto auto;
      grid-template-rows: minmax(0, 1fr) var(--bottom-height);
      grid-template-areas: 'battlefield battlefield battlefield battlefield' 'seat hand history discard';
    }
    /* The battlefield runs the full width of the screen: out past the page padding. */
    .battlefield { grid-area: battlefield; margin-inline: -16px; min-height: 0; }
    /* The seat tile is shrunk to fit the row, and stretched to the row's full height. */
    .your-seat { --seat-zoom: 0.78; grid-area: seat; overflow: hidden; zoom: var(--seat-zoom); height: calc(var(--seat-height, var(--bottom-height)) / var(--seat-zoom)); }
    .your-seat app-seat-tile { display: block; height: 100%; }
    .your-hand {
      grid-area: hand; min-width: 0; overflow: hidden; box-sizing: border-box;
      display: flex; align-items: stretch; gap: 12px; padding: 6px 10px; border-radius: 12px;
      background: var(--mat-sys-surface-container); color: var(--mat-sys-on-surface);
    }
    .hand { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .your-hand h3 { margin: 0; font: var(--mat-sys-label-large); }
    .your-hand app-hand-view { display: block; }
    /* The action buttons are a narrow column of small buttons: the hand gets the width. */
    /* A long list (several conversions with long names) scrolls inside the box instead of being cut off at its edges. */
    .actions { align-self: center; width: 200px; max-height: calc(var(--bottom-height) - 12px); overflow-y: auto; }
    /* One column of equal buttons: the same width, corners and fill (solid, so the label reads on any background). A long label
       wraps to a second line, centred. */
    .actions ::ng-deep .action-list { display: flex; flex-direction: column; gap: 6px; margin: 0; }
    .actions ::ng-deep .action-list button {
      width: 100%; height: auto; min-height: 36px; padding: 6px 12px; box-sizing: border-box;
      font-size: 13px; line-height: 1.25; white-space: normal; text-align: center;
      border-radius: 10px; --mat-button-outlined-container-shape: 10px;
      background-color: var(--mat-sys-surface-container-highest); color: var(--mat-sys-on-surface);
    }
    .history { grid-area: history; }
    .discard { grid-area: discard; }
    .history, .discard { box-sizing: border-box; width: 104px; min-height: 0; overflow: hidden; justify-content: center; }
    /* Medium layout (layout.service.ts): the history tiles give way to a button for the panel, which sits in the bottom box
       with the hand and the action buttons. Your seat is part of the battlefield, at the foot of the table (round-table.ts
       holds it and keeps the other seats above it), so the board is the table and one bottom box. Nothing beige wraps the
       seat. The seat's zoom and height come from the layout service (seatScale), with the number of seats, and are bound
       on the element. A smaller window cannot play at all (small-screen-prompt.ts). */
    :host-context([data-layout='medium']) .board-grid {
      --bottom-height: 136px; gap: 4px;
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas: 'battlefield' 'hand';
      /* The page keeps 16 px under the board; give 12 of them to the bottom box, which ends near the screen's edge. */
      margin-bottom: -12px;
    }
    :host-context([data-layout='medium']) .your-hand { gap: 8px; padding: 4px 8px 2px; }
    :host-context([data-layout='medium']) .your-hand h3 { font-size: 12px; line-height: 1.2; }
    :host-context([data-layout='medium']) .actions {
      --mat-button-outlined-label-text-size: 13px; --mat-button-filled-label-text-size: 13px;
      display: block; width: 170px;
    }
    :host-context([data-layout='medium']) .actions ::ng-deep .action-list { gap: 4px; margin: 0; }
    .panel-toggle { flex: none; align-self: center; width: 36px; height: 36px; padding: 6px; }
    .panel-scrim { position: fixed; inset: var(--mat-toolbar-standard-height, 44px) 0 0 0; z-index: 15; background: rgb(0 0 0 / 0.4); }
    .panel {
      position: fixed; top: var(--mat-toolbar-standard-height, 44px); right: 0; bottom: 0; z-index: 16;
      box-sizing: border-box; width: min(42vw, 360px); padding-right: env(safe-area-inset-right, 0px); overflow-y: auto;
      background: var(--mat-sys-surface-container); color: var(--mat-sys-on-surface); box-shadow: -4px 0 16px rgb(0 0 0 / 0.3);
    }
  `,
})
export class GameBoard {
  protected readonly anchor = anchor;
  protected readonly respondingSeatId = respondingSeatId;
  protected readonly isAway = isAway;
  protected readonly barredColours = barredColours;
  protected readonly hidesAnswerer = hidesAnswerer;
  protected readonly gameService = inject(GameService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly timer = inject(DecisionTimer);
  private readonly music = inject(MusicService);
  private readonly sounds = inject(SoundEffects);
  private readonly i18n = inject(I18n);
  private readonly dock = inject(DecisionDock);
  private readonly injector = inject(Injector);
  private readonly flags = inject(FEATURE_FLAGS);
  protected readonly director = inject(PlaybackDirector);
  protected readonly layout = inject(Layout);
  // Your own seat's zoom, shared with the other seats (Layout.seatScale, which shrinks with more players) on phone and
  // medium; null on large, where the board's CSS and the table fit it themselves.
  // The Draw Pile count, which the phone board's panel shows (the phase indicator shows it on the other layouts).
  protected readonly drawPileCount = computed(() => this.visibleState()?.zones.find((z) => z.kind === 'drawPile')?.cards.length ?? 0);
  protected readonly ownSeatScale = computed(() => (this.layout.panelAsOverlay() ? this.layout.seatScale(this.visibleState()?.seats.length ?? 4) : null));
  protected readonly ownSeatHeight = computed(() => {
    const scale = this.ownSeatScale();
    return scale === null ? null : `${Math.round(TILE_HEIGHT * scale)}px`;
  });
  // The foot of the table kept for your own seat, in px: its height plus a 4 px gap.
  protected readonly seatReserve = computed(() => {
    const scale = this.ownSeatScale();
    return scale === null ? 0 : Math.round(TILE_HEIGHT * scale) + 4;
  });

  // Leaving the board never leaves its panel open for the next one.
  private readonly closePanelOnLeave = inject(DestroyRef).onDestroy(() => this.layout.closePanel());
  // What the viewer may do: nothing while playback is busy, so a card still flying can never be
  // clicked and no decision opens before the board has shown what led to it.
  protected readonly legalActions = computed(() => (this.director.idle() ? this.gameService.legalActions() : []));
  private discardDialog: MatDialogRef<DiscardDialog, string[]> | null = null;
  private responseDialog: MatDialogRef<ResponseDialog, Action> | null = null;
  private judgmentDialog: MatDialogRef<JudgmentDialog> | null = null;
  // The description the open popup is playing. Kept after the judgment leaves the table until that
  // popup's own sequence has finished, so a later state cannot cut the beats short.
  private readonly shownJudgment = signal<JudgmentDescription | null>(null);
  // True once the open stage has played its card and outcome, or when no stage is playing.
  private judgmentSequenceDone = true;
  // A minimized decision is being closed and opened again in the current language.
  private rebuilding = false;
  private startRevealDialog: MatDialogRef<StartRevealDialog, StartRevealPick[]> | null = null;
  private choiceDialog: MatDialogRef<unknown, Action> | null = null;
  private selectionDialog: MatDialogRef<SelectionDialog, Action> | null = null;
  // The selection whose dialog is showing, so each opens only once.
  private selectionDialogFor: string | null = null;
  // The selection the viewer owes, while the board is on screen and the engine offers it.
  protected readonly selectionDue = computed(() => {
    const selection = this.visibleState()?.pendingSelection;
    if (!selection || selection.seatId !== this.viewerSeatId()) return null;
    if (selection.judgmentChange && this.judgmentView()) return null;
    return this.legalActions().some((a) => a.kind === 'SelectAction') ? selection.id : null;
  });
  private arrangeDialog: MatDialogRef<ArrangeDialog, Action> | null = null;
  // The arrangement whose dialog is showing, so each opens only once.
  private arrangeDialogFor: string | null = null;
  // The arrangement the viewer owes, while the board is on screen and the engine offers it.
  protected readonly arrangementDue = computed(() => {
    const arrangement = this.visibleState()?.pendingArrangement;
    if (!arrangement || arrangement.seatId !== this.viewerSeatId()) return null;
    return this.legalActions().some((a) => a.kind === 'ArrangeCardsAction') ? arrangement.id : null;
  });
  // The choice whose dialog is showing, so each opens only once.
  private choiceDialogFor: string | null = null;
  // The choice the viewer owes, while the board is on screen and the engine
  // offers them its options.
  protected readonly choiceDue = computed(() => {
    const choice = this.visibleState()?.pendingChoice;
    if (!choice || choice.seatId !== this.viewerSeatId()) return null;
    // A skill that may change the judgment asks inside the Judgment popup, not in a dialog of its own.
    // A chain's Judge again ask does the same.
    if ((choice.judgmentChange || this.judgmentView()?.continuing) && this.judgmentView()) return null;
    return this.legalActions().some((a) => a.kind === 'ChooseOptionAction') ? choice.id : null;
  });
  // The response window whose dialog is showing, so each opens only once.
  private responseDialogFor: string | null = null;

  // The response window the viewer owes an answer to, while the board is on
  // screen and the engine offers them a way to answer it.
  protected readonly responseDue = computed(() => {
    const visible = this.visibleState();
    const pending = visible?.pendingResponse;
    if (!visible || !pending || pending.respondingSeatId !== this.viewerSeatId()) return null;
    const legal = this.legalActions();
    // A window the beginner experiment skips has no popup: autoPass answers it.
    if (this.autoPass()) return null;
    return legal.some((a) => a.kind === 'PassAction' || a.kind === 'RespondAction') ? pending.id : null;
  });

  // The Pass the app submits in place of opening the popup of a window the viewer cannot answer, when the experiment lists
  // that window (a flag that ships empty); null otherwise. Presentation only: the engine still opens the window and
  // logs the pass as an ordinary one.
  private readonly autoPass = computed(() => {
    const pending = this.visibleState()?.pendingResponse;
    if (!pending || pending.respondingSeatId !== this.viewerSeatId()) return null;
    const action = autoPassAction(pending, this.legalActions(), this.flags.autoPassWindows, this.gameService.tutorialActive());
    return action ? { pendingId: pending.id, action } : null;
  });
  // The window already passed for, so a rebuild or a language change never passes twice.
  private autoPassedFor: string | null = null;

  // The turn whose Start window the viewer owes a Confirm for, while the board is on screen and the
  // engine offers it: the popup that picks which hidden Generals to reveal.
  protected readonly startRevealDue = computed(() => {
    const visible = this.visibleState();
    if (!visible || visible.phase !== 'Start' || !visible.turn.startWindow || visible.turn.ownerSeatId !== this.viewerSeatId()) return null;
    return this.legalActions().some((a) => a.kind === 'ConfirmRevealsAction') ? visible.turn.turnNumber : null;
  });

  // How many cards the viewer must discard now: non-zero only in their own
  // Discard phase while the engine offers discards (the board is on screen).
  protected readonly discardsDue = computed(() => {
    const visible = this.visibleState();
    const seatId = this.viewerSeatId();
    if (!visible || !seatId || visible.phase !== 'Discard' || visible.turn.ownerSeatId !== seatId) return 0;
    if (!this.legalActions().some((a) => a.kind === 'DiscardCardAction')) return 0;
    return discardOwed(visible, seatId, this.gameService.registry);
  });

  // Lü Bu's flip (Hulao Gate) is announced when a seat's form turns Enraged on the board's state: during playback at its
  // SeatTransformedEvent beat (that fold copies the mark), right after the hit. The seats already Enraged at the first look
  // (a game joined late, reloaded or restored) are not announced.
  private enragedSeen: Set<string> | null = null;
  protected readonly flipNotice = signal<string | null>(null);
  private flipNoticeTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const state = this.visibleState();
      if (!state) return;
      const enraged = new Set(state.seats.filter((s) => lubuForm(s) === 'enraged').map((s) => s.id));
      untracked(() => {
        const seen = this.enragedSeen;
        this.enragedSeen = enraged;
        const fresh = seen ? [...enraged].filter((id) => !seen.has(id)) : [];
        if (fresh.length === 0) return;
        this.flipNotice.set(this.i18n.t('notice.lubuEnraged', { seat: this.nameOf(fresh[0]) }));
        clearTimeout(this.flipNoticeTimer);
        this.flipNoticeTimer = setTimeout(() => this.flipNotice.set(null), FLIP_NOTICE_MS);
      });
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.flipNoticeTimer));
    // Seat effects play from sprite sheets that nothing else fetches: have them cached before the first hit.
    inject(SpritePreload).start();
    // Every card's picture too, so a card played for the first time (an opponent's Equipment) never shows an empty frame or
    // its alt text while the picture arrives.
    afterNextRender(() => preloadCardArt(this.gameService.registry.cards.keys()));
    // Decisions are timed only while the board is on screen.
    this.timer.attach(inject(DestroyRef));
    // The win sound (a sound effect) once the game is won, with the music quiet; the music comes back on leaving.
    effect(() => this.centre.set(nextCentre(untracked(this.centre), this.director.current(), this.director.centreStack().length)));
    effect(() => {
      const over = !!this.gameOver();
      this.music.setQuiet(over);
      if (over) untracked(() => this.sounds.play('win'));
    });
    inject(DestroyRef).onDestroy(() => this.music.setQuiet(false));
    // Leaving the board with a decision hidden: nothing else would ever close that dialog.
    inject(DestroyRef).onDestroy(() => this.dock.dismiss());
    // A decision's text is built when its dialog opens, so a language switch while one is
    // minimized (the one time the toolbar is reachable) rebuilds it, still minimized.
    let locale = this.i18n.locale();
    effect(() => {
      const next = this.i18n.locale();
      untracked(() => {
        if (next !== locale) this.rebuildMinimizedDecision();
        locale = next;
      });
    });
    // A judgment on show: its popup opens once playback has reached it, whatever the viewer's seat,
    // and stays through any playback. A later state does not close it until its own sequence has finished.
    effect(() => {
      const view = this.judgmentView();
      const reached = this.judgmentReached();
      untracked(() => this.syncJudgmentDialog(view, reached));
    });
    // Event sounds (soundsFor) for whatever the played log gained since the last look, so each sounds
    // with its beat. Beats that take no time play together and are heard together.
    // The first look, and a shorter log (a new game), only set
    // the baseline, so joining mid-game is silent.
    let seen: number | null = null;
    effect(() => {
      const state = this.visibleState();
      const log = state?.log;
      if (!state || !log) return;
      untracked(() => {
        if (seen !== null && log.length > seen) {
          const fresh = log.slice(seen);
          for (const sound of soundsFor(fresh)) this.sounds.play(sound);
          this.showDamage([...damageEffectsFor(fresh, this.gameService.publicState()?.log.slice(log.length) ?? []), ...chainEffectsFor(fresh)]);
          for (const cry of deathSoundsFor(fresh, state)) {
            if (cry.url) this.sounds.playDeathVoice(cry.url);
            else if (cry.effect) this.sounds.play(cry.effect);
          }
          for (const cue of voicesFor(fresh, state, this.gameService.registry, this.viewerSeatId())) this.sounds.playVoice(cue.gender, cue.voice);
        }
        seen = log.length;
      });
    });
    // A Compete popup for every Compete the played log gains while the board is open
    // (same baseline rule as the sounds); several wait their turn.
    let competesSeen: number | null = null;
    effect(() => {
      const visible = this.visibleState();
      if (!visible) return;
      untracked(() => {
        const log = visible.log;
        if (competesSeen !== null && log.length > competesSeen) {
          this.competeQueue.push(...competeResults(log, competesSeen, visible.seats, visible.players, this.i18n.translator));
          this.showNextCompete();
        }
        competesSeen = log.length;
      });
    });
    // Online nothing waits for the popup, so it gives way when the viewer owes a decision.
    effect(() => {
      const owed = !this.gameService.clockWaitsForPlayback && this.decisionOwed();
      untracked(() => {
        if (!owed) return;
        this.competeQueue.length = 0;
        this.competeDialog?.close();
      });
    });
    // A Resolution Notice opens as soon as the director has one, and the next after it closes.
    effect(() => {
      const first = this.director.notices()[0];
      untracked(() => this.showNotice(first));
    });
    // Online nothing waits for the notice either, so it gives way when the viewer owes a decision.
    effect(() => {
      const owed = !this.gameService.clockWaitsForPlayback && this.decisionOwed();
      untracked(() => {
        if (!owed) return;
        this.director.dropNotices();
        this.noticeDialog?.close();
      });
    });
    inject(DestroyRef).onDestroy(() => this.damageTimers.forEach(clearTimeout));
    // A hold never released would keep playback shut; and no popup opens for a board that is gone.
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.noticeDialog?.close();
      const release = this.releaseCompete;
      this.releaseCompete = null;
      release?.();
    });
    // An action the Tutorial refused closed its window for nothing: the decision is still owed, so the window opens again.
    effect(() => {
      this.gameService.refusals();
      untracked(() => this.reopenOwedDialogs());
    });
    effect(() => {
      const turn = this.startRevealDue();
      untracked(() => (turn === null ? this.closeDialog(this.startRevealDialog) : this.openStartRevealDialog()));
    });
    effect(() => {
      const count = this.discardsDue();
      untracked(() => {
        // Timed out (or otherwise settled): the open dialog has nothing left to ask.
        if (count === 0) this.closeDialog(this.discardDialog);
        else this.openDiscardDialog(count);
      });
    });
    effect(() => {
      const due = this.autoPass();
      untracked(() => {
        if (!due) {
          this.autoPassedFor = null;
          return;
        }
        if (this.autoPassedFor === due.pendingId) return;
        this.autoPassedFor = due.pendingId;
        this.submit(due.action);
      });
    });
    effect(() => {
      const pendingId = this.responseDue();
      untracked(() => {
        if (this.responseDialogFor && this.responseDialogFor !== pendingId) this.closeDialog(this.responseDialog);
        if (pendingId) this.openResponseDialog(pendingId);
      });
    });
    effect(() => {
      const selectionId = this.selectionDue();
      untracked(() => {
        if (this.selectionDialogFor && this.selectionDialogFor !== selectionId) this.closeDialog(this.selectionDialog);
        if (selectionId) this.openSelectionDialog(selectionId);
      });
    });
    effect(() => {
      const arrangementId = this.arrangementDue();
      untracked(() => {
        if (this.arrangeDialogFor && this.arrangeDialogFor !== arrangementId) this.closeDialog(this.arrangeDialog);
        if (arrangementId) this.openArrangeDialog(arrangementId);
      });
    });
    effect(() => {
      const choiceId = this.choiceDue();
      untracked(() => {
        if (this.choiceDialogFor && this.choiceDialogFor !== choiceId) this.closeDialog(this.choiceDialog);
        if (choiceId) this.openChoiceDialog(choiceId);
      });
    });
  }

  protected readonly activeSeatId = this.gameService.activeSeatId;
  // The state at the moment playback shows.
  protected readonly visibleState = this.director.displayedState;
  // The seats a resolution is about, from the plays the director shows; cleared once the centre empties.
  private readonly centre = signal<ResolutionCentre>(NO_CENTRE);
  // Seats outside the resolution dim only while a card is on show, as long as the card itself.
  protected readonly resolving = computed(() => this.director.current()?.visual?.kind === 'play');
  // The hit and chain animations on show, per seat; they end on their own and never hold playback.
  protected readonly damageEffects = signal<Partial<Record<string, ShownDamage>>>({});
  private damageSeq = 0;

  private showDamage(effects: readonly { seatId: string; image: ShownDamage['image'] }[]): void {
    for (const { seatId, image } of effects) {
      const id = ++this.damageSeq;
      this.damageEffects.update((shown) => ({ ...shown, [seatId]: { id, image } }));
      const timer = setTimeout(() => {
        this.damageTimers.delete(timer);
        this.damageEffects.update((shown) => {
          if (shown[seatId]?.id !== id) return shown;
          const { [seatId]: _gone, ...rest } = shown;
          return rest;
        });
      }, spriteDurationMs(image));
      this.damageTimers.add(timer);
    }
  }
  private readonly damageTimers = new Set<ReturnType<typeof setTimeout>>();

  protected readonly seatCueMap = computed((): Partial<Record<string, SeatCue>> => seatCues(this.director.current(), this.centre(), this.i18n.translator));
  // The seat whose turn or answer the board shows: the active one, or once the game is over, the viewer's, while the
  // last moves play out before Game Over.
  protected readonly shownSeatId = computed(() => this.activeSeatId() ?? (this.gameService.state()?.result ? this.gameService.humanSeatId() : null));
  // The result, once playback has shown the moves that led to it.
  protected readonly gameOver = computed(() => (this.director.idle() ? (this.gameService.state()?.result ?? null) : null));
  // The screen stays on while the game runs (a phone would otherwise lock while the player waits), and is let go at
  // Game Over and when the board closes.
  private readonly wakeLock = inject(ScreenWakeLock);
  private readonly holdScreen = effect(() => {
    const running = this.gameService.state() !== null && !this.gameService.state()!.result && !this.gameOver();
    if (running) this.wakeLock.hold();
    else this.wakeLock.release();
  });
  private readonly releaseScreenOnLeave = inject(DestroyRef).onDestroy(() => this.wakeLock.release());
  protected readonly lastError = this.gameService.lastError;

  // The judgment on show, read off the table's public view: it is for every seat. Null when there is none.
  private readonly judgmentView = computed(() => {
    const state = this.gameService.publicState();
    return state ? judgmentDescription(state, this.gameService.registry, this.i18n.translator) : null;
  });

  // The notice countdown belongs to the judgment still on the table. A sequence finishing after the
  // table has moved on does not show the next decision's clock.
  private readonly judgmentCountdown = computed(() => {
    const view = this.judgmentView();
    const shown = this.shownJudgment();
    return !!view && !!shown && view.key === shown.key;
  });

  // Whether playback has reached the judgment. The fold never carries a judgment, so the displayed state
  // shows one only once playback is idle; a judgment after another must not open on the old one's view.
  private readonly judgmentReached = computed(() => !this.director.displayedState() || this.director.idle());

  // A decision the viewer owes now, as the engine describes it (describeDecision, as DecisionTimer uses it): not
  // their own free Play Phase.
  private readonly decisionOwed = computed(() => {
    const state = this.gameService.state();
    const seatId = this.gameService.humanSeatId();
    if (!state || !seatId) return false;
    const decision = describeDecision(state, seatId, this.gameService.legalActions(), '');
    return !!decision && decision.kind !== 'play';
  });

  // The skill decision the Judgment popup waits on, as the viewer sees it: the engine's own question for the asked
  // seat, a waiting line for the others.
  private readonly judgmentDecisionView = computed(() => {
    const state = this.visibleState() ?? this.gameService.publicState();
    const viewer = this.viewerSeatId();
    if (!state || !viewer) return null;
    return judgmentDecision(state, viewer, this.legalActions(), this.i18n.translator);
  });

  // What the board's action list offers: the acknowledgement of a judgment is the popup's, not a button on the board.
  protected readonly boardActions = computed(() => this.legalActions().filter((a) => a.kind !== 'AcknowledgeJudgmentAction'));

  // Everything is public at game over, so the full local state is safe to show.
  protected readonly finalSeats = computed(() => {
    const state = this.gameService.state();
    return state ? finalSeatViews(state) : [];
  });

  // Whose chair the table is seen from: always the player's own seat.
  protected readonly viewerSeatId = this.gameService.humanSeatId;

  // The viewer's own hand, shown full-size below the table.
  protected readonly ownHand = computed<CardInstance[]>(() => {
    const visible = this.visibleState();
    const seatId = this.viewerSeatId();
    const seat = visible?.seats.find((s) => s.id === seatId);
    if (!visible || !seat) return [];
    return visible.zones.find((z) => z.id === seat.hand.zoneId)?.cards ?? [];
  });

  // The cards under the viewer's own Treasure: shown and played beside the hand, but no hand cards.
  protected readonly ownUnder = computed<CardInstance[]>(() => this.zoneCards(this.viewerSeat()?.underTreasure?.zoneId ?? ''));
  private readonly ownTreasureName = computed(() => treasureName(wornTreasure(this.zoneCards(this.viewerSeat()?.equipped.zoneId ?? '')), this.i18n.translator));
  protected readonly underLabel = computed(() => this.i18n.t('hand.under', { treasure: this.ownTreasureName(), n: this.ownUnder().length }));

  // The window that lists them, closed with the board.
  private treasureDialog: MatDialogRef<TreasureCardsDialog> | null = null;
  private readonly closeTreasureOnLeave = inject(DestroyRef).onDestroy(() => this.treasureDialog?.close());
  protected openTreasureCards(): void {
    this.treasureDialog = openTreasureCards(this.dialog, { cards: this.ownUnder, treasure: this.ownTreasureName });
  }

  // The window with a seat's details, as on a phone, closed with the board.
  private seatDetails: MatDialogRef<SeatDetailsDialog> | null = null;
  private readonly closeSeatDetailsOnLeave = inject(DestroyRef).onDestroy(() => this.seatDetails?.close());
  protected openSeatDetails(seatId: string): void {
    const opened = this.visibleState();
    if (!opened) return;
    const state = computed(() => this.visibleState() ?? opened);
    this.seatDetails = this.dialog.open<SeatDetailsDialog, SeatDetailsData>(SeatDetailsDialog, { data: { state, registry: this.gameService.registry, seatId, viewerSeatId: this.viewerSeatId() }, width: 'min(92vw, 560px)' });
  }

  // The besieged seats on the state the board shows.
  protected readonly besieged = computed(() => {
    const visible = this.visibleState();
    return visible ? besiegedSeatIds(visible, this.gameService.registry) : new Set<string>();
  });

  protected readonly bigKingdoms = computed(() => {
    const visible = this.visibleState();
    return visible ? bigKingdomSeatIds(visible, this.gameService.registry) : new Set<string>();
  });

  // What the game has done to each seat's skills, on the state the board shows. A seat with nothing to say is left out.
  protected readonly seatSkillNotes = computed<ReadonlyMap<string, readonly SkillNote[]>>(() => {
    const visible = this.visibleState();
    const seats = visible?.seats ?? [];
    return new Map(seats.map((seat) => [seat.id, skillNotes(visible!, seat.id, this.gameService.registry)] as const).filter(([, notes]) => notes.length > 0));
  });

  // The hand as it can be used: the viewer's own cards and those borrowed from other hands this turn (Trap).
  protected readonly usableHand = computed<CardInstance[]>(() => {
    const visible = this.visibleState();
    const seatId = this.viewerSeatId();
    return visible && seatId ? [...this.ownHand(), ...borrowedCards(visible, seatId)] : this.ownHand();
  });

  // The viewer's active skills, as buttons on their avatar.
  protected readonly viewerSkills = computed(() => {
    const seat = this.visibleState()?.seats.find((s) => s.id === this.viewerSeatId());
    return seat ? avatarSkills(seat.generals, this.gameService.registry, this.legalActions(), extraSkillsOf(seat, this.gameService.registry), this.i18n.translator, seat.id) : [];
  });

  // The viewer's force colour, which their decision dialogs are themed in.
  private readonly viewerForce = computed(() => seatForce(this.viewerSeat()));
  protected readonly viewerSeat = computed(() => this.visibleState()?.seats.find((s) => s.id === this.viewerSeatId()) ?? null);

  protected dyingOf(seat: Seat): boolean {
    const state = this.visibleState();
    return !!state && isSeatDying(state, seat.id);
  }

  protected zoneCards(zoneId: string): CardInstance[] {
    return this.visibleState()?.zones.find((z) => z.id === zoneId)?.cards ?? [];
  }

  // What each card in a zone counts as, when placed as another card (Country Scene's Capture).
  protected countsAsOf(zoneId: string): Record<string, string> {
    return this.visibleState()?.zones.find((z) => z.id === zoneId)?.countsAs ?? {};
  }

  protected readonly discardPile = computed(() => this.visibleState()?.zones.find((z) => z.kind === 'discardPile'));

  protected readonly actionHistory = computed(() => {
    const visible = this.visibleState();
    return visible ? actionHistory(visible.log, visible.zones, this.gameService.registry, visible.players, visible.seats, this.i18n.translator) : [];
  });

  protected readonly discardHistory = computed(() => {
    const visible = this.visibleState();
    const pile = this.discardPile();
    return visible && pile ? discardHistory(visible.log, pile.id) : [];
  });

  // The revealed seat's own dealt candidates (other seats' are redacted anyway).
  protected readonly selectionCandidates = computed<string[]>(() => {
    const visible = this.visibleState();
    const seatId = this.activeSeatId();
    if (!visible || !seatId) return [];
    return visible.generalSelection?.candidates[seatId] ?? [];
  });

  // Those of the viewer's candidates that have a Lord version in this game.
  protected readonly lordCandidateIds = computed<ReadonlySet<string>>(() => {
    const packs = this.visibleState()?.rules?.addOnPackIds;
    return new Set(this.selectionCandidates().filter((id) => lordVersionOf(id, this.gameService.registry, packs) !== null));
  });

  // The HP the engine says the choosing seat gets on top of its General's printed HP (the Lord at a big Identity table).
  protected readonly selectionHpBonus = computed<number>(() => {
    const seatId = this.activeSeatId();
    return (seatId && this.visibleState()?.generalSelection?.hpBonus?.[seatId]) || 0;
  });

  protected readonly generalChoices = computed<ChooseGeneralsAction[]>(() =>
    // Not held for playback: online, another player's pick arriving must not grey out the choice.
    this.gameService.legalActions().filter((a): a is ChooseGeneralsAction => a.kind === 'ChooseGeneralsAction')
  );

  // An Identity table while seats choose (read off the state, not decided here).
  protected readonly identitySelection = computed(() => {
    const visible = this.visibleState();
    return !!visible && visible.phase === 'GeneralSelection' && isIdentityState(visible);
  });

  // The Lord is choosing alone (the other seats wait for the Lord's pick, which stays hidden until the game starts).
  protected readonly lordChoosing = computed(() => this.visibleState()?.generalSelection?.firstSeatId !== undefined);

  // The viewer's own role while seats choose, read from their own redacted view (which keeps only it). Undefined in
  // Guozhan.
  protected readonly viewerRole = computed(() => {
    const visible = this.visibleState();
    const seatId = this.viewerSeatId();
    return visible && seatId ? roleOf(visible, seatId) : undefined;
  });

  // Online only: the General Selection panel's rows, with names.
  protected readonly rosterRows = computed<SelectionRosterRow[] | null>(() => this.gameService.selectionRoster()?.map((entry) => ({ ...entry, name: this.nameOf(entry.seatId) })) ?? null);

  protected nameOf(seatId: string): string {
    return seatName(this.gameService.state()?.players ?? [], seatId, this.i18n.translator);
  }

  private noticeDialog: MatDialogRef<ResolutionNoticeDialog> | null = null;

  // Opens the Resolution Notice, themed in the Force of the seat that caused it. It closes itself after 3
  // seconds, and the director then lets go of playback and offers the next.
  private showNotice(content: ResolutionNoticeContent | undefined): void {
    if (!content || this.noticeDialog || this.destroyed) return;
    if (!this.gameService.clockWaitsForPlayback && this.decisionOwed()) {
      this.director.dropNotices();
      return;
    }
    const state = this.director.displayedState() ?? this.visibleState();
    if (!state) return;
    const ref = openForceDialog<ResolutionNoticeDialog, ResolutionNoticeDialogData>(this.dialog, ResolutionNoticeDialog, noticeForce(content, state), {
      data: { content, state },
      width: 'min(92vw, 520px)',
      autoFocus: 'dialog',
      disableClose: true,
    });
    this.noticeDialog = ref;
    ref.afterClosed().subscribe(() => {
      this.noticeDialog = null;
      this.director.dismissNotice();
    });
  }

  private readonly competeQueue: CompeteResult[] = [];
  private competeDialog: MatDialogRef<CompeteDialog> | null = null;
  private releaseCompete: (() => void) | null = null;
  private destroyed = false;

  // Opens the next waiting Compete popup, themed in its source General's Force. Locally playback
  // waits while it is open; online it does not, and none opens over a decision the viewer owes.
  private showNextCompete(): void {
    if (this.competeDialog || this.destroyed) return;
    const online = !this.gameService.clockWaitsForPlayback;
    if (online && this.decisionOwed()) this.competeQueue.length = 0;
    const next = this.competeQueue.shift();
    if (!next) return;
    const ref = openForceDialog<CompeteDialog, CompeteResult>(this.dialog, CompeteDialog, next.force, { data: next, width: 'min(92vw, 520px)', autoFocus: 'dialog' });
    this.competeDialog = ref;
    this.releaseCompete = online ? null : this.director.hold();
    ref.afterClosed().subscribe(() => {
      this.competeDialog = null;
      // The next popup takes its own hold before this one lets go, so playback does not slip between them.
      const release = this.releaseCompete;
      this.releaseCompete = null;
      this.showNextCompete();
      release?.();
    });
  }

  // The text that describes a decision (its prompt, option labels and the Compete result's
  // names) is built when the dialog opens, in the language then on: the open* methods run
  // untracked. A dialog's own fixed words do follow a switch, but dialogs are modal, so the
  // toolbar cannot be reached while one is open, except while one is minimized: then the
  // decision is rebuilt (rebuildMinimizedDecision).
  // The Discard phase in one step: the dialog returns exactly `count` cards,
  // each submitted as the engine's own legal DiscardCardAction.
  private openDiscardDialog(count: number): void {
    if (this.discardDialog) return;
    // Own hand cards only: a borrowed card (Trap) can be used, never discarded.
    const hand = this.ownHand();
    // A timeout discards the ticked cards, topped up from the start of the hand.
    const timeoutChoice = (ticked: string[]) => {
      const fill = hand.map((c) => c.instanceId).filter((id) => !ticked.includes(id));
      const ids = [...ticked, ...fill].slice(0, count);
      const legal = this.gameService.legalActions().filter((a): a is DiscardCardAction => a.kind === 'DiscardCardAction');
      this.timer.setTimeoutChoice(ids.map((id) => legal.find((a) => a.cardInstanceId === id)).filter((a): a is DiscardCardAction => !!a));
    };
    const ref = openForceDialog<DiscardDialog, DiscardDialogData, string[]>(this.dialog, DiscardDialog, this.viewerForce(), {
      data: { cards: hand, count, chosenChanged: timeoutChoice },
      width: 'min(92vw, 640px)',
      disableClose: true,
    });
    this.discardDialog = ref;
    ref.beforeClosed().subscribe((ids) => {
      this.discardDialog = null;
      const legal = this.gameService.legalActions().filter((a): a is DiscardCardAction => a.kind === 'DiscardCardAction');
      const actions = (ids ?? []).map((id) => legal.find((a) => a.cardInstanceId === id)).filter((a): a is DiscardCardAction => !!a);
      if (actions.length > 0) this.gameService.submitAll(actions);
    });
  }

  private reopenOwedDialogs(): void {
    if (this.startRevealDue() !== null) this.openStartRevealDialog();
    const discards = this.discardsDue();
    if (discards > 0) this.openDiscardDialog(discards);
    const pendingId = this.responseDue();
    if (pendingId) this.openResponseDialog(pendingId);
  }

  // The start of the viewer's turn: tick the hidden Generals to reveal, Confirm. The engine's plain
  // ConfirmRevealsAction template is submitted with the ticked slots, or its Lord template, when it offers one and that is ticked.
  private openStartRevealDialog(): void {
    const seat = this.viewerSeat();
    const templates = this.legalActions().filter((a): a is Extract<Action, { kind: 'ConfirmRevealsAction' }> => a.kind === 'ConfirmRevealsAction');
    const template = templates.find((a) => !a.asLord);
    const lordTemplate = templates.find((a) => a.asLord);
    if (this.startRevealDialog || !seat?.generals || !template) return;
    const tr = this.i18n.translator;
    const generals = seat.generals;
    const options = generalSlots(generals)
      .filter((slot) => !generals[slot]!.revealed)
      .map((slot) => ({ slot, slotLabel: tr(slot === 'main' ? 'startReveal.main' : 'startReveal.deputy'), name: generalDisplayName(generals[slot]!.generalDefinitionId, tr), generalId: generals[slot]!.generalDefinitionId }));
    const lordId = lordTemplate ? lordVersionOf(generals.main.generalDefinitionId, this.gameService.registry, this.visibleState()?.rules?.addOnPackIds) : null;
    const ref = openForceDialog<StartRevealDialog, StartRevealDialogData, StartRevealPick[]>(this.dialog, StartRevealDialog, this.viewerForce(), {
      data: { options, ...(lordId ? { lord: { generalId: lordId, name: generalDisplayName(lordId, tr) } } : {}) },
      width: 'min(92vw, 480px)',
      disableClose: true,
    });
    this.startRevealDialog = ref;
    ref.beforeClosed().subscribe((picks) => {
      this.startRevealDialog = null;
      if (!picks) return;
      const deputy = picks.filter((pick) => pick === 'deputy');
      if (lordTemplate && picks.includes('lord')) this.submit({ ...lordTemplate, slots: [...lordTemplate.slots, ...deputy] });
      else this.submit({ ...template, slots: [...picks.filter((pick) => pick === 'main'), ...deputy] });
    });
  }

  // Opens the judgment popup, or keeps the one already open on the description it is playing.
  // It reads that description live, so a replacement or a language switch updates it in place.
  // It closes when the engine's notice clock runs out, and not before its own sequence has finished.
  private openJudgmentDialog(resumed = this.rebuilding): void {
    const description = this.shownJudgment();
    if (this.judgmentDialog || !description) return;
    const data: JudgmentDialogData = {
      description: this.shownJudgment,
      decision: this.judgmentDecisionView,
      choose: (action) => this.submit(action),
      // A skill's decision whether to change the card is not remembered for a timeout: running out declines it.
      resumed,
      done: () => this.finishJudgmentSequence(),
      showCountdown: this.judgmentCountdown,
    };
    const ref = openForceDialog<JudgmentDialog, JudgmentDialogData>(this.dialog, JudgmentDialog, description.force, { data, width: 'min(92vw, 560px)', disableClose: true });
    this.judgmentDialog = ref;
    ref.beforeClosed().subscribe(() => (this.judgmentDialog = null));
  }

  // The stage has played the card and the outcome. A close that arrived during the beats can proceed.
  private finishJudgmentSequence(): void {
    this.judgmentSequenceDone = true;
    // The open that created the stage may still be assigning the ref (reduced motion finishes at once).
    if (!this.judgmentDialog) return;
    this.syncJudgmentDialog(this.judgmentView(), this.judgmentReached());
  }

  // Shows the judgment playback has reached. While a settled sequence is still playing, a later state
  // (the judgment leaving the table, or the next judgment) waits: the open stage keeps its beats.
  private syncJudgmentDialog(view: JudgmentDescription | null, reached: boolean): void {
    const shown = this.shownJudgment();
    const playing = !!this.judgmentDialog && !!shown && !this.judgmentSequenceDone;
    if (playing && view && view.key === shown.key) {
      this.shownJudgment.set(view);
      return;
    }
    if (playing && shown.settled) return;
    if (this.judgmentDialog && keepsChainPopupOpen(shown, reached)) return;
    if (!view || !reached) {
      this.judgmentSequenceDone = true;
      this.shownJudgment.set(null);
      this.closeDialog(this.judgmentDialog);
      return;
    }
    if (!shown || shown.key !== view.key) this.judgmentSequenceDone = false;
    this.shownJudgment.set(view);
    this.openJudgmentDialog();
  }

  // Closes the minimized decision dialog and opens its pending decision again in the current
  // language, minimized again once it has opened.
  private rebuildMinimizedDecision(): void {
    const old = this.dock.dismiss();
    if (!old) return;
    // The Judgment popup the closing triggers a rebuild of (here or by its own effect) picks up where it was.
    this.rebuilding = true;
    old.afterClosed().subscribe(() => {
      const count = this.discardsDue();
      if (count > 0) this.openDiscardDialog(count);
      if (this.judgmentView()) this.openJudgmentDialog();
      for (const [id, open] of [
        [this.responseDue(), (i: string) => this.openResponseDialog(i)],
        [this.selectionDue(), (i: string) => this.openSelectionDialog(i)],
        [this.arrangementDue(), (i: string) => this.openArrangeDialog(i)],
        [this.choiceDue(), (i: string) => this.openChoiceDialog(i)],
      ] as const) {
        if (id) open(id);
      }
      this.rebuilding = false;
      const fresh = this.dialog.openDialogs.at(-1);
      if (!fresh) return;
      // Hidden from the moment it exists, so it never flashes; registered with the dock (title,
      // banner) as soon as its content has rendered, through its own Minimize button.
      fresh.addPanelClass('decision-minimized');
      afterNextRender(() => (document.getElementById(fresh.id)?.querySelector('button.minimize') as HTMLButtonElement | null)?.click(), { injector: this.injector });
    });
  }

  // Opens the Response dialog for one response window; the chosen action
  // (a RespondAction, or the PassAction for No Response) is the engine's own.
  private openResponseDialog(pendingId: string): void {
    const visible = this.visibleState();
    const seatId = this.viewerSeatId();
    if (this.responseDialogFor === pendingId || !visible || !seatId) return;
    const description = describeResponse(visible, seatId, (effect) => this.gameService.previewEffect(visible, effect), this.i18n.translator, (card) => handCardBarred(visible, seatId, card, this.gameService.registry));
    const legal = this.legalActions();
    const noResponse = legal.find((a) => a.kind === 'PassAction');
    if (!description || !noResponse) return;
    // Under the Treasure as well as in the hand, and borrowed: the engine takes an answer from any of them.
    const usable = [...this.usableHand(), ...this.ownUnder()];
    const cards: ResponseOption[] = legal.flatMap((action) => {
      if (action.kind !== 'RespondAction') return [];
      const card = usable.find((c) => c.instanceId === action.cardInstanceId);
      return card ? [{ id: card.instanceId, action, card, label: ResponseDialog.cardLabel(card, this.i18n.translator) }] : [];
    });
    const skills: ResponseOption[] = legal.flatMap((action, i) =>
      action.kind === 'UseConversionAction' ? [{ id: `convert-${i}`, action, label: conversionLabel(action, visible, this.gameService.registry, this.i18n.translator) }] : []
    );
    this.responseDialogFor = pendingId;
    const ref = openForceDialog<ResponseDialog, ResponseDialogData, Action>(this.dialog, ResponseDialog, this.viewerForce(), {
      data: { description, cards, skills, noResponse, startOnNoResponse: startsOnNoResponse(visible) },
      width: 'min(92vw, 520px)',
      disableClose: true,
    });
    this.responseDialog = ref;
    ref.beforeClosed().subscribe((action) => {
      this.responseDialogFor = null;
      this.responseDialog = null;
      if (action) this.submit(action);
    });
  }

  // Opens the Choice dialog (Steal, Break, Harvest) for one pending choice;
  // the picked action is the engine's own ChooseOptionAction.
  private openChoiceDialog(choiceId: string): void {
    const visible = this.visibleState();
    const seatId = this.viewerSeatId();
    const choice = visible?.pendingChoice;
    if (this.choiceDialogFor === choiceId || !visible || !choice || !seatId) return;
    // A "may": the Ask window instead.
    const ask = describeAsk(visible, seatId, this.legalActions(), this.i18n.translator, this.gameService.registry);
    if (ask) {
      this.choiceDialogFor = choiceId;
      const ref = openForceDialog<AskDialog, AskDialogData, Action>(this.dialog, AskDialog, this.viewerForce(), { data: { description: ask }, width: 'min(92vw, 480px)', disableClose: true });
      this.choiceDialog = ref;
      ref.beforeClosed().subscribe((action) => {
        this.choiceDialogFor = null;
        this.choiceDialog = null;
        if (action) this.submit(action);
      });
      return;
    }
    const description = describeChoice(visible, seatId, this.i18n.translator);
    if (!description) return;
    const options = choiceDialogOptions(choice.options, this.legalActions(), visible.players, description.declineLabel, visible.seats, this.i18n.translator);
    this.choiceDialogFor = choiceId;
    const ref = openForceDialog<ChoiceDialog, ChoiceDialogData, Action>(this.dialog, ChoiceDialog, this.viewerForce(), {
      data: { description, options, pickedChanged: (action) => this.timer.setTimeoutChoice([action]) },
      width: 'min(92vw, 640px)',
      disableClose: true,
    });
    this.choiceDialog = ref;
    ref.beforeClosed().subscribe((action) => {
      this.choiceDialogFor = null;
      this.choiceDialog = null;
      if (action) this.submit(action);
    });
  }

  // Opens the Selection dialog for one pending selection; it closes with the
  // engine's SelectAction (ids filled) or its CancelSelectionAction.
  private openSelectionDialog(selectionId: string): void {
    const visible = this.visibleState();
    const seatId = this.viewerSeatId();
    if (this.selectionDialogFor === selectionId || !visible || !seatId) return;
    const description = describeSelection(visible, seatId, this.legalActions(), this.i18n.translator);
    if (!description) return;
    this.selectionDialogFor = selectionId;
    const ref = openForceDialog<SelectionDialog, SelectionDialogData, Action>(this.dialog, SelectionDialog, this.viewerForce(), {
      data: { description, pickedChanged: (action) => this.timer.setTimeoutChoice([action]), shown: this.blazeShown(visible) },
      width: 'min(92vw, 640px)',
      disableClose: true,
    });
    this.selectionDialog = ref;
    ref.beforeClosed().subscribe((action) => {
      this.selectionDialogFor = null;
      this.selectionDialog = null;
      if (action) this.submit(action);
    });
  }

  // The Blaze card the target showed, with its caption, when the experiment is on and the selection is Blaze's discard.
  private blazeShown(visible: GameState): SelectionDialogData['shown'] {
    if (!this.flags.showBlazeCard) return undefined;
    const found = blazeShownCard(visible);
    if (!found) return undefined;
    return { card: found.card, caption: this.i18n.translator('selection.blazeShown', { seat: seatName(visible.players, found.seatId, this.i18n.translator) }) };
  }

  // Opens the Arrange dialog for one pending arrangement; it closes with the
  // engine's ArrangeCardsAction filled in.
  private openArrangeDialog(arrangementId: string): void {
    const visible = this.visibleState();
    const seatId = this.viewerSeatId();
    if (this.arrangeDialogFor === arrangementId || !visible || !seatId) return;
    const description = describeArrangement(visible, seatId, this.legalActions(), this.i18n.translator);
    if (!description) return;
    this.arrangeDialogFor = arrangementId;
    const ref = openForceDialog<ArrangeDialog, ArrangeDialogData, Action>(this.dialog, ArrangeDialog, this.viewerForce(), {
      data: { description, arrangedChanged: (action) => this.timer.setTimeoutChoice([action]) },
      width: 'min(92vw, 720px)',
      disableClose: true,
    });
    this.arrangeDialog = ref;
    ref.beforeClosed().subscribe((action) => {
      this.arrangeDialogFor = null;
      this.arrangeDialog = null;
      if (action) this.submit(action);
    });
  }

  // Closes a dialog without an answer (its decision has already been made).
  private closeDialog(ref: MatDialogRef<unknown, unknown> | null): void {
    ref?.close(undefined);
  }

  submit(action: Action): void {
    this.gameService.submit(action);
  }

  dismissError(): void {
    this.gameService.clearError();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.layout.closePanel();
  }

  goToSetup(): void {
    this.router.navigateByUrl('/setup');
  }
}
