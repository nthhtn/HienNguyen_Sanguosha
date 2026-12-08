import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import type { AdminGameRow, AdminProfile, AdminUserRow, ProfileMode } from 'protocol';
import { AdminApi, errorMsg } from './api';
import { I18n } from './i18n/i18n.service';
import type { MessageKey } from './i18n/messages';
import { TMsgPipe, TPipe, type Msg } from './i18n/t.pipe';
import { generalName, type GeneralNames } from './names';
import { StatsView } from './stats-view';

type Tab = 'stats' | 'history';
const TABS: readonly { id: Tab; label: MessageKey }[] = [
  { id: 'stats', label: 'admin.detail.tab.stats' },
  { id: 'history', label: 'admin.detail.tab.history' },
];
const MODES: readonly { id: ProfileMode; label: MessageKey }[] = [
  { id: 'all', label: 'admin.detail.mode.all' },
  { id: 'solo', label: 'admin.detail.mode.solo' },
  { id: 'online', label: 'admin.detail.mode.online' },
];

// One user's detail: their Stats and their History. Presentation only: the server counts every number.
@Component({
  selector: 'adm-detail',
  imports: [StatsView, TPipe, TMsgPipe],
  styleUrl: './detail.css',
  host: { '(keydown.escape)': 'closed.emit()' },
  template: `
    <aside class="detail" [attr.aria-label]="user().displayName">
      <header>
        <div>
          <h2>{{ user().displayName }}</h2>
          <p class="meta">{{ kindLabel() | t }}@if (user().email) { {{ user().email }} }</p>
        </div>
        <button type="button" class="close" (click)="closed.emit()">{{ 'admin.detail.close' | t }}</button>
      </header>

      <div class="tabs" role="tablist" [attr.aria-label]="'admin.detail.tabs' | t">
        @for (item of tabs; track item.id) {
          <button type="button" role="tab" [class.active]="tab() === item.id" [attr.aria-selected]="tab() === item.id" (click)="tab.set(item.id)">{{ item.label | t }}</button>
        }
      </div>

      @switch (tab()) {
        @case ('stats') {
          @if (profileError()) {
            <p class="error" role="alert">{{ profileError() | tm }}</p>
          }
          <div class="modes" role="group" [attr.aria-label]="'admin.detail.modes' | t">
            @for (item of modes; track item.id) {
              <button type="button" [class.active]="mode() === item.id" [attr.aria-pressed]="mode() === item.id" (click)="mode.set(item.id)">{{ item.label | t }}</button>
            }
          </div>
          @if (profile(); as stats) {
            <adm-stats-view [stats]="stats" [names]="names()" />
          } @else if (!profileError()) {
            <p class="loading">{{ 'admin.detail.loading' | t }}</p>
          }
        }
        @case ('history') {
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
                        <td>{{ generalsOf(game) }}</td>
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
        }
      }
    </aside>
  `,
})
export class Detail {
  private readonly api = inject(AdminApi);
  private readonly i18n = inject(I18n);

  readonly user = input.required<AdminUserRow>();
  readonly names = input<GeneralNames>({});
  readonly closed = output<void>();

  protected readonly tabs = TABS;
  protected readonly modes = MODES;
  readonly tab = signal<Tab>('stats');
  readonly mode = signal<ProfileMode>('all');
  readonly profile = signal<AdminProfile | null>(null);
  readonly games = signal<AdminGameRow[] | null>(null);
  // Each request owns its error, shown only on its own tab.
  readonly profileError = signal<Msg | null>(null);
  readonly gamesError = signal<Msg | null>(null);
  protected readonly kindLabel = computed<MessageKey>(() => (this.user().kind === 'guest' ? 'admin.kind.guest' : 'admin.kind.registered'));

  // Only the newest request's answer is applied, so a slow answer for the previous user or mode never replaces the current one.
  private profileSeq = 0;
  private gamesSeq = 0;

  constructor() {
    effect(() => {
      const id = this.user().id;
      const mode = this.mode();
      untracked(() => void this.loadProfile(id, mode));
    });
    effect(() => {
      const id = this.user().id;
      untracked(() => void this.loadGames(id));
    });
  }

  private async loadProfile(id: string, mode: ProfileMode): Promise<void> {
    const seq = ++this.profileSeq;
    this.profile.set(null);
    this.profileError.set(null);
    try {
      const result = await this.api.profile(id, mode);
      if (seq === this.profileSeq) this.profile.set(result);
    } catch (err) {
      if (seq === this.profileSeq) this.profileError.set(errorMsg(err, this.i18n));
    }
  }

  private async loadGames(id: string): Promise<void> {
    const seq = ++this.gamesSeq;
    this.games.set(null);
    this.gamesError.set(null);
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

  protected generalsOf(game: AdminGameRow): string {
    return [game.mainGeneralId, game.deputyGeneralId]
      .filter((id): id is string => !!id)
      .map((id) => generalName(this.names(), id, this.i18n.locale()))
      .join(', ');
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
