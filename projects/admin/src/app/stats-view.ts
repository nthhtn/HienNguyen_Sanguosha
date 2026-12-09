import { Component, computed, inject, input, signal } from '@angular/core';
import type { AdminProfile, Force, GeneralRecord } from 'protocol';
import { I18n } from './i18n/i18n.service';
import type { MessageKey } from './i18n/messages';
import { TPipe } from './i18n/t.pipe';
import { GeneralPicture } from './general-picture';
import { generalImage, generalName, type GeneralNames } from './names';
import { sortRecords, type RecordSortKey, type SortDirection } from './table';

const RECORD_COLUMNS: readonly { key: RecordSortKey; label: MessageKey }[] = [
  { key: 'games', label: 'admin.col.games' },
  { key: 'wins', label: 'admin.col.wins' },
  { key: 'losses', label: 'admin.col.losses' },
  { key: 'winRate', label: 'admin.col.winRate' },
];

// One user's numbers: the Profile's content (tiles, streak, recent form, by Force, most played Generals) and the admin's
// own (by game mode, every General). Presentation only: the server counts every number. No pictures.
@Component({
  selector: 'adm-stats-view',
  imports: [GeneralPicture, TPipe],
  styleUrl: './stats-view.css',
  template: `
    @if (stats().totals.games === 0) {
      <p class="empty">{{ (stats().mode === 'all' ? 'admin.detail.empty' : 'admin.detail.emptyFiltered') | t }}</p>
    } @else {
      <div class="tiles">
        <div class="tile"><span class="tile-label">{{ 'admin.col.games' | t }}</span><span class="tile-value">{{ stats().totals.games }}</span></div>
        <div class="tile"><span class="tile-label">{{ 'admin.col.wins' | t }}</span><span class="tile-value">{{ stats().totals.wins }}</span></div>
        <div class="tile"><span class="tile-label">{{ 'admin.col.losses' | t }}</span><span class="tile-value">{{ stats().totals.losses }}</span></div>
        <div class="tile"><span class="tile-label">{{ 'admin.col.winRate' | t }}</span><span class="tile-value">{{ percent(stats().totals.winRate) }}</span></div>
        @if (stats().totals.noOutcome > 0) {
          <div class="tile"><span class="tile-label">{{ 'admin.col.noResult' | t }}</span><span class="tile-value">{{ stats().totals.noOutcome }}</span></div>
        }
      </div>
      <p class="streak">{{ 'admin.detail.streak' | t: { current: stats().streak.current, best: stats().streak.best } }}</p>

      @if (stats().form.length > 0) {
        <h3>{{ 'admin.detail.form' | t }}</h3>
        <div class="form-row">
          @for (entry of stats().form; track entry.gameId) {
            <span class="form-chip" [class]="'form-chip ' + entry.result" [attr.aria-label]="resultLabel(entry.result)" [attr.title]="resultLabel(entry.result)">{{ glyph(entry.result) }}</span>
          }
        </div>
      }

      @if (stats().byForce.length > 0) {
        <h3>{{ 'admin.detail.byForce' | t }}</h3>
        <table class="records by-force">
          <thead>
            <tr>
              <th>{{ 'admin.detail.force' | t }}</th>
              @for (column of recordColumns; track column.key) {
                <th class="num">{{ column.label | t }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of stats().byForce; track row.force) {
              <tr>
                <td>{{ forceName(row.force) }}</td>
                <td class="num">{{ row.games }}</td>
                <td class="num">{{ row.wins }}</td>
                <td class="num">{{ row.losses }}</td>
                <td class="num">{{ percent(row.winRate) }}</td>
              </tr>
            }
          </tbody>
        </table>
      }

      @if (stats().topGenerals.length > 0) {
        <h3>{{ 'admin.detail.topGenerals' | t }}</h3>
        <table class="records top-generals">
          <thead>
            <tr>
              <th>{{ 'admin.detail.general' | t }}</th>
              @for (column of recordColumns; track column.key) {
                <th class="num">{{ column.label | t }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of stats().topGenerals; track row.generalId) {
              <tr>
                <td><span class="general-cell"><adm-general-picture [src]="image(row.generalId)" alt="" />{{ name(row.generalId) }}</span></td>
                <td class="num">{{ row.games }}</td>
                <td class="num">{{ row.wins }}</td>
                <td class="num">{{ row.losses }}</td>
                <td class="num">{{ percent(row.winRate) }}</td>
              </tr>
            }
          </tbody>
        </table>
      }

      @if (stats().byMode.length > 0) {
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
            @for (row of stats().byMode; track row.deck) {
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

      @if (stats().allGenerals.length > 0) {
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
                <td><span class="general-cell"><adm-general-picture [src]="image(row.generalId)" alt="" />{{ name(row.generalId) }}</span></td>
                <td class="num">{{ row.games }}</td>
                <td class="num">{{ row.wins }}</td>
                <td class="num">{{ row.losses }}</td>
                <td class="num">{{ percent(row.winRate) }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
    }
  `,
})
export class StatsView {
  private readonly i18n = inject(I18n);

  readonly stats = input.required<AdminProfile>();
  readonly names = input<GeneralNames>({});
  protected readonly recordColumns = RECORD_COLUMNS;

  private readonly generalSort = signal<{ key: RecordSortKey; direction: SortDirection } | null>(null);
  // Every General played, as the server sent them, until a header sorts them.
  protected readonly generals = computed<GeneralRecord[]>(() => {
    const all = this.stats().allGenerals;
    const sort = this.generalSort();
    return sort ? sortRecords(all, sort.key, sort.direction) : all;
  });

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

  protected name(id: string): string {
    return generalName(this.names(), id, this.i18n.locale());
  }

  protected image(id: string): string | null {
    return generalImage(this.names(), id);
  }

  protected forceName(force: Force): string {
    return this.i18n.t(`admin.force.${force}` as MessageKey);
  }

  protected deckName(deck: string): string {
    const key = `admin.deck.${deck}`;
    return this.i18n.has(key) ? this.i18n.t(key) : deck;
  }

  protected glyph(result: 'win' | 'loss' | 'none'): string {
    return result === 'win' ? '✓' : result === 'loss' ? '✗' : '–';
  }

  protected resultLabel(result: 'win' | 'loss' | 'none'): string {
    return this.i18n.t(result === 'win' ? 'admin.result.win' : result === 'loss' ? 'admin.result.loss' : 'admin.result.none');
  }
}
