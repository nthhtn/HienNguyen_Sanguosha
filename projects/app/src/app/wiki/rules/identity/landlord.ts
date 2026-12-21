import { Component, computed, inject } from '@angular/core';
import { abilityName, modeSkillText } from 'content';
import { I18n } from '../../../i18n/i18n.service';
import { TPipe } from '../../../i18n/t.pipe';
import { RichText } from '../rich-text';

// The Landlord's two own skills, by ability id. Their names and texts come from the content package, so they read the
// same here as on the board.
const LANDLORD_SKILLS = ['soar', 'domineer'];

// Landlord's rules page: the six confirmed rules, then the Landlord's two skills.
@Component({
  selector: 'app-rules-identity-landlord',
  imports: [RichText, TPipe],
  styleUrls: ['../rules-page.css'],
  template: `
    <h2>{{ 'rules.identity.group.landlord' | t }}</h2>
    <p class="lead">{{ 'rules.identity.landlord.lead' | t }}</p>
    <h3>{{ 'rules.identity.landlord.rulesHead' | t }}</h3>
    <ol>
      <li><app-rich key="rules.identity.landlord.rule1" /></li>
      <li><app-rich key="rules.identity.landlord.rule2" /></li>
      <li><app-rich key="rules.identity.landlord.rule3" /></li>
      <li><app-rich key="rules.identity.landlord.rule4" /></li>
      <li><app-rich key="rules.identity.landlord.rule5" /></li>
      <li><app-rich key="rules.identity.landlord.rule6" /></li>
    </ol>
    <h3>{{ 'rules.identity.landlord.skillsHead' | t }}</h3>
    @for (skill of skills(); track skill.id) {
      <h4>{{ skill.name }}</h4>
      <p>{{ skill.text }}</p>
    }
  `,
})
export class RulesIdentityLandlord {
  private readonly i18n = inject(I18n);
  protected readonly skills = computed(() => {
    const locale = this.i18n.locale();
    return LANDLORD_SKILLS.map((id) => ({ id, name: abilityName(id, locale), text: modeSkillText(id, locale) ?? '' }));
  });
}
