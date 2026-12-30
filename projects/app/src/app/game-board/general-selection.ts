import { Component, computed, input, output, signal, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ChooseGeneralsAction, ContentRegistry, Kingdom, pairMaxHp } from 'engine';
import { GeneralDisplayData, generalDisplayData } from 'content';
import { MatDialog } from '@angular/material/dialog';
import { CardArt } from './card-art';
import { GeneralInfoDialog, GeneralInfoDialogData } from './general-info-dialog';
import { HpIcons } from '../hp-icons';
import { DecisionCountdown } from './decision-countdown';
import { generalDisplayName, kingdomDisplayName } from '../labels';
import { TPipe } from '../i18n/t.pipe';
import { SkillTraits } from '../skill-traits';
import { I18n } from '../i18n/i18n.service';
import { RoleBadge } from './role-badge';

interface CandidateViewModel {
  id: string;
  name: string;
  display: GeneralDisplayData | null;
  kingdom: Kingdom;
  maxHp: number;
  role: 'Main' | 'Deputy' | null;
  selected: boolean;
  enabled: boolean;
  disabledReason: string;
}

// Presentational: which pairs are legal comes entirely from `actions` (the
// engine's getLegalActions); this component never compares kingdoms itself.
// Actions without a `deputyId` (a one-General table, Identity) turn the same
// cards into a single pick: one General, no Main or Deputy slots.
@Component({
  selector: 'app-general-selection',
  imports: [MatButtonModule, MatCardModule, MatIconModule, MatTooltipModule, CardArt, DecisionCountdown, HpIcons, SkillTraits, TPipe, RoleBadge],
  template: `
    <header class="intro">
      @if (oneGeneral()) {
        <h2>{{ seatName() ? ('select.titleOneFor' | t: { name: seatName() }) : ('select.titleOne' | t) }}</h2>
        @if (role()) {
          <app-role-badge class="own-role" [role]="role()" [you]="true" />
        }
        <p class="hint">{{ 'select.hintOne' | t }}</p>
      } @else {
        <h2>{{ seatName() ? ('select.titleFor' | t: { name: seatName() }) : ('select.title' | t) }}</h2>
        <!-- One line in place of the other, so the cards never move. -->
        <p class="hint" role="status" [class.lord-hint]="mainMayBecomeLord()">{{ (mainMayBecomeLord() ? 'select.lordHint' : 'select.hint') | t }}</p>
      }
    </header>

    <div class="candidates">
      @for (row of rows(); track $index) {
        <div class="row">
          @for (vm of row; track vm.id) {
            <mat-card
              appearance="outlined"
              class="candidate kingdom-{{ vm.kingdom }}"
              role="button"
              [attr.tabindex]="vm.enabled ? 0 : -1"
              [attr.aria-disabled]="!vm.enabled"
              [attr.aria-pressed]="vm.selected"
              [attr.data-general-id]="vm.id"
              [class.selected]="vm.selected"
              [class.disabled]="!vm.enabled"
              [matTooltip]="vm.disabledReason"
              [matTooltipDisabled]="vm.enabled"
              (click)="toggle(vm)"
              (keydown.enter)="toggle(vm)"
              (keydown.space)="toggle(vm); $event.preventDefault()"
            >
              <!-- Left: the art and its caption. Right: the General's title and skills, which scroll when they overflow. -->
              <div class="left">
                <div class="art">
                  <app-card-art size="large" [skin]="true" [id]="vm.id" [label]="vm.name" />
                  <button
                    mat-icon-button
                    type="button"
                    class="general-info"
                    [attr.aria-label]="'ui.info' | t: { name: vm.name }"
                    (click)="openInfo(vm.id); $event.stopPropagation()"
                    (keydown.enter)="$event.stopPropagation()"
                    (keydown.space)="$event.stopPropagation()"
                  >
                    <mat-icon>info</mat-icon>
                  </button>
                  @if (vm.role; as role) {
                    <span class="role-chip" [class.deputy]="role === 'Deputy'">{{ roleName(role) }}</span>
                  }
                </div>
                <div class="caption">
                  <div class="name">{{ vm.name }}</div>
                  <div class="meta">
                    <span class="kingdom-tag">{{ kingdomName(vm.kingdom) }}</span>
                    <app-hp-icons [hp]="vm.maxHp" [size]="16" />
                    <span class="hp-label">{{ 'select.hp' | t: { n: vm.maxHp } }}</span>
                  </div>
                </div>
              </div>
              <div class="right">
                <div class="effects">
                  @if (vm.display?.title; as title) {
                    <div class="title">{{ title }}</div>
                  }
                  @if (vm.display?.skills?.length) {
                    <ul class="skills">
                      @for (skill of vm.display!.skills; track skill.name) {
                        <li [class.not-in-game]="skill.inGame === false"><strong>{{ skill.name }}</strong><app-skill-traits [traits]="skill.traits" /> {{ skill.text }}
                          @if (skill.inGame === false) { <em class="not-in-game-hint">{{ 'wiki.notInGame' | t }}</em> }</li>
                      }
                    </ul>
                  } @else {
                    <p class="empty">{{ 'general.noSkills' | t }}</p>
                  }
                </div>
              </div>
            </mat-card>
          }
        </div>
      }
    </div>

    <mat-card class="bar" appearance="raised">
      @if (oneGeneral()) {
        <div class="slots">
          <div class="slot one">
            <span class="slot-label">{{ 'select.slot' | t }}</span>
            <span class="slot-name">{{ slotName(0) }}</span>
          </div>
        </div>
        <span class="summary">
          @if (summary(); as s) {
            {{ 'select.hp' | t: { n: s.hp } }}
          }
        </span>
      } @else {
        <div class="slots">
          <div class="slot main">
            <span class="slot-label">{{ 'select.main' | t }}</span>
            <span class="slot-name">{{ slotName(0) }}</span>
          </div>
          <button mat-icon-button type="button" class="swap" [attr.aria-label]="'select.swap' | t"
                  [disabled]="selected().length !== 2" (click)="swap()">
            <mat-icon>swap_horiz</mat-icon>
          </button>
          <div class="slot deputy">
            <span class="slot-label">{{ 'select.deputy' | t }}</span>
            <span class="slot-name">{{ slotName(1) }}</span>
          </div>
        </div>
        <span class="summary">
          @if (summary(); as s) {
            {{ 'select.kingdom' | t }} <span class="force-name" [attr.data-force]="s.kingdom">{{ kingdomName(s.kingdom) }}</span> {{ 'select.combinedHp' | t: { hp: s.hp } }}
          }
        </span>
      }
      <app-decision-countdown class="timer" />
      <button mat-flat-button type="button" class="confirm" [disabled]="!matchingAction()" (click)="confirm()">
        <mat-icon>check</mat-icon> {{ 'ui.confirm' | t }}
      </button>
    </mat-card>
  `,
  styles: `
    /* A card is split in two: the art and its caption on the left, the General's skills on the right (scrolling down
       when they overflow). On a large screen the whole view fits the window; on smaller ones the cards wrap into
       columns and the page scrolls. */
    :host {
      display: flex; flex-direction: column; padding-bottom: 8px; box-sizing: border-box;
      height: calc(100dvh - var(--mat-toolbar-standard-height, 64px) - 16px);
    }
    .intro { flex: none; }
    .intro h2 { margin: 8px 0 0; font: var(--mat-sys-headline-small); }
    .hint { color: var(--mat-sys-on-surface-variant); margin: 4px 0 8px; }
    .hint.lord-hint { color: var(--mat-sys-on-surface); font-weight: 600; }
    /* The viewer's own role (Identity), on its own line under the title. */
    .own-role { display: flex; margin-top: 4px; }
    /* Candidates are always 5 (3 + 2) or 7 (4 + 3), centred; the cards fill the height left between the header and
       the bottom bar. */
    .candidates {
      --caption-height: 76px;
      flex: 1; min-height: 0;
      display: flex; flex-direction: column; justify-content: center; gap: 16px;
      margin: 8px 0; padding: 8px 4px;
    }
    .row { flex: 1 1 0; min-height: 0; display: flex; align-items: center; justify-content: center; gap: 16px; container-type: size; }
    .candidate {
      /* The art on the left is never bigger than 130 x 189, and only shrinks when the row is too short (6px is
         the Force border). The skills take the rest of the card's width. */
      --art-width: min(130px, calc((100cqh - var(--caption-height) - 6px) * 200 / 290));
      flex: 1 1 0; min-width: 0; max-width: 380px; height: min(100cqh, 260px);
      box-sizing: border-box;
      display: flex; flex-direction: row;
      cursor: pointer;
      overflow: hidden;
      border-top: 6px solid var(--kingdom);
      transition: transform 150ms, box-shadow 150ms, opacity 150ms;
    }
    .candidate:hover:not(.disabled) { transform: translateY(-3px); box-shadow: var(--mat-sys-level3); }
    .candidate.selected { transform: translateY(-4px); box-shadow: 0 0 0 3px var(--kingdom), var(--mat-sys-level4); }
    .candidate.disabled { opacity: 0.4; cursor: not-allowed; filter: grayscale(0.6); }
    .kingdom-Wei { --kingdom: #3f6fd8; }
    .kingdom-Shu { --kingdom: #d84a3f; }
    .kingdom-Wu { --kingdom: #2f9e58; }
    .kingdom-Qun { --kingdom: #8a7f8c; }
    .kingdom-God { --kingdom: #9a7b10; }
    .left { flex: none; width: var(--art-width); max-width: 55%; display: flex; flex-direction: column; }
    .art { position: relative; aspect-ratio: 200 / 290; background: #1d1b20; }
    .art app-card-art { display: block; width: 100%; height: 100%; }
    /* .large is needed to outrank CardArt's own fixed 160 x 220 size. */
    .art ::ng-deep .card-art.large { display: block; width: 100%; height: 100%; object-fit: cover; }
    .right { flex: 1; min-width: 0; display: flex; border-left: 1px solid var(--mat-sys-outline-variant); }
    .effects { flex: 1; min-width: 0; overflow-y: auto; overscroll-behavior: contain; padding: 8px 10px; font: var(--mat-sys-body-medium); text-align: left; overflow-wrap: anywhere; }
    .title { font-style: italic; color: var(--mat-sys-on-surface-variant); margin-bottom: 6px; }
    .skills { padding-left: 1.1em; margin: 0; }
    .skills li { margin-bottom: 6px; }
    .skills li.not-in-game { opacity: 0.6; }
    .empty { margin: 0; color: var(--mat-sys-on-surface-variant); }
    .role-chip {
      position: absolute; top: 8px; right: 8px;
      padding: 2px 10px; border-radius: 12px;
      background: var(--mat-sys-primary); color: var(--mat-sys-on-primary);
      font: var(--mat-sys-label-large);
    }
    /* Main and Deputy differ by style, not colour: no kingdom's hue. */
    .role-chip.deputy { background: var(--mat-sys-surface); color: var(--mat-sys-primary); box-shadow: inset 0 0 0 2px var(--mat-sys-primary); }
    /* Info opens the General's full window; only the phone board shows it (its skill text does not scroll). */
    .general-info {
      display: none; position: absolute; top: 0; right: 0; z-index: 1;
      color: var(--mat-sys-on-surface-variant);
    }
    .caption { flex: none; box-sizing: border-box; height: var(--caption-height); padding: 6px 4px; text-align: center; overflow: hidden; }
    .name { font: var(--mat-sys-title-medium); }
    .meta { display: flex; align-items: center; justify-content: center; gap: 4px; margin-top: 4px; }
    .force-name { color: var(--force-text); font-weight: 600; }
    .kingdom-tag { padding: 0 8px; border-radius: 8px; color: #fff; background: var(--kingdom); font: var(--mat-sys-label-medium); }
    .hp-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    .bar {
      flex: none;
      display: flex; flex-direction: row; align-items: center; gap: 16px; flex-wrap: wrap;
      padding: 8px 16px;
    }
    .slots { display: flex; align-items: center; gap: 4px; }
    .slot { display: flex; flex-direction: column; min-width: 110px; }
    .slot-label { font: var(--mat-sys-label-small); color: var(--mat-sys-on-surface-variant); text-transform: uppercase; }
    .slot-name { font: var(--mat-sys-title-small); }
    .summary { flex: 1; font: var(--mat-sys-body-medium); }
    .timer { width: 160px; }
    /* Medium layout (layout.service.ts): too short to fit every card, so the cards keep their size and the page
       scrolls; the bar with Confirm stays at the bottom of the screen. */
    :host-context([data-layout='medium']) { height: auto; min-height: calc(100dvh - var(--mat-toolbar-standard-height, 44px) - 16px); }
    :host-context([data-layout='medium']) .candidates {
      flex: none; display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 380px)); justify-content: center;
    }
    :host-context([data-layout='medium']) .row { display: contents; }
    :host-context([data-layout='medium']) .candidate {
      --art-width: 130px; max-width: none; height: 270px;
    }
    :host-context([data-layout='medium']) .bar { position: sticky; bottom: 0; z-index: 2; background: var(--mat-sys-surface-container); border-radius: 12px; }
    /* Phone board (the installed app on a phone): one screen, no page scroll (spec, "Windows on the phone" and 3c). The
       two rows (4 + 3 or 3 + 2) each take half the card area's height and are centred. A card is as tall as its row:
       the portrait on the left with a small Info button in its corner, and the name, force and HP to its right (the
       skills are in the Info window). Nothing scrolls; the header and the bar with Confirm stay on screen. */
    /* The same width whatever is picked: the view must not follow the bar's contents, which change as the picks do
       (spec 3h). */
    :host-context([data-layout='compact']) { width: 100%; }
    :host-context([data-layout='compact']) .bar { width: 100%; box-sizing: border-box; }
    /* The role badge sits in the bottom right corner of the General card, as narrow as its longest word, so its text
       wraps inside it and stays readable (spec 3h). */
    :host-context([data-layout='compact']) .role-chip {
      top: auto; left: auto; right: 6px; bottom: 6px; width: min-content; padding: 2px 8px; border-radius: 10px;
      font-size: 12px; line-height: 1.15; text-align: center; white-space: normal;
    }
    :host-context([data-layout='compact']) .intro h2 { margin-top: 0; font: var(--mat-sys-title-large); }
    :host-context([data-layout='compact']) .hint { margin: 2px 0 4px; }
    :host-context([data-layout='compact']) .own-role { margin-top: 2px; }
    :host-context([data-layout='compact']) .candidates {
      display: flex; flex-direction: column; justify-content: center; gap: 6px;
      overflow: hidden; margin: 4px 0; padding: 4px;
    }
    :host-context([data-layout='compact']) .row { display: flex; flex: 1 1 0; min-height: 0; justify-content: center; gap: 8px; }
    :host-context([data-layout='compact']) .candidate {
      flex: 0 1 186px; min-width: 0; max-width: 186px; height: 100%; position: relative;
    }
    :host-context([data-layout='compact']) .left { flex-direction: row; width: 100%; max-width: none; }
    /* Static, so the role badge is placed against the whole card. */
    :host-context([data-layout='compact']) .art { flex: none; height: 100%; aspect-ratio: 200 / 290; position: static; }
    :host-context([data-layout='compact']) .right { display: none; }
    :host-context([data-layout='compact']) .caption {
      flex: 1; min-width: 0; height: auto; padding: 4px 6px; text-align: left;
      display: flex; flex-direction: column; justify-content: center; gap: 2px; overflow: hidden;
    }
    :host-context([data-layout='compact']) .caption .name { font-size: 14px; line-height: 1.15; overflow-wrap: anywhere; }
    :host-context([data-layout='compact']) .caption .meta { flex-direction: column; align-items: flex-start; gap: 2px; margin-top: 2px; }
    :host-context([data-layout='compact']) .caption ::ng-deep app-hp-icons img { width: 12px; height: auto; }
    :host-context([data-layout='compact']) .general-info {
      display: inline-flex; top: auto; right: auto; bottom: 2px; left: 2px;
      --mat-icon-button-state-layer-size: 32px; width: 32px; height: 32px; padding: 4px;
      color: #fff; background: rgb(0 0 0 / 0.5); border-radius: 50%;
    }
    :host-context([data-layout='compact']) .general-info mat-icon { font-size: 20px; width: 20px; height: 20px; }
    :host-context([data-layout='compact']) .bar { padding: 4px 8px; }
    @media (max-width: 600px) {
      .bar { gap: 8px; }
      .summary { flex-basis: 100%; order: 3; }
      .confirm { margin-left: auto; }
    }
  `,
})
export class GeneralSelection {
  readonly candidates = input.required<string[]>();
  readonly actions = input.required<ChooseGeneralsAction[]>();
  readonly registry = input.required<ContentRegistry>();
  readonly seatId = input<string>('');
  readonly seatName = input<string>('');
  // A one-General table: the viewer's own role, from their own view (Identity). Undefined for none (Guozhan).
  readonly role = input<string | undefined>(undefined);
  // HP the engine says this seat gets beyond its General's printed HP once seated (the Lord at a big Identity table).
  readonly hpBonus = input(0);
  // The candidates that may become the Lord in this game when picked as Main General.
  readonly lordCandidateIds = input<ReadonlySet<string>>(new Set());
  readonly chosen = output<ChooseGeneralsAction>();

