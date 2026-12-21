import { Component, computed, inject } from '@angular/core';
import { abilityName, modeSkillText } from 'content';
import type { MessageKey } from '../../../i18n/messages';
import { I18n } from '../../../i18n/i18n.service';
import { TPipe } from '../../../i18n/t.pipe';
import { RichText } from '../rich-text';
import { RulesContents } from '../rules-groups';

// The Landlord's two own skills, by ability id. Their names and texts come from the content package, so they read the
// same here as on the board.
const LANDLORD_SKILLS = ['soar', 'domineer'];

// Landlord's entry in the Other Modes tab: one page that says how the mode differs from Identity, in sections.
@Component({
  selector: 'app-rules-other-landlord',
  imports: [RichText, TPipe, RulesContents],
  styleUrls: ['../rules-page.css'],
  styles: `
    section { scroll-margin-top: 80px; }
    section + section { margin-top: 32px; padding-top: 16px; border-top: 1px solid var(--mat-sys-outline-variant); }
  `,
  template: `
    <h2>{{ 'rules.identity.group.landlord' | t }}</h2>
    <p class="lead">{{ 'rules.identity.landlord.lead' | t }}</p>
    <p><app-rich key="rules.identity.landlord.basedOn" /></p>
    <p><app-rich key="rules.identity.landlord.library" /></p>
    <app-rules-contents [items]="sections" />
    <section id="setup">
      <h3>{{ 'rules.identity.landlord.setupHead' | t }}</h3>
      <ul>
        <li><app-rich key="rules.identity.landlord.rule1" /></li>
        <li><app-rich key="rules.identity.landlord.rule2" /></li>
      </ul>
    </section>
    <section id="changes">
      <h3>{{ 'rules.identity.landlord.changesHead' | t }}</h3>
      <ul>
        <li><app-rich key="rules.identity.landlord.rule4" /></li>
        <li><app-rich key="rules.identity.landlord.rule5" /></li>
      </ul>
    </section>
    <section id="winning">
      <h3>{{ 'rules.identity.landlord.winningHead' | t }}</h3>
      <p><app-rich key="rules.identity.landlord.rule6" /></p>
    </section>
    <section id="skills">
      <h3>{{ 'rules.identity.landlord.skillsHead' | t }}</h3>
      <p><app-rich key="rules.identity.landlord.rule3" /></p>
      @for (skill of skills(); track skill.id) {
        <h4>{{ skill.name }}</h4>
        <p>{{ skill.text }}</p>
      }
    </section>
  `,
})
export class RulesOtherLandlord {
  private readonly i18n = inject(I18n);
  protected readonly sections: { id: string; label: MessageKey }[] = [
    { id: 'setup', label: 'rules.identity.landlord.setupHead' },
    { id: 'changes', label: 'rules.identity.landlord.changesHead' },
    { id: 'winning', label: 'rules.identity.landlord.winningHead' },
    { id: 'skills', label: 'rules.identity.landlord.skillsHead' },
  ];
  protected readonly skills = computed(() => {
    const locale = this.i18n.locale();
    return LANDLORD_SKILLS.map((id) => ({ id, name: abilityName(id, locale), text: modeSkillText(id, locale) ?? '' }));
  });
}
