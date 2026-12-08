import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import type { AdminUserRow } from 'protocol';
import { ApiError, errorMsg } from '../auth/auth.service';
import { I18n } from '../i18n/i18n.service';
import { msg, TMsgPipe, type Msg } from '../i18n/msg';
import type { MessageKey } from '../i18n/messages';
import { TPipe } from '../i18n/t.pipe';
import { AdminApi } from './admin-api';
import { AdminUserDetail } from './admin-user-detail';
import { filterUsers, sortUsers, type KindFilter, type SortDirection, type SortKey } from './admin-table';

interface Column {
  key: SortKey;
  label: MessageKey;
  numeric: boolean;
}

const COLUMNS: Column[] = [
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

// Every user, registered or guest, with their game stats (Admin dashboard design). Presentation only: the server counts.
@Component({
  selector: 'app-admin-page',
  imports: [MatButtonModule, MatButtonToggleModule, MatCardModule, MatFormFieldModule, MatInputModule, TPipe, TMsgPipe, AdminUserDetail],
  styleUrl: './admin-page.css',
  template: `
    @switch (state()) {
      @case ('signIn') {
        <div class="admin-sign-in">
          <mat-card class="admin-card" appearance="raised">
            <mat-card-header><mat-card-title>{{ 'admin.title' | t }}</mat-card-title></mat-card-header>
            <mat-card-content>
              <form (submit)="$event.preventDefault(); submit()">
                <mat-form-field appearance="outline">
                  <mat-label>{{ 'admin.username' | t }}</mat-label>
                  <input matInput class="username" autocomplete="username" [value]="username()" (input)="username.set($any($event.target).value)" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>{{ 'auth.password' | t }}</mat-label>
                  <input matInput class="password" type="password" autocomplete="current-password" [value]="password()" (input)="password.set($any($event.target).value)" />
                </mat-form-field>
                @if (error()) {
                  <p class="error" role="alert">{{ error() | tm }}</p>
                }
                <button mat-flat-button class="submit" type="submit" [disabled]="busy() || !canSubmit()">{{ 'nav.signIn' | t }}</button>
              </form>
            </mat-card-content>
          </mat-card>
        </div>
      }
      @case ('unavailable') {
        <p class="unavailable">{{ 'admin.unavailable' | t }}</p>
      }
      @case ('ready') {
        <section class="admin-dashboard">
          <div class="bar">
            <h1>{{ 'admin.title' | t }}</h1>
            <mat-button-toggle-group [value]="kind()" (change)="kind.set($event.value)" [hideSingleSelectionIndicator]="true">
              <mat-button-toggle value="all">{{ 'admin.kind.all' | t }}</mat-button-toggle>
              <mat-button-toggle value="registered">{{ 'admin.kind.registered' | t }}</mat-button-toggle>
              <mat-button-toggle value="guest">{{ 'admin.kind.guest' | t }}</mat-button-toggle>
            </mat-button-toggle-group>
            <span class="count">{{ 'admin.count' | t: { shown: rows().length, total: users().length } }}</span>
            <button mat-button type="button" class="sign-out" (click)="signOut()">{{ 'nav.signOut' | t }}</button>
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
                      <tr class="user-row" tabindex="0" [class.selected]="selected()?.id === user.id" [attr.aria-selected]="selected()?.id === user.id" (click)="select(user)" (keydown.enter)="select(user)" (keydown.space)="$event.preventDefault(); select(user)">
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
                <app-admin-user-detail [user]="user" (closed)="selected.set(null)" />
              }
            </div>
          }
        </section>
      }
    }
  `,
})
export class AdminPage {
  private readonly api = inject(AdminApi);
  private readonly i18n = inject(I18n);
  protected readonly columns = COLUMNS;

  readonly state = signal<'loading' | 'signIn' | 'unavailable' | 'ready'>('loading');
  readonly username = signal('');
  readonly password = signal('');
  readonly error = signal<Msg | null>(null);
  readonly busy = signal(false);
  readonly users = signal<AdminUserRow[]>([]);
  // The user whose detail panel is open.
  readonly selected = signal<AdminUserRow | null>(null);
  readonly kind = signal<KindFilter>('all');
  readonly sortKey = signal<SortKey>('lastSeenAt');
  readonly direction = signal<SortDirection>('desc');
  protected readonly canSubmit = computed(() => this.username().trim() !== '' && this.password() !== '');
  protected readonly rows = computed(() => sortUsers(filterUsers(this.users(), this.kind()), this.sortKey(), this.direction()));

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.users.set(await this.api.users());
      this.state.set('ready');
    } catch (err) {
      this.state.set(err instanceof ApiError && err.status === 404 ? 'unavailable' : 'signIn');
      if (!(err instanceof ApiError) || (err.status !== 401 && err.status !== 404)) this.error.set(errorMsg(err));
    }
  }

  async submit(): Promise<void> {
    if (this.busy() || !this.canSubmit()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.api.signIn({ username: this.username().trim(), password: this.password() });
      this.password.set('');
      await this.load();
    } catch (err) {
      this.error.set(err instanceof ApiError && err.code === 'invalid_credentials' ? msg('admin.invalidCredentials') : errorMsg(err));
    } finally {
      this.busy.set(false);
    }
  }

  async signOut(): Promise<void> {
    try {
      await this.api.signOut();
    } catch {
      // The cookie is the server's to end; the page goes back to the form either way, and the next load tells the truth.
    }
    this.users.set([]);
    this.selected.set(null);
    this.error.set(null);
    this.state.set('signIn');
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