  private readonly i18n = inject(I18n);
  private readonly dialog = inject(MatDialog);

  protected openInfo(generalDefinitionId: string): void {
    this.dialog.open<GeneralInfoDialog, GeneralInfoDialogData>(GeneralInfoDialog, { data: { generalDefinitionId }, width: 'min(92vw, 520px)' });
  }

  // UI-only state: the player's picks in order, [main, deputy]; on a one-General table, [general].
  protected readonly selected = signal<string[]>([]);

  protected readonly mainMayBecomeLord = computed(() => this.lordCandidateIds().has(this.selected()[0]));

  // The engine offers single Generals (no Deputy) on a one-General table.
  protected readonly oneGeneral = computed(() => {
    const actions = this.actions();
    return actions.length > 0 && actions.every((a) => a.deputyId === undefined);
  });

  protected readonly candidateViewModels = computed<CandidateViewModel[]>(() => {
    const selected = this.selected();
    const actions = this.actions();
    const oneGeneral = this.oneGeneral();
    // Nothing picked yet: a disabled card has no same-kingdom partner in the
    // whole pool. Once a first pick exists: it doesn't pair with that pick.
    // Either way, legality itself still comes only from `actions` above.
    const disabledReason = this.i18n.t(selected.length === 0 ? 'select.noPartner' : 'select.mustShare');
    return this.candidates().map((id) => {
      const definition = this.registry().generals.get(id);
      const display = generalDisplayData(id, this.i18n.locale());
      const index = selected.indexOf(id);
      return {
        id,
        name: display?.name ?? generalDisplayName(id, this.i18n.translator),
        display,
        kingdom: definition?.kingdom ?? 'hidden',
        maxHp: (definition?.maxHp ?? 0) + (oneGeneral ? this.hpBonus() : 0),
        role: index === -1 ? null : oneGeneral || index === 0 ? 'Main' : 'Deputy',
        selected: index !== -1,
        enabled: oneGeneral ? actions.some((a) => a.mainId === id) : this.isSelectable(id, selected, actions),
        disabledReason,
      };
    });
  });

