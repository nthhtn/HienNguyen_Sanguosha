import { Component, computed, inject } from '@angular/core';
import { abilityName, generalDisplayData, modeSkillText } from 'content';
import { I18n } from '../../../i18n/i18n.service';
import type { MessageKey } from '../../../i18n/messages';
import { TPipe } from '../../../i18n/t.pipe';
import { RichText } from '../rich-text';
import { RulesContents } from '../rules-groups';

// Lü Bu's skills in his two forms and the Allies' own, by ability id. Their names and texts come from the content package,
// so they read the same here as on the board.
// The two Lü Bu keeps are printed on Generals (Lü Bu and Ma Chao); the other four belong to the mode.
const SKILLS: { id: string; printedOn?: string }[] = [
  { id: 'matchless', printedOn: 'lu-bu' },
  { id: 'horsemanship', printedOn: 'ma-chao' },
  { id: 'asura' },
  { id: 'divine-wrath' },
  { id: 'divine-halberd' },
  { id: 'ally-reforge' },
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
      @for (skill of skills(); track skill.id) {
        <h4>{{ skill.name }}</h4>
        <p>{{ skill.text }}</p>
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
  protected readonly skills = computed(() => {
    const locale = this.i18n.locale();
    return SKILLS.map(({ id, printedOn }) => {
      const name = abilityName(id, locale);
      const printed = printedOn ? generalDisplayData(printedOn, locale)?.skills.find((skill) => skill.name === name)?.text : undefined;
      return { id, name, text: modeSkillText(id, locale) ?? printed ?? '' };
    });
  });
}
