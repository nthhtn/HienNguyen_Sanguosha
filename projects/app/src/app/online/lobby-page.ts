import { Layout } from '../layout.service';
import { SmallScreenNotice } from '../small-screen-notice';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleGroup, MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { FIRST_REVEAL_MIN_SEATS } from 'content';
import type { RoomMemberView, RoomRules, RoomSnapshot } from 'protocol';
import { playerName } from '../labels';
import { LobbySides, sidesNeededParams } from './lobby-sides';
import { ModePicker } from './mode-picker';
import { roomModeLabel, roomPackLabel } from './room-labels';
import { I18n } from '../i18n/i18n.service';
import { TMsgPipe } from '../i18n/msg';
import { TPipe } from '../i18n/t.pipe';
import { BoardChat } from './board-chat';
import { ChatPanel } from './chat-panel';
import { BoardChatState } from './board-chat-state.service';
import { ChatService } from './chat.service';
import { LobbyService } from './lobby.service';
import { OnlineGame } from './online-game';
import { OnlineResult } from './online-result';
import { RemoteDecisionClock, RemoteGameService } from './remote-game.service';
import { RoomsService } from './rooms.service';
import { SocketService } from './socket.service';

// A room over its socket: the lobby (members, host controls, Start Game, Leave Room), the board while a game runs, and how the last game ended.
@Component({
  selector: 'app-lobby-page',
  imports: [ModePicker, LobbySides, NgTemplateOutlet, RouterLink, MatButtonModule, MatButtonToggleModule, MatCardModule, MatCheckboxModule, MatIconModule, OnlineGame, OnlineResult, ChatPanel, BoardChat, SmallScreenNotice, TPipe, TMsgPipe],
  providers: [SocketService, LobbyService, ChatService, BoardChatState, RemoteGameService, RemoteDecisionClock],
  styleUrl: './online-page.css',
  template: `
    @if (game.ending(); as ending) {
      <app-online-result
        [ending]="ending"
        [solo]="lobby.isSolo()"
        [canAct]="lobby.canAct()"
        [youPlayerId]="lobby.you()"
        (backToLobby)="game.dismiss()"
        (playAgain)="lobby.start()"
        (backToRooms)="lobby.leave()"
      />
    } @else if (game.playing()) {
      <div class="game-banners">
        @if (lobby.ended(); as text) {
          <p class="banner ended" role="alert">{{ text | tm }}</p>
        } @else if (lobby.status() === 'reconnecting') {
          <p class="banner reconnecting" role="status">{{ 'lobby.reconnecting' | t }}</p>
        }
        @if (lobby.notice(); as text) {
          <p class="notice" role="status">{{ text | tm }}</p>
        }
      </div>
      <app-online-game />
      @if (!lobby.isSolo()) {
        <app-board-chat [you]="lobby.you()" [canSend]="lobby.canAct()" />
      }
    } @else {
      <div class="online-page">
        <mat-card class="online-card" appearance="raised">
          <mat-card-header>
            <mat-card-title>{{ 'lobby.title' | t }}</mat-card-title>
            @if (lobby.room(); as room) {
              <mat-card-subtitle class="player-count">{{ 'lobby.playerCount' | t: { count: room.members.length, max: room.seatCount } }}</mat-card-subtitle>
            }
          </mat-card-header>
          <mat-card-content>
            @if (lobby.ended(); as text) {
              <p class="banner ended" role="alert">{{ text | tm }}</p>
            } @else if (lobby.status() === 'reconnecting') {
              <p class="banner reconnecting" role="status">{{ 'lobby.reconnecting' | t }}</p>
            }
            @if (lobby.waitingForHost(); as text) {
              <p class="banner waiting" role="status">{{ text | tm }}</p>
            }
            @if (lobby.notice(); as text) {
              <p class="notice" role="status">{{ text | tm }}</p>
            }
            @if (lobby.error(); as text) {
              <p class="error" role="alert">{{ text | tm }}</p>
            }
            @if (lobby.room(); as room) {
              @if (waitingForGame()) {
                <p class="banner waiting-for-game" role="status">{{ 'lobby.waitingForGame' | t }}</p>
              } @else {
                <section class="rules">
                  <h3>{{ 'lobby.rules' | t }}</h3>
                  @if (lobby.isHost()) {
                    <app-mode-picker
                      [offers]="rooms.modes()"
                      [modeId]="room.modeId"
                      [packId]="room.contentPackIds[0]"
                      [addOnPackIds]="room.contentPackIds.slice(1)"
                      [keepCurrent]="true"
                      [disabled]="!lobby.canAct()"
                      (picked)="setSetup($event)"
                      (addOnsPicked)="setAddOns($event)"
                    />
                    <div class="field">
                      <span class="label" id="lobby-seats">{{ 'setup.seats' | t }}</span>
                      <mat-button-toggle-group
                        class="seats"
                        aria-labelledby="lobby-seats"
                        [hideSingleSelectionIndicator]="true"
                        [disabled]="!lobby.canAct()"
                        [value]="room.seatCount"
                        (change)="setSeats($event.value)"
                      >
                        @for (n of seatOptions(); track n) {
                          <mat-button-toggle [value]="n">{{ n }}</mat-button-toggle>
                        }
                      </mat-button-toggle-group>
                    </div>
                    @if (room.modeId === 'guozhan') {
                      <mat-checkbox class="first-reveal" [disabled]="true" [checked]="room.seatCount >= firstRevealMinSeats">
                        {{ 'setup.firstReveal' | t }}
                      </mat-checkbox>
                    }
                  } @else {
                    <p class="rules-summary">{{ rulesSummary() }}</p>
                  }
                </section>
                <section class="players">
                  <h3>{{ 'lobby.players' | t }}</h3>
                  <ng-template #memberRow let-member>
                    <mat-icon aria-hidden="true">{{ member.kind === 'bot' ? 'smart_toy' : 'person' }}</mat-icon>
                    <span class="name">{{ memberName(member) }}</span>
                    @if (member.playerId === room.hostPlayerId) {
                      <span class="badge host">{{ 'lobby.host' | t }}</span>
                    }
                    @if (member.playerId === lobby.you()) {
                      <span class="badge you">{{ 'lobby.you' | t }}</span>
                    }
                    @if (member.kind === 'bot') {
                      @if (!member.botNameId) {
                        <span class="badge bot">{{ 'lobby.bot' | t }}</span>
                      }
                    } @else if (!member.isRegistered) {
                      <span class="badge guest">{{ 'lobby.guest' | t }}</span>
                    }
                    @if (member.kind === 'human' && !member.connected) {
                      <span class="badge away">{{ 'lobby.away' | t }}</span>
                    }
                    @if (lobby.isHost() && member.playerId !== lobby.you()) {
                      @if (member.kind === 'human' && member.isRegistered) {
                        <button mat-button type="button" class="make-host" [disabled]="!lobby.canAct()" (click)="lobby.makeHost(member.playerId)">{{ 'lobby.makeHost' | t }}</button>
                      }
                      <button mat-button type="button" class="remove" [disabled]="!lobby.canAct()" (click)="lobby.removePlayer(member.playerId)">{{ 'lobby.remove' | t }}</button>
                    }
                  </ng-template>
                  @if (lobby.sides(); as sides) {
                    <app-lobby-sides
                      [sides]="sides"
                      [members]="room.members"
                      [row]="memberRow"
                      [canMove]="canMove"
                      [disabled]="!lobby.canAct()"
                      (move)="lobby.setSide($event.playerId, $event.side)"
                    />
                  } @else {
                    <ul class="member-list">
                      @for (member of room.members; track member.playerId) {
                        <li class="member" [class.away]="member.kind === 'human' && !member.connected">
                          <ng-container [ngTemplateOutlet]="memberRow" [ngTemplateOutletContext]="{ $implicit: member }" />
                        </li>
                      }
                    </ul>
                  }
                  @if (lobby.canStart() && isFull() === false) {
                    <p class="hint start-hint">{{ 'lobby.fillSeats' | t }}</p>
                  } @else if (lobby.canStart() && !lobby.sidesReady()) {
                    <p class="hint start-hint">{{ 'lobby.sidesNeeded' | t: sideCounts() }}</p>
                  }
                </section>
              }
              @if (!lobby.isSolo()) {
                <section class="chat">
                  <h3>{{ 'lobby.chat' | t }}</h3>
                  <app-chat-panel [you]="lobby.you()" [canSend]="lobby.canAct()" />
                </section>
              }
            } @else if (!lobby.ended()) {
              <p class="loading">{{ 'lobby.connecting' | t }}</p>
            }
          </mat-card-content>
          <mat-card-actions align="end">
            @if (lobby.ended()) {
              <a mat-button class="back" routerLink="/rooms">{{ 'rooms.back' | t }}</a>
            } @else {
              @if (lobby.canStart()) {
                <app-small-screen-notice />
                <button mat-flat-button type="button" class="start" [disabled]="!layout.canPlay() || !lobby.canAct() || !isFull() || !lobby.sidesReady()" (click)="lobby.start()">
                  <mat-icon>play_arrow</mat-icon> {{ 'setup.start' | t }}
                </button>
              }
              @if (lobby.sides() && lobby.canArrangeSides() && !waitingForGame()) {
                <button mat-stroked-button type="button" class="shuffle-sides" [disabled]="!lobby.canAct()" (click)="lobby.shuffleSides()">
                  <mat-icon>shuffle</mat-icon> {{ 'lobby.shuffleSides' | t }}
                </button>
              }
              @if (lobby.isHost() && !lobby.isSolo() && !waitingForGame()) {
                <button mat-stroked-button type="button" class="add-bot" [disabled]="!lobby.canAct() || isFull()" (click)="lobby.addBot()">
                  <mat-icon>smart_toy</mat-icon> {{ 'lobby.addBot' | t }}
                </button>
              }
              <button mat-button type="button" class="leave" [disabled]="!lobby.canAct()" (click)="lobby.leave()">{{ 'lobby.leave' | t }}</button>
            }
          </mat-card-actions>
        </mat-card>
      </div>
    }
  `,
})
export class LobbyPage {
  protected readonly lobby = inject(LobbyService);
  protected readonly layout = inject(Layout);
  private readonly i18n = inject(I18n);
  // Injected here so it exists before the first welcome: the socket does not
  // replay, and the panel only renders once the room is known.
  protected readonly chat = inject(ChatService);
  protected readonly game = inject(RemoteGameService);
  protected readonly firstRevealMinSeats = FIRST_REVEAL_MIN_SEATS;
  private readonly seats = viewChild(MatButtonToggleGroup);
  private readonly modePicker = viewChild(ModePicker);
  protected readonly rooms = inject(RoomsService);

