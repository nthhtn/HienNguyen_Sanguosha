import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { gainedSkillDisplayData, generalDisplayData, notedSkillLines, type SkillNote } from 'content';
import { generalDisplayName } from '../labels';
import { CardArt } from './card-art';
import { I18n } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';
import { SkillTraits } from '../skill-traits';
import { SkillStates } from '../skill-states';
import { StrengthenedSkills } from '../strengthened-skills';

export interface GeneralInfoDialogData {
  generalDefinitionId: string;
  // The id whose picture shows, when it is not the General's own (Lü Bu's form in Hulao Gate).
  portraitId?: string;
  // The General a Soldier stands in for.
  removedGeneralId?: string;
  // Skills this seat holds on this General besides the printed ones (gained in a mode), shown after them.
  gainedSkillIds?: readonly string[];
  // What the game has done to this General's skills in this seat (strengthened, used, lost).
  skillNotes?: readonly SkillNote[];
}

// Read-only General details (art, title, skills), opened from a seat's avatar.
@Component({
  selector: 'app-general-info-dialog',
  imports: [MatDialogModule, MatButtonModule, CardArt, SkillTraits, SkillStates, StrengthenedSkills, TPipe],
  template: `
    <h2 mat-dialog-title>{{ name }}</h2>
    <mat-dialog-content class="content">
      <app-card-art size="large" [skin]="true" [id]="data.portraitId ?? data.generalDefinitionId" [label]="name" />
      <div class="details">
        @if (display?.title; as title) {
          <div class="title">{{ title }}</div>
        }
        @if (removedName; as removed) {
          <p class="stands-in">{{ 'general.standsInFor' | t: { general: removed } }}</p>
        }
        @if (skills.length) {
          <ul class="skills">
            @for (skill of skills; track skill.name) {
              <li [class.not-in-game]="skill.inGame === false" [class.lost]="skill.states.includes('lost')"><strong>{{ skill.name }}</strong><app-skill-traits [traits]="skill.traits" /><app-skill-states [states]="skill.states" /> {{ skill.text }}
                @if (skill.addedText; as added) { <span class="added">{{ added }}</span> }
                @if (skill.strengthens; as stronger) { <app-strengthened-skills [skills]="stronger" /> }
                @if (skill.inGame === false) { <em class="not-in-game-hint">{{ 'wiki.notInGame' | t }}</em> }</li>
            }
          </ul>
        } @else {
          <p class="empty">{{ 'general.noSkills' | t }}</p>
        }
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>{{ 'ui.close' | t }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    .content { display: flex; gap: 16px; align-items: flex-start; }
    .details { flex: 1; min-width: 0; }
    .title { font-style: italic; color: #666; margin-bottom: 8px; }
    .skills { padding-left: 1.1em; margin: 0; }
    .skills li { margin-bottom: 6px; }
    .skills li.not-in-game, .skills li.lost { opacity: 0.6; }
    .stands-in { margin: 0 0 8px; }
    .added { display: block; margin-top: 2px; }
    .empty { color: #666; }
    @media (max-width: 480px) { .content { flex-direction: column; align-items: center; } }
  `,
})
export class GeneralInfoDialog {
  protected readonly data = inject<GeneralInfoDialogData>(MAT_DIALOG_DATA);
  private readonly i18n = inject(I18n);
  protected readonly display = generalDisplayData(this.data.generalDefinitionId, this.i18n.locale());
  protected readonly skills = notedSkillLines(
    [...(this.display?.skills ?? []), ...(this.data.gainedSkillIds ?? []).flatMap((id) => gainedSkillDisplayData(id, this.i18n.locale()) ?? [])],
    this.data.skillNotes ?? [],
    this.i18n.locale()
  );
  protected readonly name = this.display?.name ?? generalDisplayName(this.data.generalDefinitionId, this.i18n.translator);
  protected readonly removedName = this.data.removedGeneralId
    ? (generalDisplayData(this.data.removedGeneralId, this.i18n.locale())?.name ?? generalDisplayName(this.data.removedGeneralId, this.i18n.translator))
    : null;
}
