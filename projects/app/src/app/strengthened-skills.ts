import { Component, input } from '@angular/core';

// The skills a skill makes stronger, each with its stronger text, under that skill's own text. Spans only, so it may stand in a
// button.
@Component({
  selector: 'app-strengthened-skills',
  template: `@for (skill of skills(); track skill.name) {<span class="stronger"><strong>{{ skill.name }}:</strong> {{ skill.text }}</span>}`,
  styles: `
    :host { display: block; }
    .stronger { display: block; margin: 4px 0 0 6px; padding-left: 8px; border-left: 2px solid var(--mat-sys-outline-variant); }
  `,
})
export class StrengthenedSkills {
  readonly skills = input.required<readonly { name: string; text: string }[]>();
}