  // From the member count (the server refuses fewer seats) up to the limit.
  protected readonly seatOptions = computed(() => {
    const room = this.lobby.room();
    if (!room) return [];
    const from = Math.max(room.seatLimits.min, room.members.length);
    return Array.from({ length: Math.max(0, room.seatLimits.max - from + 1) }, (_, i) => from + i);
  });

  // The room plays but there is no game to show yet: it is starting, being
  // restored, or its end is still being stored. No lobby controls meanwhile.
  protected readonly waitingForGame = computed(() => this.lobby.room()?.status === 'playing');

  protected readonly isFull = computed(() => {
    const room = this.lobby.room();
    return !room || room.members.length >= room.seatCount;
  });

  // The hint's params: each side's name and how many players it needs, in the mode's order.
  protected readonly sideCounts = computed(() => sidesNeededParams(this.lobby.sides() ?? [], this.i18n.translator));

  protected readonly canMove = (member: RoomMemberView): boolean => this.lobby.canMove(member);

  // A bot's name is read in the viewer's language; this follows the language when it changes.
  protected memberName(member: RoomMemberView): string {
    return playerName(member, this.i18n.translator);
  }

  protected readonly rulesSummary = computed(() => {
    const room = this.lobby.room();
    if (!room) return '';
    // The add-on packs follow the base pack; a guest has no picker to see them in.
    const addOns = room.contentPackIds.slice(1).map((id) => roomPackLabel(id, this.i18n.translator));
    const mode = [roomModeLabel(room.modeId, this.i18n.translator), ...addOns].join(' + ');
    const setup = this.i18n.t('lobby.setupSummary', { mode });
    const seats = `${this.i18n.t('lobby.seats', { n: room.seatCount })} · ${setup}`;
    if (room.modeId !== 'guozhan' || room.seatCount < FIRST_REVEAL_MIN_SEATS) return seats;
    return this.i18n.t('lobby.rulesSummary', { seats, state: this.i18n.t(room.rules.firstRevealDraw ? 'lobby.on' : 'lobby.off') });
  });

