import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import type { AdminModeTotal, ProfileMode } from 'protocol';
import { AdminApi, errorMsg } from './api';
import { I18n } from './i18n/i18n.service';
import type { MessageKey } from './i18n/messages';
import { TMsgPipe, TPipe, type Msg } from './i18n/t.pipe';
import { ModeFilter } from './mode-filter';
import { sortByValue, type SortDirection } from './table';

type SortKey = 'mode' | 'games' | 'players' | 'wins' | 'losses' | 'winRate';

interface Column {
  key: SortKey;
  label: MessageKey;
  numeric: boolean;
}

const COLUMNS: readonly Column[] = [
  { key: 'mode', label: 'admin.detail.mode', numeric: false },
  { key: 'games', label: 'admin.col.games', numeric: true },
  { key: 'players', label: 'admin.detail.players', numeric: true },
  { key: 'wins', label: 'admin.col.wins', numeric: true },
  { key: 'losses', label: 'admin.col.losses', numeric: true },
  { key: 'winRate', label: 'admin.col.winRate', numeric: true },
];

interface Row {
  total: AdminModeTotal;
  label: string;
}

// Every game mode (the deck) across all users. Presentation only: the server counts every number.
@Component({
  selector: 'adm-modes-page',
  imports: [ModeFilter, TPipe, TMsgPipe],
  styleUrl: './records-page.css',
  template: `
    <section class="page">
      <h2>{{ 'admin.modes.title' | t }}</h2>
      <div class="toolbar">
        <adm-mode-filter [(mode)]="mode" />
      </div>
      @if (error()) {
        <p class="error" role="alert">{{ error() | tm }}</p>
      }
      @if (view(); as list) {
        @if (list.length === 0) {
          <p class="empty">{{ 'admin.modes.empty' | t }}</p>
        } @else {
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
                @for (row of list; track row.total.deck) {
                  <tr>
                    <td>{{ row.label }}</td>
                    <td class="num">{{ row.total.games }}</td>
                    <td class="num">{{ row.total.players }}</td>
                    <td class="num">{{ row.total.wins }}</td>
                    <td class="num">{{ row.total.losses }}</td>
                    <td class="num">{{ percent(row.total.winRate) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="note">{{ 'admin.modes.note' | t }}</p>
        }
      } @else if (!error()) {
        <p class="loading">{{ 'admin.detail.loading' | t }}</p>
      }
    </section>
  `,
})
export class ModesPage {
  private readonly api = inject(AdminApi);
  private readonly i18n = inject(I18n);
  protected readonly columns = COLUMNS;

  readonly mode = signal<ProfileMode>('all');
  readonly totals = signal<AdminModeTotal[] | null>(null);
  readonly error = signal<Msg | null>(null);
  readonly sortKey = signal<SortKey>('games');
  readonly direction = signal<SortDirection>('desc');

  protected readonly view = computed<Row[] | null>(() => {
    const totals = this.totals();
    if (!totals) return null;
    this.i18n.locale();
    const rows = totals.map((total) => {
      const key = `admin.deck.${total.deck}`;
      return { total, label: this.i18n.has(key) ? this.i18n.t(key) : total.deck };
    });
    return sortByValue(rows, this.valueOf(this.sortKey()), this.direction());
  });

  // Only the newest request's answer is applied, so a slow answer for an earlier filter never replaces the current one.
  private seq = 0;

  constructor() {
    effect(() => {
      const mode = this.mode();
      untracked(() => void this.load(mode));
    });
  }

  private async load(mode: ProfileMode): Promise<void> {
    const seq = ++this.seq;
    this.totals.set(null);
    this.error.set(null);
    try {
      const result = await this.api.modes(mode);
      if (seq === this.seq) this.totals.set(result);
    } catch (err) {
      if (seq === this.seq) this.error.set(errorMsg(err, this.i18n));
    }
  }

  private valueOf(key: SortKey): (row: Row) => string | number | null {
    return key === 'mode' ? (row) => row.label : (row) => row.total[key];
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

  protected percent(rate: number | null): string {
    return rate === null ? '—' : `${Math.round(rate * 100)}%`;
  }
}
