import { Component, computed, inject } from '@angular/core';
import { abilityName, modeSkillText } from 'content';
import { I18n } from '../../../i18n/i18n.service';
import { TPipe } from '../../../i18n/t.pipe';

// The Landlord's two own skills, by ability id. Their names and texts come from the content package, so they read the
// same here as on the board.
const LANDLORD_SKILLS = ['soar', 'domineer'];

// Landlord's Skills page.
@Component({
  selector: 'app-rules-landlord-skills',
  imports: [TPipe],
  styleUrls: ['../rules-page.css'],
  template: `
    <h2>{{ 'rules.identity.landlord.skillsHead' | t }}</h2>
    @for (skill of skills(); track skill.id) {
      <h4>{{ skill.name }}</h4>
      <p>{{ skill.text }}</p>
    }
  `,
})
export class RulesLandlordSkills {
  private readonly i18n = inject(I18n);
  protected readonly skills = computed(() => {
    const locale = this.i18n.locale();
    return LANDLORD_SKILLS.map((id) => ({ id, name: abilityName(id, locale), text: modeSkillText(id, locale) ?? '' }));
  });
}