  constructor() {
    this.lobby.open(inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '');
    // Opened by its link, the lobby has not seen the room list: the host's mode picker needs the server's offers.
    if (!this.rooms.list()) void this.rooms.refresh();
  }

  // The room's deck, from its first content pack (the hint of how many Generals a Guozhan seat is dealt).

  protected setSeats(seatCount: number): void {
    const room = this.lobby.room();
    if (room) void this.lobby.setRules(seatCount, this.rulesOf(room), { modeId: room.modeId, contentPackIds: room.contentPackIds }).then((ok) => ok || this.restoreControls());
  }

  // The host picked a mode and a pack: one change to the room, with the seat count moved into the new mode's limits.
  protected setSetup(pick: { modeId: string; packId: string }): void {
    const room = this.lobby.room();
    if (!room) return;
    const limits = this.rooms.modes().find((offer) => offer.id === pick.modeId)?.seatLimits ?? room.seatLimits;
    const seatCount = Math.min(Math.max(room.seatCount, limits.min), limits.max);
    void this.lobby.setRules(seatCount, this.rulesOf(room), { modeId: pick.modeId, contentPackIds: [pick.packId] }).then((ok) => ok || this.restoreControls());
  }

  // The host ticked or unticked an add-on pack: the base pack stays first, the add-ons follow it.
  protected setAddOns(addOnPackIds: string[]): void {
    const room = this.lobby.room();
    if (!room) return;
    void this.lobby.setRules(room.seatCount, this.rulesOf(room), { modeId: room.modeId, contentPackIds: [room.contentPackIds[0], ...addOnPackIds] }).then((ok) => ok || this.restoreControls());
  }

  // The rules the host can change, in the shape the server takes them.
  private rulesOf(room: RoomSnapshot): RoomRules {
    const { firstRevealDraw } = room.rules;
    return firstRevealDraw === undefined ? {} : { firstRevealDraw };
  }

  // A refused change leaves the snapshot as it was, so the bindings never
  // re-apply: put the controls back to what the server holds.
  private restoreControls(): void {
    const room = this.lobby.room();
    if (!room) return;
    const seats = this.seats();
    if (seats) seats.value = room.seatCount;
    const picker = this.modePicker();
    picker?.modeId.set(room.modeId);
    picker?.packId.set(room.contentPackIds[0] ?? '');
    picker?.addOnPackIds.set(room.contentPackIds.slice(1));
  }
}
