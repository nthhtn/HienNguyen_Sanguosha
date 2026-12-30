import { Component, computed, inject, input, output, signal } from '@angular/core';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { I18n } from '../../i18n/i18n.service';
import { TPipe } from '../../i18n/t.pipe';

export interface GeneralOption {
  id: string;
  name: string;
  force: string;
}

// Lower case without diacritics, so "lu bu" finds "Lü Bu" and "tao thao" finds "Tào Tháo".
const plain = (text: string): string =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/gi, 'd').toLowerCase();

// A searchable list of Generals with Random first. It only reports the pick: the page decides what is offered.
@Component({
  selector: 'app-general-picker',
  imports: [MatAutocompleteModule, MatFormFieldModule, MatInputModule, TPipe],
  template: `
    <mat-form-field appearance="outline" subscriptSizing="dynamic">
      <mat-label>{{ label() }}</mat-label>
      <input
        #box
        matInput
        [attr.aria-label]="ariaLabel()"
        [value]="query() ?? chosenName()"
        [matAutocomplete]="list"
        (focus)="box.select()"
        (input)="query.set(box.value)"
        (blur)="restore(box)"
      />
      <mat-autocomplete #list="matAutocomplete" [displayWith]="nameOf" (optionSelected)="pick($event.option.value)">
        <mat-option [value]="null">{{ 'preview.testGame.random' | t }}</mat-option>
        @for (option of shown(); track option.id) {
          <mat-option [value]="option.id">{{ option.name }} <span class="force">{{ option.force }}</span></mat-option>
        }
      </mat-autocomplete>
    </mat-form-field>
  `,
  styles: `
    mat-form-field { width: 100%; }
    .force { margin-left: 8px; font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); }
  `,
})
export class GeneralPicker {
  private readonly i18n = inject(I18n);
  readonly label = input.required<string>();
  readonly ariaLabel = input.required<string>();
  readonly options = input.required<GeneralOption[]>();
  readonly value = input.required<string | null>();
  readonly picked = output<string | null>();

  // What is being typed; null while the box shows the chosen General.
  protected readonly query = signal<string | null>(null);
  protected readonly chosenName = computed(() => this.nameOf(this.value()));
  protected readonly shown = computed(() => {
    const wanted = plain(this.query() ?? '');
    const byName = this.options().filter((o) => plain(o.name).includes(wanted));
    // A Force's name lists its Generals too, after those whose own name matches.
    return [...byName, ...this.options().filter((o) => !byName.includes(o) && plain(o.force).includes(wanted))];
  });

  protected readonly nameOf = (id: string | null): string =>
    this.options().find((o) => o.id === id)?.name ?? this.i18n.translator('preview.testGame.random');

  protected pick(id: string | null): void {
    this.query.set(null);
    this.picked.emit(id);
  }

  // Text that was typed but not picked goes away: the box always names the real choice.
  protected restore(box: HTMLInputElement): void {
    this.query.set(null);
    box.value = this.chosenName();
  }
}
