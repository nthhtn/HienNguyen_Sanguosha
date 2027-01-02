import { Component, DestroyRef, Signal, computed, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogActions, MatDialogContent, MatDialogRef, MatDialogTitle } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { CardInstance, ContentRegistry, GameState, GeneralInstance, barredColours, isAway, isSeatDying, generalSlots } from 'engine';
import { abilityName, equipSlotOf, gainedByGeneral, gainedSkillDisplayData, generalDisplayData, generalSkinUrl, HIDDEN_GENERAL_ART_URL, notedSkillLines, type NotedSkillLine, playerSkillLines, skillNotes, skillNotesOn } from 'content';
import { ArtSets } from '../../art-sets.service';
import { cardIdDisplayName, generalDisplayName, seatForce, seatName } from '../../labels';
import { I18n } from '../../i18n/i18n.service';
import { barredText } from '../barred-mark';
import { TPipe } from '../../i18n/t.pipe';
import type { MessageKey } from '../../i18n/messages';
import { localeOf } from '../../i18n/translator';
import { CardInfoDialog, CardInfoDialogData } from '../card-info-dialog';
import { GeneralInfoDialog, GeneralInfoDialogData } from '../general-info-dialog';
import { PlayingCard } from '../playing-card';
import { RoleBadge } from '../role-badge';
import { SkillStates } from '../../skill-states';
import { StrengthenedSkills } from '../../strengthened-skills';
import { lubuForm, seatPortraitGeneralId } from '../lubu-form';
import { shownSlots, SLOT_ICONS, treasureName, underCountText, wornTreasure } from '../equip-slots';
import { TreasureCardsDialog, openTreasureCards } from '../treasure-cards-dialog';

// The live state (the board's visible, redacted state) and the seat to show. A signal, so the window follows the game.
export interface SeatDetailsData {
  state: Signal<GameState>;
  registry: ContentRegistry;
  seatId: string;
  // The seat whose board this is, so its own role reads "Your Role".
  viewerSeatId?: string | null;
}

interface CardSection {
  key: string;
  title: MessageKey;
  cards: { card: CardInstance; name: string; countsAs: string | null }[];
}

