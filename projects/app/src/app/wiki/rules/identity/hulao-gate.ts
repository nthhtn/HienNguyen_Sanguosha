import { Component, computed, inject } from '@angular/core';
import { abilityName, generalDisplayData, modeSkillText } from 'content';
import { I18n } from '../../../i18n/i18n.service';
import type { MessageKey } from '../../../i18n/messages';
import { TPipe } from '../../../i18n/t.pipe';
import { RichText } from '../rich-text';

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

// The rules, in four groups: each is a heading and the catalog keys of its sentences.
const SECTIONS: { head: MessageKey; rules: MessageKey[] }[] = [
  {
    head: 'rules.identity.hulaoGate.setupHead',
    rules: ['rules.identity.hulaoGate.setup1', 'rules.identity.hulaoGate.setup2', 'rules.identity.hulaoGate.setup3', 'rules.identity.hulaoGate.setup4', 'rules.identity.hulaoGate.setup5'],
  },
  { head: 'rules.identity.hulaoGate.lubuHead', rules: ['rules.identity.hulaoGate.lubu1', 'rules.identity.hulaoGate.lubu2', 'rules.identity.hulaoGate.lubu3'] },
  {
    head: 'rules.identity.hulaoGate.allyHead',
    rules: ['rules.identity.hulaoGate.ally1', 'rules.identity.hulaoGate.ally2', 'rules.identity.hulaoGate.ally3', 'rules.identity.hulaoGate.ally4', 'rules.identity.hulaoGate.ally5'],
  },
  { head: 'rules.identity.hulaoGate.winHead', rules: ['rules.identity.hulaoGate.win1', 'rules.identity.hulaoGate.win2', 'rules.identity.hulaoGate.win3'] },
];

// Hulao Gate's rules page: setup, the flip, the Allies and winning, then the skills of both sides.
@Component({
  selector: 'app-rules-identity-hulao-gate',
  imports: [RichText, TPipe],
  styleUrls: ['../rules-page.css'],
  template: `
    <h2>{{ 'rules.identity.group.hulaoGate' | t }}</h2>
    <p class="lead">{{ 'rules.identity.hulaoGate.lead' | t }}</p>
    @for (section of sections; track section.head) {
      <h3>{{ section.head | t }}</h3>
      <ul>
        @for (rule of section.rules; track rule) {
          <li><app-rich [key]="rule" /></li>
        }
      </ul>
    }
    <h3>{{ 'rules.identity.hulaoGate.skillsHead' | t }}</h3>
    @for (skill of skills(); track skill.id) {
      <h4>{{ skill.name }}</h4>
      <p>{{ skill.text }}</p>
    }
  `,
})
export class RulesIdentityHulaoGate {
  private readonly i18n = inject(I18n);
  protected readonly sections = SECTIONS;
  protected readonly skills = computed(() => {
    const locale = this.i18n.locale();
    return SKILLS.map(({ id, printedOn }) => {
      const name = abilityName(id, locale);
      const printed = printedOn ? generalDisplayData(printedOn, locale)?.skills.find((skill) => skill.name === name)?.text : undefined;
      return { id, name, text: modeSkillText(id, locale) ?? printed ?? '' };
    });
  });
}
