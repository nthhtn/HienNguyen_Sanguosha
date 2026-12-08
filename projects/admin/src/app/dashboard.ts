import { Component, computed, inject, input, signal } from '@angular/core';
import type { AdminUserRow } from 'protocol';
import { AdminApi } from './api';
import { Detail } from './detail';
import { I18n } from './i18n/i18n.service';
import type { MessageKey } from './i18n/messages';
import { TPipe } from './i18n/t.pipe';
import type { GeneralNames } from './names';
import { filterUsers, sortUsers, type KindFilter, type SortDirection, type SortKey } from './table';

interface Column {
  key: SortKey;
  label: MessageKey;
  numeric: boolean;
}

const COLUMNS: readonly Column[] = [
  { key: 'displayName', label: 'admin.col.name', numeric: false },
  { key: 'kind', label: 'admin.col.kind', numeric: false },
  { key: 'email', label: 'admin.col.email', numeric: false },
  { key: 'createdAt', label: 'admin.col.joined', numeric: false },
  { key: 'lastSeenAt', label: 'admin.col.lastSeen', numeric: false },
  { key: 'games', label: 'admin.col.games', numeric: true },
  { key: 'wins', label: 'admin.col.wins', numeric: true },
  { key: 'losses', label: 'admin.col.losses', numeric: true },
  { key: 'noResult', label: 'admin.col.noResult', numeric: true },
  { key: 'winRate', label: 'admin.col.winRate', numeric: true },
  { key: 'eliminated', label: 'admin.col.eliminated', numeric: true },
  { key: 'soloGames', label: 'admin.col.soloGames', numeric: true },
  { key: 'onlineGames', label: 'admin.col.onlineGames', numeric: true },
  { key: 'currentStreak', label: 'admin.col.currentStreak', numeric: true },
  { key: 'bestStreak', label: 'admin.col.bestStreak', numeric: true },
];

const KINDS: readonly { id: KindFilter; label: MessageKey }[] = [
  { id: 'all', label: 'admin.kind.all' },
  { id: 'registered', label: 'admin.kind.registered' },
  { id: 'guest', label: 'admin.kind.guest' },
];

// Every user, registered or guest, with their game stats. Presentation only: the server counts every number.
@Component({
  selector: 'adm-dashboard',
  imports: [TPipe, Detail],
  styleUrl: './dashboard.css',
  template: `
    <section class="dashboard">
      <div class="toolbar">
        <div class="filter" role="group" [attr.aria-label]="'admin.kind.aria' | t">
          @for (item of kinds; track item.id) {
            <button type="button" [attr.aria-pressed]="kind() === item.id" (click)="kind.set(item.id)">{{ item.label | t }}</button>
          }
        </div>
        <span class="count">{{ 'admin.count' | t: { shown: rows().length, total: users().length } }}</span>
      </div>
      @if (users().length === 0) {
        <p class="empty">{{ 'admin.empty' | t }}</p>
      } @else {
        <div class="layout" [class.with-detail]="selected()">
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  @for (column of columns; track column.key) {
                    <th [class.num]="column.numeric" [attr.aria-sort]="ariaSort(column.key)">
                      <button type="button" (click)="sortBy(column)">{{ column.label | t }}</button>
                    </th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (user of rows(); track user.id) {
                  <tr class="user-row" tabindex="0" [class.selected]="selected()?.id === user.id" [attr.aria-current]="selected()?.id === user.id ? 'true' : null" (click)="select(user)" (keydown.enter)="select(user)" (keydown.space)="$event.preventDefault(); select(user)">
                    <td>{{ user.displayName }}</td>
                    <td>{{ kindLabel(user) | t }}</td>
                    <td>{{ user.email ?? '' }}</td>
                    <td>{{ date(user.createdAt) }}</td>
                    <td>{{ dateTime(user.lastSeenAt) }}</td>
                    <td class="num">{{ user.games }}</td>
                    <td class="num">{{ user.wins }}</td>
                    <td class="num">{{ user.losses }}</td>
                    <td class="num">{{ user.noResult }}</td>
                    <td class="num">{{ percent(user.winRate) }}</td>
                    <td class="num">{{ user.eliminated }}</td>
                    <td class="num">{{ user.soloGames }}</td>
                    <td class="num">{{ user.onlineGames }}</td>
                    <td class="num">{{ user.currentStreak }}</td>
                    <td class="num">{{ user.bestStreak }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (selected(); as user) {
            <adm-detail [user]="user" [names]="names()" (closed)="selected.set(null)" />
          }
        </div>
      }
    </section>
  `,
})
export class Dashboard {
  private readonly i18n = inject(I18n);
  private readonly api = inject(AdminApi);
  protected readonly columns = COLUMNS;
  protected readonly kinds = KINDS;

  readonly users = input.required<AdminUserRow[]>();
  readonly kind = signal<KindFilter>('all');
  readonly sortKey = signal<SortKey>('lastSeenAt');
  readonly direction = signal<SortDirection>('desc');
  // The user whose detail is open.
  readonly selected = signal<AdminUserRow | null>(null);
  // Every General's name in both languages, from the server; empty when that request fails (the panel then shows ids).
  protected readonly names = signal<GeneralNames>({});
  protected readonly rows = computed(() => sortUsers(filterUsers(this.users(), this.kind()), this.sortKey(), this.direction()));

  constructor() {
    void this.loadNames();
  }

  private async loadNames(): Promise<void> {
    try {
      this.names.set(await this.api.generalNames());
    } catch {
      // Generals then show by their ids in Title Case.
    }
  }

  protected select(user: AdminUserRow): void {
    this.selected.set(user);
  }

  protected sortBy(column: Column): void {
    if (this.sortKey() === column.key) {
      this.direction.set(this.direction() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortKey.set(column.key);
      this.direction.set(column.numeric ? 'desc' : 'asc');
    }
  }

  protected ariaSort(key: SortKey): 'ascending' | 'descending' | null {
    return this.sortKey() !== key ? null : this.direction() === 'asc' ? 'ascending' : 'descending';
  }

  protected kindLabel(user: AdminUserRow): MessageKey {
    return user.kind === 'guest' ? 'admin.kind.guest' : 'admin.kind.registered';
  }

  protected percent(rate: number | null): string {
    return rate === null ? '—' : `${Math.round(rate * 100)}%`;
  }

  private get dateLocale(): string | undefined {
    const locale = this.i18n.locale();
    return locale === 'en' ? undefined : locale;
  }

  protected date(at: number): string {
    return new Date(at).toLocaleDateString(this.dateLocale, { dateStyle: 'medium' });
  }

  protected dateTime(at: number): string {
    return new Date(at).toLocaleString(this.dateLocale, { dateStyle: 'medium', timeStyle: 'short' });
  }
}