// What a tap on a phone seat tile opens (spec, "The phone board"): everything the tile is too small to show, by name,
// with each General and card opening its existing info window. It shows only what the visible state holds.
@Component({
  selector: 'app-seat-details-dialog',
  imports: [MatDialogTitle, MatDialogContent, MatDialogActions, MatButtonModule, MatIconModule, PlayingCard, RoleBadge, SkillStates, StrengthenedSkills, TPipe],
  template: `
    @if (seat(); as seat) {
      <h2 mat-dialog-title [attr.data-force]="force()">{{ name() }}</h2>
      <mat-dialog-content>
        <p class="summary">
          {{ 'seat.hp' | t: { hp: seat.combinedHp, max: seat.maxCombinedHp } }} · {{ 'seat.handAria' | t: { n: handCount() } }}
        </p>
        <!-- Only a role the view carries: your own, the Lord's, a dead seat's (Identity). -->
        @if (seat.role; as role) {
          <p class="role"><app-role-badge [role]="role" [you]="seat.id === data.viewerSeatId" /></p>
        }
        @if (states().length) {
          <p class="states">
            @for (state of states(); track state) {
              <span class="state">{{ state }}</span>
            }
          </p>
        }
        <div class="generals">
          @for (g of generals(); track g.slot) {
            <section class="general" [attr.data-slot]="g.slot">
              @if (g.hidden) {
                <img class="portrait hidden" [src]="hiddenArt" alt="" />
                <div class="text"><span class="general-name">{{ 'avatar.hidden' | t }}</span></div>
              } @else {
                <button type="button" class="open-general" (click)="openGeneral(g.id, g.portraitId, g.slot)">
                  <img class="portrait" [src]="g.url" alt="" />
                  <span class="text">
                    <span class="general-name">{{ g.name }}</span>
                    @for (skill of g.skills; track skill.name) {
                      <span class="skill" [class.lost]="skill.states.includes('lost')">{{ skill.name }}<app-skill-states [states]="skill.states" /></span>
                      <!-- The names are enough for the others, whose text is in the General's window. -->
                      @if (skill.states.includes('strengthened')) {
                        <span class="skill-text">{{ skill.text }}</span>
                        @if (skill.addedText; as added) {
                          <span class="skill-text">{{ added }}</span>
                        }
                      }
                      @if (skill.strengthens; as stronger) {
                        <app-strengthened-skills class="skill-text" [class.lost]="skill.states.includes('lost')" [skills]="stronger" />
                      }
                    }
                  </span>
                </button>
              }
              @if (g.removedName; as removed) {
                <p class="stands-in">{{ 'general.standsInFor' | t: { general: removed } }}</p>
              }
              @if (g.form; as form) {
                <p class="form">{{ 'seat.form' | t: { form: form } }}</p>
              }
            </section>
          }
        </div>
        <!-- Skills the player holds, whatever becomes of the Generals (Bold Resolve). -->
        @if (playerSkills().length) {
          <section class="player-skills">
            <h3>{{ 'seat.playerSkills' | t }}</h3>
            @for (skill of playerSkills(); track skill.name) {
              <span class="skill">{{ skill.name }}</span>
              <p class="skill-text">{{ skill.text }}</p>
            }
          </section>
        }
        <div class="cards-area" [class.with-judgment]="judgmentCards().length > 0">
        <section class="equipment" [class.with-treasure]="!!seat.underTreasure">
          <h3>{{ 'seat.equipment' | t }}</h3>
          <div class="slots">
            @for (s of equipmentSlots(); track s.slot) {
              @if (s.card; as equipped) {
                <button type="button" class="card slot" [attr.data-slot]="s.slot" [attr.aria-label]="s.name" (click)="openCard(equipped, s.name)">
                  <app-playing-card [card]="equipped" />
                </button>
              } @else {
                <div class="slot empty" [attr.data-slot]="s.slot" [attr.title]="'seat.slotEmpty' | t: { slot: s.label }">
                  <mat-icon aria-hidden="true">{{ s.icon }}</mat-icon>
                  <span>{{ s.label }}</span>
                </div>
              }
            }
          </div>
          <!-- How many cards lie under the Treasure: everyone sees the number, only its wearer can open them. -->
          @if (underCards().length > 0 && treasure()) {
            @if (seat.id === data.viewerSeatId) {
              <button type="button" class="card under-count" (click)="openUnder()">{{ underLabel() }}</button>
            } @else {
              <p class="under-count">{{ underLabel() }}</p>
            }
          }
        </section>
        @if (judgmentCards().length) {
          <section class="judgment">
            <h3>{{ 'seat.judgment' | t }}</h3>
            <div class="slots">
              @for (entry of judgmentCards(); track entry.card.instanceId) {
                <button type="button" class="card slot" [attr.aria-label]="entry.name" (click)="openCard(entry.card, entry.name)">
                  <app-playing-card [card]="entry.card" />
                  @if (entry.countsAs; as countsAs) {
                    <span class="counts-as">{{ 'seat.countsAs' | t: { card: countsAs } }}</span>
                  }
                </button>
              }
            </div>
          </section>
        }
        </div>
        @for (section of sections(); track section.key) {
          <section [class]="section.key">
            <h3>{{ section.title | t }}</h3>
            @for (entry of section.cards; track entry.card.instanceId) {
              <button type="button" class="card" (click)="openCard(entry.card, entry.name)">
                {{ entry.name }}
                @if (entry.countsAs; as countsAs) {
                  <span class="counts-as">{{ 'seat.countsAs' | t: { card: countsAs } }}</span>
                }
              </button>
            }
          </section>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-flat-button type="button" class="close" (click)="ref.close()">{{ 'ui.close' | t }}</button>
      </mat-dialog-actions>
    }
  `,
  styles: `
    /* Material's own title colour rule is more specific than a bare h2, so the class is part of the selector. */
    h2.mdc-dialog__title { color: var(--force-text, inherit); }
    .summary, .states, .form, .stands-in, .role { margin: 0 0 8px; font-size: 14px; }
    .summary { font-weight: 700; }
    .states { display: flex; flex-wrap: wrap; gap: 6px; }
    .state { padding: 2px 8px; border-radius: 10px; background: var(--mat-sys-surface-container-high); font-size: 14px; }
    .generals { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 8px; }
    .general { flex: 1 1 200px; min-width: 0; }
    .open-general {
      display: flex; gap: 10px; align-items: flex-start; width: 100%; min-height: 44px; padding: 4px; text-align: left;
      border: 1px solid var(--mat-sys-outline-variant); border-radius: 8px; background: transparent; color: inherit; font: inherit; cursor: pointer;
    }
    .general:has(.hidden) { display: flex; gap: 10px; align-items: center; }
    .portrait { flex: none; width: 48px; height: 64px; object-fit: cover; object-position: top; border-radius: 6px; }
    .portrait.hidden { background: var(--mat-sys-surface-container-high); }
    .text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .general-name { font-size: 14px; font-weight: 600; }
    .skill { font-size: 14px; color: var(--mat-sys-on-surface-variant); }
    .skill-text { font-size: 14px; }
    .player-skills .skill-text { margin: 2px 0 8px; }
    .lost { opacity: 0.6; }
    h3 { margin: 8px 0 4px; font-size: 14px; font-weight: 600; }
    .card {
      display: block; width: 100%; min-height: 44px; margin-bottom: 4px; padding: 4px 10px; text-align: left;
      border: 1px solid var(--mat-sys-outline-variant); border-radius: 8px; background: transparent; color: inherit; font-size: 14px; cursor: pointer;
    }
    .slots { display: grid; grid-template-columns: repeat(4, 70px); gap: 8px; justify-content: space-around; }
    .equipment.with-treasure .slots { grid-template-columns: repeat(5, 70px); }
    /* With Judgment cards: Equipment 2 x 2 on the left, Judgment in up to 3 columns on the right (spec 3g). */
    .cards-area.with-judgment { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 0 24px; }
    .cards-area.with-judgment .equipment .slots { grid-template-columns: repeat(2, 70px); justify-content: start; }
    .cards-area.with-judgment .equipment.with-treasure .slots { grid-template-columns: repeat(3, 70px); }
    .cards-area.with-judgment .judgment .slots { grid-template-columns: repeat(3, 70px); justify-content: start; }
    .card.slot { width: auto; min-height: 0; margin: 0; padding: 0; border: 0; border-radius: 4px; background: none; }
    .under-count { margin: 8px 0 4px; font-size: 14px; }
    .judgment .counts-as { width: 70px; }
    .slot.empty {
      box-sizing: border-box; width: 70px; height: 96px; display: flex; flex-direction: column; align-items: center; justify-content: center;
      gap: 4px; padding: 4px; text-align: center; border: 1px dashed var(--mat-sys-outline); border-radius: 4px; opacity: 0.55; font-size: 12px;
    }
    .counts-as { display: block; font-size: 12px; color: var(--mat-sys-on-surface-variant); }
  `,
})
export class SeatDetailsDialog {
  protected readonly data = inject<SeatDetailsData>(MAT_DIALOG_DATA);
  protected readonly ref = inject(MatDialogRef<SeatDetailsDialog>);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18n);
  private readonly artSets = inject(ArtSets);

  private readonly state = computed(() => this.data.state());
  protected readonly seat = computed(() => this.state().seats.find((s) => s.id === this.data.seatId) ?? null);
  protected readonly name = computed(() => seatName(this.state().players, this.data.seatId, this.i18n.translator));
  protected readonly force = computed(() => {
    const seat = this.seat();
    return seat ? seatForce(seat) : 'none';
  });
  protected readonly handCount = computed(() => this.zone(this.seat()?.hand.zoneId).length);

  protected readonly states = computed(() => {
    const seat = this.seat();
    if (!seat) return [];
    const t = (key: MessageKey) => this.i18n.t(key);
    const states: string[] = [];
    const form = lubuForm(seat);
    if (form) states.push(t(form === 'enraged' ? 'seat.lubuForm.enraged' : 'seat.lubuForm.divine'));
    if (seat.generals?.main.lord) states.push(t('seat.lord'));
    if (seat.eliminated) states.push(t('seat.eliminated'));
    else if (seat.retreat) {
      const n = seat.retreat.turnsLeft;
      states.push(`${t('seat.retreat')} (${this.i18n.t(n === 1 ? 'seat.retreatTurns.one' : 'seat.retreatTurns.other', { n })})`);
    } else if (isSeatDying(this.state(), seat.id)) states.push(t('seat.dying'));
    if (!seat.eliminated && isAway(this.state(), seat.id)) states.push(t('seat.luredAway'));
    for (const colour of barredColours(this.state(), seat.id)) states.push(t(barredText(colour)));
    if (seat.faceDown) states.push(t('seat.faceDown'));
    if (seat.chained) states.push(t('seat.chained'));
    if (seat.silenced) states.push(t('seat.noSkills'));
    else for (const slot of seat.silencedSlots ?? []) states.push(t(slot === 'main' ? 'seat.noSkillsMain' : 'seat.noSkillsDeputy'));
    return states;
  });

  // What the game has done to the seat's skills.
  private readonly notes = computed(() => skillNotes(this.state(), this.data.seatId, this.data.registry));

  protected readonly generals = computed(() => {
    const seat = this.seat();
    if (!seat?.generals) return [];
    const generals = seat.generals;
    return generalSlots(generals).map((slot) => this.general(slot, generals[slot]!));
  });

  protected readonly playerSkills = computed(() => playerSkillLines(this.seat(), localeOf(this.i18n.translator)));

  protected readonly hiddenArt = HIDDEN_GENERAL_ART_URL;

  // The seat's Equipment slots in their fixed order, filled or not (spec 3f).
  protected readonly equipmentSlots = computed(() => {
    const seat = this.seat();
    if (!seat) return [];
    const cards = this.zone(seat.equipped.zoneId);
    return shownSlots(seat).map((slot) => {
      const card = cards.find((c) => equipSlotOf(c.definitionId) === slot) ?? null;
      return { slot, card, name: card ? this.cardName(card.definitionId) : '', label: this.i18n.t(SLOT_ICONS[slot].label), icon: SLOT_ICONS[slot].icon };
    });
  });

  // The Treasure the seat wears, its name, and the cards under it (masked unless the seat is the viewer's own).
  protected readonly treasure = computed(() => wornTreasure(this.zone(this.seat()?.equipped.zoneId)));
  private readonly underName = computed(() => treasureName(this.treasure(), this.i18n.translator));
  protected readonly underCards = computed(() => this.zone(this.seat()?.underTreasure?.zoneId));
  protected readonly underLabel = computed(() => underCountText(this.underCards().length, this.zone(this.seat()?.equipped.zoneId), this.i18n.translator));

  // The window that lists them, closed with this one (the board closes this one when it goes).
  private treasureDialog: MatDialogRef<TreasureCardsDialog> | null = null;
  private readonly closeTreasureOnLeave = inject(DestroyRef).onDestroy(() => this.treasureDialog?.close());

  protected openUnder(): void {
    this.treasureDialog = openTreasureCards(this.dialog, { cards: this.underCards, treasure: this.underName });
  }

  // Judgment cards as card faces, with what a card counts as; none at all when there are none (spec 3g).
  protected readonly judgmentCards = computed(() => {
    const seat = this.seat();
    if (!seat) return [];
    const countsAs = this.state().zones.find((z) => z.id === seat.judgment.zoneId)?.countsAs ?? {};
    return this.zone(seat.judgment.zoneId).map((card) => ({
      card,
      name: this.cardName(card.definitionId),
      countsAs: countsAs[card.instanceId] ? this.cardName(countsAs[card.instanceId]) : null,
    }));
  });

  protected readonly sections = computed<CardSection[]>(() => {
    const seat = this.seat();
    if (!seat) return [];
    const section = (key: string, title: MessageKey, cards: CardInstance[]): CardSection => ({
      key,
      title,
      cards: cards.map((card) => ({ card, name: this.cardName(card.definitionId), countsAs: null })),
    });
    return [
      section('pile', 'seat.underGeneral', this.zone(seat.pile?.zoneId)),
      section('stash', 'seat.farms', [...this.zone(seat.stash?.zoneId), ...this.zone(seat.stars?.zoneId)]),
    ].filter((s) => s.cards.length > 0);
  });

  protected openGeneral(generalDefinitionId: string, portraitId: string, slot: 'main' | 'deputy'): void {
    const gainedSkillIds = gainedByGeneral(this.seat(), slot);
    const notes = skillNotesOn(this.notes(), slot);
    const removedGeneralId = this.seat()?.generals?.[slot]?.removed;
    const data = { generalDefinitionId, portraitId, gainedSkillIds, skillNotes: notes, ...(removedGeneralId ? { removedGeneralId } : {}) };
    this.dialog.open<GeneralInfoDialog, GeneralInfoDialogData>(GeneralInfoDialog, { data, width: 'min(92vw, 520px)' });
  }

  protected openCard(card: CardInstance, name: string): void {
    this.dialog.open<CardInfoDialog, CardInfoDialogData>(CardInfoDialog, { data: { card, name }, width: 'min(92vw, 480px)' });
  }

  private general(slot: 'main' | 'deputy', general: GeneralInstance) {
    const id = general.generalDefinitionId;
    const locale = localeOf(this.i18n.translator);
    const forms = this.seat()?.forms;
    const chosen = forms?.chosen && forms.slot === slot ? forms.chosen : null;
    const form = chosen
      ? this.i18n.t('seat.formName', { general: generalDisplayData(chosen.generalId, locale)?.name ?? this.i18n.t('seat.formFallback'), skill: abilityName(chosen.skillId, locale) })
      : null;
    if (id === 'hidden') return { slot, id, portraitId: id, hidden: true, url: null, name: '', skills: [] as NotedSkillLine[], form, removedName: null };
    const display = generalDisplayData(id, locale);
    const portraitId = this.seat() ? seatPortraitGeneralId(this.seat()!, id) : id;
    // A printed skill tied to the other slot does not exist in this one.
    const printed = (display?.skills ?? []).filter((s) => !s.slotOnly || s.slotOnly === slot);
    const gained = gainedByGeneral(this.seat(), slot).flatMap((skillId) => gainedSkillDisplayData(skillId, locale) ?? []);
    return {
      slot,
      id,
      portraitId,
      hidden: false,
      url: generalSkinUrl(portraitId, this.artSets.choice()),
      name: display?.name ?? generalDisplayName(id, this.i18n.translator),
      skills: notedSkillLines([...printed, ...gained], skillNotesOn(this.notes(), slot), locale),
      form,
      removedName: general.removed ? (generalDisplayData(general.removed, locale)?.name ?? generalDisplayName(general.removed, this.i18n.translator)) : null,
    };
  }

  private zone(zoneId: string | undefined): CardInstance[] {
    return zoneId ? (this.state().zones.find((z) => z.id === zoneId)?.cards ?? []) : [];
  }

  private cardName(definitionId: string): string {
    return cardIdDisplayName(definitionId, this.i18n.translator);
  }
}
