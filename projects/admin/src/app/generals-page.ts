import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import type { AdminGeneralTotal, ProfileMode } from 'protocol';
import { AdminApi, errorMsg } from './api';
import { Directory } from './directory';
import { GeneralPicture } from './general-picture';
import { I18n } from './i18n/i18n.service';
import type { MessageKey } from './i18n/messages';
import { TMsgPipe, TPipe, type Msg } from './i18n/t.pipe';
import { ModeFilter } from './mode-filter';
import { generalImage, generalName } from './names';
import { sortByValue, type SortDirection } from './table';

type SortKey = 'name' | 'mode' | 'players' | 'games' | 'wins' | 'losses' | 'winRate';

interface Column {
  key: SortKey;
  label: MessageKey;
  numeric: boolean;
}

const COLUMNS: readonly Column[] = [
  { key: 'name', label: 'admin.detail.general', numeric: false },
  { key: 'mode', label: 'admin.detail.mode', numeric: false },
  { key: 'players', label: 'admin.detail.players', numeric: true },
  { key: 'games', label: 'admin.col.games', numeric: true },
  { key: 'wins', label: 'admin.col.wins', numeric: true },
  { key: 'losses', label: 'admin.col.losses', numeric: true },
  { key: 'winRate', label: 'admin.col.winRate', numeric: true },
];

interface Row {
  total: AdminGeneralTotal;
  name: string;
  deckLabel: string;
  image: string | null;
}

// Every General a human played, across all users: who used it and its record. Presentation only: the server counts every number.
@Component({
  selector: 'adm-generals-page',
  imports: [GeneralPicture, ModeFilter, TPipe, TMsgPipe],
  styleUrl: './records-page.css',
  template: `
    <section class="page">
      <h2>{{ 'admin.generals.title' | t }}</h2>
      <div class="toolbar">
        <adm-mode-filter [(mode)]="mode" />
        @if (view(); as list) {
          <span class="count">{{ 'admin.generals.count' | t: { count: list.length } }}</span>
        }
      </div>
      @if (error()) {
        <p class="error" role="alert">{{ error() | tm }}</p>
      }
      @if (view(); as list) {
        @if (list.length === 0) {
          <p class="empty">{{ 'admin.generals.empty' | t }}</p>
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
                @for (row of list; track row.total.generalId) {
                  <tr>
                    <td><span class="general-cell"><adm-general-picture [src]="row.image" alt="" />{{ row.name }}</span></td>
                    <td>{{ row.deckLabel }}</td>
                    <td class="num">{{ row.total.players }}</td>
                    <td class="num">{{ row.total.games }}</td>
                    <td class="num">{{ row.total.wins }}</td>
                    <td class="num">{{ row.total.losses }}</td>
                    <td class="num">{{ percent(row.total.winRate) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      } @else if (!error()) {
        <p class="loading">{{ 'admin.detail.loading' | t }}</p>
      }
    </section>
  `,
})
export class GeneralsPage {
  private readonly api = inject(AdminApi);
  private readonly i18n = inject(I18n);
  private readonly directory = inject(Directory);
  protected readonly columns = COLUMNS;

  readonly mode = signal<ProfileMode>('all');
  readonly totals = signal<AdminGeneralTotal[] | null>(null);
  readonly error = signal<Msg | null>(null);
  readonly sortKey = signal<SortKey>('games');
  readonly direction = signal<SortDirection>('desc');

  protected readonly view = computed<Row[] | null>(() => {
    const totals = this.totals();
    if (!totals) return null;
    const names = this.directory.names();
    const locale = this.i18n.locale();
    const rows = totals.map((total) => ({
      total,
      name: generalName(names, total.generalId, locale),
      deckLabel: this.i18n.t(total.generalId.startsWith('kingdomWars:') ? 'admin.deck.kingdomWars' : 'admin.deck.identity'),
      image: generalImage(names, total.generalId),
    }));
    const value = this.valueOf(this.sortKey());
    return sortByValue(rows, value, this.direction());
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
      const result = await this.api.generals(mode);
      if (seq === this.seq) this.totals.set(result);
    } catch (err) {
      if (seq === this.seq) this.error.set(errorMsg(err, this.i18n));
    }
  }

  private valueOf(key: SortKey): (row: Row) => string | number | null {
    switch (key) {
      case 'name':
        return (row) => row.name;
      case 'mode':
        return (row) => row.deckLabel;
      default:
        return (row) => row.total[key];
    }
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
