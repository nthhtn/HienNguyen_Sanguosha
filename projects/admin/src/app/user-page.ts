import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdminGameRow, AdminProfile, ProfileMode } from 'protocol';
import { AdminApi, errorMsg } from './api';
import { Directory } from './directory';
import { I18n } from './i18n/i18n.service';
import type { MessageKey } from './i18n/messages';
import { TMsgPipe, TPipe, type Msg } from './i18n/t.pipe';
import { GeneralPicture } from './general-picture';
import { generalImage, generalName } from './names';
import { StatsView } from './stats-view';

const MODES: readonly { id: ProfileMode; label: MessageKey }[] = [
  { id: 'all', label: 'admin.detail.mode.all' },
  { id: 'solo', label: 'admin.detail.mode.solo' },
  { id: 'online', label: 'admin.detail.mode.online' },
];

// One user's page: the Stats section and, below it, the History. Presentation only: the server counts every number.
@Component({
  selector: 'adm-user-page',
  imports: [RouterLink, GeneralPicture, StatsView, TPipe, TMsgPipe],
  styleUrl: './user-page.css',
  template: `
    <article class="user-page">
      <a class="back" routerLink="/">{{ 'admin.page.back' | t }}</a>
      @if (user(); as current) {
        <header>
          <h2>{{ current.displayName }}</h2>
          <p class="meta">{{ kindLabel() | t }}@if (current.email) { {{ current.email }} }</p>
        </header>

        <section class="stats-section">
          <h3 class="section-title">{{ 'admin.page.stats' | t }}</h3>
          <div class="modes" role="group" [attr.aria-label]="'admin.detail.modes' | t">
            @for (item of modes; track item.id) {
              <button type="button" [class.active]="mode() === item.id" [attr.aria-pressed]="mode() === item.id" (click)="mode.set(item.id)">{{ item.label | t }}</button>
            }
          </div>
          @if (profileError()) {
            <p class="error" role="alert">{{ profileError() | tm }}</p>
          }
          @if (profile(); as stats) {
            <adm-stats-view [stats]="stats" [names]="directory.names()" />
          } @else if (!profileError()) {
            <p class="loading">{{ 'admin.detail.loading' | t }}</p>
          }
        </section>

        <section class="history-section">
          <h3 class="section-title">{{ 'admin.page.history' | t }}</h3>
          @if (gamesError()) {
            <p class="error" role="alert">{{ gamesError() | tm }}</p>
          }
          @if (games(); as list) {
            @if (list.length === 0) {
              <p class="empty">{{ 'admin.detail.empty' | t }}</p>
            } @else {
              <div class="history-wrap">
                <table class="records history">
                  <thead>
                    <tr>
                      <th>{{ 'admin.detail.finished' | t }}</th>
                      <th>{{ 'admin.detail.mode' | t }}</th>
                      <th>{{ 'admin.detail.result' | t }}</th>
                      <th>{{ 'admin.detail.generals' | t }}</th>
                      <th>{{ 'admin.detail.players' | t }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (game of list; track game.gameId) {
                      <tr>
                        <td>{{ dateTime(game.finishedAt) }}</td>
                        <td>{{ deckName(game.deck) }}</td>
                        <td>{{ outcomeLabel(game.outcome) }}</td>
                        <td>
                          @for (general of generalsOf(game); track general.id; let last = $last) {
                            <span class="general"><adm-general-picture [src]="general.image" alt="" />{{ general.name }}</span>@if (!last) {<span>, </span>}
                          }
                        </td>
                        <td>{{ playersOf(game) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          } @else if (!gamesError()) {
            <p class="loading">{{ 'admin.detail.loading' | t }}</p>
          }
        </section>
      } @else {
        <p class="not-found">{{ 'admin.page.notFound' | t }}</p>
      }
    </article>
  `,
})
export class UserPage {
  private readonly api = inject(AdminApi);
  private readonly i18n = inject(I18n);
  protected readonly directory = inject(Directory);

  // The route's `:id`.
  readonly id = input.required<string>();

  protected readonly modes = MODES;
  readonly mode = signal<ProfileMode>('all');
  readonly profile = signal<AdminProfile | null>(null);
  readonly games = signal<AdminGameRow[] | null>(null);
  // Each section owns its request and its error.
  readonly profileError = signal<Msg | null>(null);
  readonly gamesError = signal<Msg | null>(null);
  // The user, from the directory; undefined for an id that is not in the list.
  protected readonly user = computed(() => this.directory.find(this.id()));
  protected readonly kindLabel = computed<MessageKey>(() => (this.user()?.kind === 'guest' ? 'admin.kind.guest' : 'admin.kind.registered'));

  // Only the newest request's answer is applied, so a slow answer for the previous user or mode never replaces the current one.
  private profileSeq = 0;
  private gamesSeq = 0;

  constructor() {
    effect(() => {
      const id = this.id();
      const mode = this.mode();
      const known = this.user() !== undefined;
      untracked(() => void this.loadProfile(known ? id : null, mode));
    });
    effect(() => {
      const id = this.id();
      const known = this.user() !== undefined;
      untracked(() => void this.loadGames(known ? id : null));
    });
  }

  // A null id (a user that is not in the list) makes no request.
  private async loadProfile(id: string | null, mode: ProfileMode): Promise<void> {
    const seq = ++this.profileSeq;
    this.profile.set(null);
    this.profileError.set(null);
    if (id === null) return;
    try {
      const result = await this.api.profile(id, mode);
      if (seq === this.profileSeq) this.profile.set(result);
    } catch (err) {
      if (seq === this.profileSeq) this.profileError.set(errorMsg(err, this.i18n));
    }
  }

  private async loadGames(id: string | null): Promise<void> {
    const seq = ++this.gamesSeq;
    this.games.set(null);
    this.gamesError.set(null);
    if (id === null) return;
    try {
      const result = await this.api.games(id);
      if (seq === this.gamesSeq) this.games.set(result);
    } catch (err) {
      if (seq === this.gamesSeq) this.gamesError.set(errorMsg(err, this.i18n));
    }
  }

  protected deckName(deck: string): string {
    const key = `admin.deck.${deck}`;
    return this.i18n.has(key) ? this.i18n.t(key) : deck;
  }

  // The game's main and deputy General that were shown, each with its name and classic picture.
  protected generalsOf(game: AdminGameRow): { id: string; name: string; image: string | null }[] {
    const names = this.directory.names();
    return [game.mainGeneralId, game.deputyGeneralId]
      .filter((id): id is string => !!id)
      .map((id) => ({ id, name: generalName(names, id, this.i18n.locale()), image: generalImage(names, id) }));
  }

  protected playersOf(game: AdminGameRow): string {
    return game.players.map((player) => player.name).join(', ');
  }

  protected outcomeLabel(outcome: AdminGameRow['outcome']): string {
    return this.i18n.t(outcome === 'win' ? 'admin.result.win' : outcome === 'loss' ? 'admin.result.loss' : 'admin.result.none');
  }

  protected dateTime(at: number): string {
    const locale = this.i18n.locale();
    return new Date(at).toLocaleString(locale === 'en' ? undefined : locale, { dateStyle: 'medium', timeStyle: 'short' });
  }
}
