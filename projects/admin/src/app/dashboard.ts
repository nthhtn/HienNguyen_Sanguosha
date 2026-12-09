import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { AdminUserRow } from 'protocol';
import { Directory } from './directory';
import { I18n } from './i18n/i18n.service';
import type { MessageKey } from './i18n/messages';
import { TPipe } from './i18n/t.pipe';
import { filterUsers, pageCount, pageWindow, paginate, sortUsers, type KindFilter, type SortDirection, type SortKey } from './table';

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

// Users per page.
const PAGE_SIZE = 20;

const KINDS: readonly { id: KindFilter; label: MessageKey }[] = [
  { id: 'all', label: 'admin.kind.all' },
  { id: 'registered', label: 'admin.kind.registered' },
  { id: 'guest', label: 'admin.kind.guest' },
];

// Every user, registered or guest, with their game stats. Presentation only: the server counts every number.
@Component({
  selector: 'adm-dashboard',
  imports: [RouterLink, TPipe],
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
        <div class="card">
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
                @for (user of pageRows(); track user.id) {
                  <tr class="user-row" tabindex="0" (click)="open(user, $event)" (keydown.enter)="open(user)" (keydown.space)="$event.preventDefault(); open(user)">
                    <td><a class="name-link" [routerLink]="['/users', user.id]">{{ user.displayName }}</a></td>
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
          <nav class="pager" [attr.aria-label]="'admin.pager.aria' | t">
            <span class="range">{{ rangeText() }}</span>
            @if (pageCount() > 1) {
              <div class="buttons">
                <button type="button" [disabled]="currentPage() === 1" (click)="page.set(currentPage() - 1)">{{ 'admin.pager.previous' | t }}</button>
                <span class="pages">
                  @for (entry of pages(); track $index) {
                    @if (entry === null) {
                      <span class="gap" aria-hidden="true">…</span>
                    } @else {
                      <button type="button" [attr.aria-current]="entry === currentPage() ? 'page' : null" [attr.aria-label]="'admin.pager.page' | t: { n: entry }" (click)="page.set(entry)">{{ entry }}</button>
                    }
                  }
                </span>
                <button type="button" [disabled]="currentPage() === pageCount()" (click)="page.set(currentPage() + 1)">{{ 'admin.pager.next' | t }}</button>
              </div>
            }
          </nav>
        </div>
      }
    </section>
  `,
})
export class Dashboard {
  private readonly i18n = inject(I18n);
  private readonly directory = inject(Directory);
  private readonly router = inject(Router);
  protected readonly columns = COLUMNS;
  protected readonly kinds = KINDS;

  protected readonly users = this.directory.users;
  readonly kind = signal<KindFilter>('all');
  readonly sortKey = signal<SortKey>('lastSeenAt');
  readonly direction = signal<SortDirection>('desc');
  // The whole filtered and sorted list; the table shows one page of it.
  protected readonly rows = computed(() => sortUsers(filterUsers(this.users(), this.kind()), this.sortKey(), this.direction()));
  readonly page = signal(1);
  protected readonly pageCount = computed(() => pageCount(this.rows().length, PAGE_SIZE));
  // The page, kept inside the list when it gets shorter.
  protected readonly currentPage = computed(() => Math.min(this.page(), this.pageCount()));
  protected readonly pageRows = computed(() => paginate(this.rows(), this.currentPage(), PAGE_SIZE));
  protected readonly pages = computed(() => pageWindow(this.currentPage(), this.pageCount()));
  protected readonly rangeText = computed(() => {
    const total = this.rows().length;
    if (total === 0) return this.i18n.t('admin.pager.zero');
    const from = (this.currentPage() - 1) * PAGE_SIZE + 1;
    return this.i18n.t('admin.pager.range', { from, to: Math.min(this.currentPage() * PAGE_SIZE, total), total });
  });

  constructor() {
    // A new filter or sort starts again at the first page.
    effect(() => {
      this.kind();
      this.sortKey();
      this.direction();
      untracked(() => this.page.set(1));
    });
  }

  // A click anywhere in the row opens the user's page; the name link does that itself, so it is left alone.
  protected open(user: AdminUserRow, event?: Event): void {
    if (event && (event.target as Element).closest('a')) return;
    void this.router.navigate(['/users', user.id]);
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
    return new Date(at).toLocaleDateString(this.dateLocale, { dateStyle: 'short' });
  }

  protected dateTime(at: number): string {
    return new Date(at).toLocaleString(this.dateLocale, { dateStyle: 'short', timeStyle: 'short' });
  }
}
