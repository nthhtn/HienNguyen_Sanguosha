import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import type { AdminGameRow, AdminProfile, AdminUserRow, ProfileMode } from 'protocol';
import { errorMsg } from '../auth/auth.service';
import { I18n } from '../i18n/i18n.service';
import type { MessageKey } from '../i18n/messages';
import { TMsgPipe, type Msg } from '../i18n/msg';
import { TPipe } from '../i18n/t.pipe';
import { generalDisplayName } from '../labels';
import { ProfileStatsView } from '../profile/profile-stats';
import { AdminApi } from './admin-api';
import { sortRecords, type RecordSortKey, type SortDirection } from './admin-table';

type Tab = 'stats' | 'history';
const TABS: readonly { id: Tab; label: MessageKey }[] = [
  { id: 'stats', label: 'profile.tab.stats' },
  { id: 'history', label: 'profile.tab.history' },
];
const MODES: readonly { id: ProfileMode; label: MessageKey }[] = [
  { id: 'all', label: 'profile.mode.all' },
  { id: 'solo', label: 'profile.mode.solo' },
  { id: 'online', label: 'profile.mode.online' },
];
const RECORD_COLUMNS: readonly { key: RecordSortKey; label: MessageKey }[] = [
  { key: 'games', label: 'profile.tile.games' },
  { key: 'wins', label: 'profile.tile.wins' },
  { key: 'losses', label: 'profile.tile.losses' },
  { key: 'winRate', label: 'profile.tile.winRate' },
];

// One user's Profile for the admin: the Stats the player sees, plus a record per game mode and per General, and their History.
// Presentation only: the server counts every number.
@Component({
  selector: 'app-admin-user-detail',
  imports: [ProfileStatsView, TPipe, TMsgPipe],
  styleUrl: './admin-user-detail.css',
  template: `
    <aside class="detail" role="dialog" [attr.aria-label]="user().displayName" (keydown.escape)="closed.emit()">
      <header>
        <div>
          <h2>{{ user().displayName }}</h2>
          <p class="meta">{{ kindLabel() | t }}@if (user().email) { {{ user().email }} }</p>
        </div>
        <button type="button" class="close" (click)="closed.emit()">{{ 'admin.detail.close' | t }}</button>
      </header>

      <div class="tabs" role="tablist" [attr.aria-label]="'profile.tabs' | t">
        @for (item of tabs; track item.id) {
          <button type="button" role="tab" [class.active]="tab() === item.id" [attr.aria-selected]="tab() === item.id" (click)="tab.set(item.id)">{{ item.label | t }}</button>
        }
      </div>

      @switch (tab()) {
        @case ('stats') {
          @if (profileError()) {
            <p class="error" role="alert">{{ profileError() | tm }}</p>
          }
          <div class="modes" role="group" [attr.aria-label]="'profile.mode.aria' | t">
            @for (item of modes; track item.id) {
              <button type="button" [class.active]="mode() === item.id" [attr.aria-pressed]="mode() === item.id" (click)="mode.set(item.id)">{{ item.label | t }}</button>
            }
          </div>
          @if (profile(); as stats) {
            <app-profile-stats [stats]="stats" />
            @if (stats.byMode.length > 0) {
              <h3>{{ 'admin.detail.byMode' | t }}</h3>
              <table class="records by-mode">
                <thead>
                  <tr>
                    <th>{{ 'admin.detail.mode' | t }}</th>
                    @for (column of recordColumns; track column.key) {
                      <th class="num">{{ column.label | t }}</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (row of stats.byMode; track row.deck) {
                    <tr>
                      <td>{{ deckName(row.deck) }}</td>
                      <td class="num">{{ row.games }}</td>
                      <td class="num">{{ row.wins }}</td>
                      <td class="num">{{ row.losses }}</td>
                      <td class="num">{{ percent(row.winRate) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
            @if (stats.allGenerals.length > 0) {
              <h3>{{ 'admin.detail.byGeneral' | t }}</h3>
              <table class="records by-general">
                <thead>
                  <tr>
                    <th>{{ 'admin.detail.general' | t }}</th>
                    @for (column of recordColumns; track column.key) {
                      <th class="num" [attr.aria-sort]="ariaSort(column.key)">
                        <button type="button" (click)="sortGeneralsBy(column.key)">{{ column.label | t }}</button>
                      </th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (row of generals(); track row.generalId) {
                    <tr>
                      <td>{{ generalName(row.generalId) }}</td>
                      <td class="num">{{ row.games }}</td>
                      <td class="num">{{ row.wins }}</td>
                      <td class="num">{{ row.losses }}</td>
                      <td class="num">{{ percent(row.winRate) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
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
              <p class="empty">{{ 'myGames.empty' | t }}</p>
            } @else {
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
            }
          } @else if (!gamesError()) {
            <p class="loading">{{ 'admin.detail.loading' | t }}</p>
          }
        }
      }
    </aside>
  `,
})
export class AdminUserDetail {
  private readonly api = inject(AdminApi);
  private readonly i18n = inject(I18n);

  readonly user = input.required<AdminUserRow>();
  readonly closed = output<void>();

  protected readonly tabs = TABS;
  protected readonly modes = MODES;
  protected readonly recordColumns = RECORD_COLUMNS;
  readonly tab = signal<Tab>('stats');
  readonly mode = signal<ProfileMode>('all');
  readonly profile = signal<AdminProfile | null>(null);
  readonly games = signal<AdminGameRow[] | null>(null);
  // Each request owns its error, shown only on its own tab.
  readonly profileError = signal<Msg | null>(null);
  readonly gamesError = signal<Msg | null>(null);
  private readonly generalSort = signal<{ key: RecordSortKey; direction: SortDirection } | null>(null);
  protected readonly generals = computed(() => {
    const all = this.profile()?.allGenerals ?? [];
    const sort = this.generalSort();
    return sort ? sortRecords(all, sort.key, sort.direction) : all;
  });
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
      if (seq === this.profileSeq) this.profileError.set(errorMsg(err));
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
      if (seq === this.gamesSeq) this.gamesError.set(errorMsg(err));
    }
  }

  protected sortGeneralsBy(key: RecordSortKey): void {
    const current = this.generalSort();
    this.generalSort.set(current?.key === key ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'desc' });
  }

  protected ariaSort(key: RecordSortKey): 'ascending' | 'descending' | null {
    const sort = this.generalSort();
    return sort?.key !== key ? null : sort.direction === 'asc' ? 'ascending' : 'descending';
  }

  protected percent(rate: number | null): string {
    return rate === null ? '—' : `${Math.round(rate * 100)}%`;
  }

  protected deckName(deck: string): string {
    const key = `setup.deck.${deck}` as MessageKey;
    const name = this.i18n.t(key);
    return name === key ? deck : name;
  }

  protected generalName(id: string): string {
    return generalDisplayName(id, this.i18n.translator);
  }

  protected generalsOf(game: AdminGameRow): string {
    return [game.mainGeneralId, game.deputyGeneralId].filter((id): id is string => !!id).map((id) => this.generalName(id)).join(', ');
  }

  protected playersOf(game: AdminGameRow): string {
    return game.players.map((player) => player.name).join(', ');
  }

  protected outcomeLabel(outcome: AdminGameRow['outcome']): string {
    return this.i18n.t(outcome === 'win' ? 'myGames.won' : outcome === 'loss' ? 'myGames.lost' : 'profile.tile.noResult');
  }

  protected dateTime(at: number): string {
    const locale = this.i18n.locale();
    return new Date(at).toLocaleString(locale === 'en' ? undefined : locale, { dateStyle: 'medium', timeStyle: 'short' });
  }
}
