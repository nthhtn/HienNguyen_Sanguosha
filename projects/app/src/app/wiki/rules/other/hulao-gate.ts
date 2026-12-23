import { Component, computed, inject } from '@angular/core';
import { abilityName, generalDisplayData, generalSkinUrl, modeSkillText } from 'content';
import { ArtSets } from '../../../art-sets.service';
import { LUBU_PORTRAIT_IDS } from '../../../game-board/lubu-form';
import { I18n } from '../../../i18n/i18n.service';
import type { MessageKey } from '../../../i18n/messages';
import { TPipe } from '../../../i18n/t.pipe';
import { RichText } from '../rich-text';
import { RulesContents } from '../rules-groups';

// Lü Bu's skills in his two forms and the Allies' own, by ability id. Their names and texts come from the content package,
// so they read the same here as on the board.
// The two Lü Bu keeps are printed on Generals (Lü Bu and Ma Chao); the other four belong to the mode.
// Grouped by form: each of Lü Bu's two forms shows its picture, the Allies' skill has none.
type SkillDef = { id: string; printedOn?: string };
const GROUPS: { id: string; head: MessageKey; form?: keyof typeof LUBU_PORTRAIT_IDS; note?: MessageKey; skills: SkillDef[] }[] = [
  { id: 'divine', head: 'seat.lubuForm.divine', form: 'divine', skills: [{ id: 'matchless', printedOn: 'lu-bu' }, { id: 'horsemanship', printedOn: 'ma-chao' }] },
  {
    id: 'enraged',
    head: 'seat.lubuForm.enraged',
    form: 'enraged',
    note: 'rules.identity.hulaoGate.skillsEnragedNote',
    skills: [{ id: 'asura' }, { id: 'divine-wrath' }, { id: 'divine-halberd' }],
  },
  { id: 'allies', head: 'rules.identity.hulaoGate.skillsAlliesHead', skills: [{ id: 'ally-reforge' }] },
];

// The rules, in four sections: each is an anchor, a heading and the catalog keys of its sentences.
const SECTIONS: { id: string; head: MessageKey; rules: MessageKey[] }[] = [
  {
    id: 'setup',
    head: 'rules.identity.hulaoGate.setupHead',
    rules: ['rules.identity.hulaoGate.setup1', 'rules.identity.hulaoGate.setup2', 'rules.identity.hulaoGate.setup3', 'rules.identity.hulaoGate.setup4', 'rules.identity.hulaoGate.setup5'],
  },
  { id: 'flip', head: 'rules.identity.hulaoGate.lubuHead', rules: ['rules.identity.hulaoGate.lubu1', 'rules.identity.hulaoGate.lubu2', 'rules.identity.hulaoGate.lubu3'] },
  {
    id: 'allies',
    head: 'rules.identity.hulaoGate.allyHead',
    rules: ['rules.identity.hulaoGate.ally1', 'rules.identity.hulaoGate.ally2', 'rules.identity.hulaoGate.ally3', 'rules.identity.hulaoGate.ally4', 'rules.identity.hulaoGate.ally5'],
  },
  { id: 'winning', head: 'rules.identity.hulaoGate.winHead', rules: ['rules.identity.hulaoGate.win1', 'rules.identity.hulaoGate.win2', 'rules.identity.hulaoGate.win3'] },
];

// Hulao Gate's entry in the Other Modes tab: setup, the flip, the Allies and winning, then the skills of both sides, in sections.
@Component({
  selector: 'app-rules-other-hulao-gate',
  imports: [RichText, TPipe, RulesContents],
  styleUrls: ['../rules-page.css'],
  styles: `
    section { scroll-margin-top: 80px; }
    .group { display: flex; gap: 16px; align-items: flex-start; margin: 8px 0 16px; }
    .group figure { flex: none; margin: 0; width: 180px; }
    .group img { display: block; width: 100%; aspect-ratio: 300 / 422; object-fit: cover; border-radius: 8px; }
    .group-body { flex: 1; min-width: 0; }
    .group-body h4 { margin-top: 0; }
    .group-body h5 { margin: 12px 0 2px; font-size: 1em; }
    .group-body p { margin: 0 0 4px; }
    .note { color: var(--mat-sys-on-surface-variant); }
    @media (max-width: 599px) {
      .group { flex-direction: column; }
      .group figure { width: min(180px, 60%); }
    }
    section + section { margin-top: 32px; padding-top: 16px; border-top: 1px solid var(--mat-sys-outline-variant); }
  `,
  template: `
    <h2>{{ 'rules.identity.group.hulaoGate' | t }}</h2>
    <p class="lead">{{ 'rules.identity.hulaoGate.lead' | t }}</p>
    <app-rules-contents [items]="contents" />
    @for (section of sections; track section.id) {
      <section [id]="section.id">
        <h3>{{ section.head | t }}</h3>
        <ul>
          @for (rule of section.rules; track rule) {
            <li><app-rich [key]="rule" /></li>
          }
        </ul>
      </section>
    }
    <section id="skills">
      <h3>{{ 'rules.identity.hulaoGate.skillsHead' | t }}</h3>
      @for (group of groups(); track group.id) {
        <div class="group" [attr.data-group]="group.id">
          @if (group.url) {
            <figure>
              <img [src]="group.url" [alt]="group.head | t" loading="lazy" />
            </figure>
          }
          <div class="group-body">
            <h4>{{ group.head | t }}</h4>
            @if (group.note) {
              <p class="note">{{ group.note | t }}</p>
            }
            @for (skill of group.skills; track skill.id) {
              <h5>{{ skill.name }}</h5>
              <p>{{ skill.text }}</p>
            }
          </div>
        </div>
      }
    </section>
  `,
})
export class RulesOtherHulaoGate {
  private readonly i18n = inject(I18n);
  protected readonly sections = SECTIONS;
  protected readonly contents: { id: string; label: MessageKey }[] = [
    ...SECTIONS.map(({ id, head }) => ({ id, label: head })),
    { id: 'skills', label: 'rules.identity.hulaoGate.skillsHead' },
  ];
  private readonly artSets = inject(ArtSets);
  protected readonly groups = computed(() => {
    const locale = this.i18n.locale();
    const choice = this.artSets.choice();
    return GROUPS.map(({ skills, form, ...group }) => ({
      ...group,
      url: form ? generalSkinUrl(LUBU_PORTRAIT_IDS[form], choice) : null,
      skills: skills.map(({ id, printedOn }) => {
        const name = abilityName(id, locale);
        const printed = printedOn ? generalDisplayData(printedOn, locale)?.skills.find((skill) => skill.name === name)?.text : undefined;
        return { id, name, text: modeSkillText(id, locale) ?? printed ?? '' };
      }),
    }));
  });
}