  // Always 5 or 7 candidates: two rows, with the extra card on top (3 + 2, or 4 + 3). Cards are wide now, so five
  // do not fit in one row.
  protected readonly rows = computed<CandidateViewModel[][]>(() => {
    const all = this.candidateViewModels();
    if (all.length <= 1) return [all];
    const top = Math.ceil(all.length / 2);
    return [all.slice(0, top), all.slice(top)];
  });

  // What the chip says; the role values themselves ('Main', 'Deputy') stay the logic's.
  protected roleName(role: 'Main' | 'Deputy'): string {
    return this.i18n.t(role === 'Main' ? 'select.main' : 'select.deputy');
  }

  protected kingdomName(kingdom: Parameters<typeof kingdomDisplayName>[0]): string {
    return kingdomDisplayName(kingdom, this.i18n.translator);
  }

  protected slotName(position: 0 | 1): string {
    const id = this.selected()[position];
    if (!id) return this.i18n.t('select.pick');
    return generalDisplayData(id, this.i18n.locale())?.name ?? generalDisplayName(id, this.i18n.translator);
  }

  protected readonly matchingAction = computed<ChooseGeneralsAction | null>(() => {
    const [mainId, deputyId] = this.selected();
    return this.actions().find((a) => a.mainId === mainId && a.deputyId === deputyId) ?? null;
  });

  protected readonly summary = computed(() => {
    const action = this.matchingAction();
    if (!action) return null;
    const main = this.registry().generals.get(action.mainId);
    if (this.oneGeneral()) return main ? { kingdom: main.kingdom, hp: main.maxHp + this.hpBonus() } : null;
    const deputy = this.registry().generals.get(action.deputyId ?? '');
    if (!main || !deputy) return null;
    // The engine decides the seat's max HP; the screen only shows it.
    const hp = pairMaxHp(main, deputy);
    return { kingdom: main.kingdom, hp };
  });

  // Selectable iff already picked, or the engine offers a pair containing it:
  // with no picks yet, any pair at all; otherwise a pair with the first pick.
  private isSelectable(id: string, selected: string[], actions: ChooseGeneralsAction[]): boolean {
    if (selected.includes(id)) return true;
    const first = selected[0];
    return first === undefined
      ? actions.some((a) => a.mainId === id)
      : actions.some((a) => a.mainId === first && a.deputyId === id);
  }

  protected toggle(vm: CandidateViewModel): void {
    if (!vm.enabled) return;
    const selected = this.selected();
    if (this.oneGeneral()) {
      this.selected.set(selected.includes(vm.id) ? [] : [vm.id]);
    } else if (selected.includes(vm.id)) {
      this.selected.set(selected.filter((id) => id !== vm.id));
    } else if (selected.length < 2) {
      this.selected.set([...selected, vm.id]);
    } else {
      this.selected.set([selected[0], vm.id]);
    }
  }

  protected swap(): void {
    const [mainId, deputyId] = this.selected();
    if (mainId && deputyId) this.selected.set([deputyId, mainId]);
  }

  protected confirm(): void {
    const action = this.matchingAction();
    if (action) this.chosen.emit(action);
  }
}
