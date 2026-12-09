import { Component } from '@angular/core';
import type { IdentityRole } from 'content';
import type { MessageKey } from '../../../i18n/messages';
import { TPipe } from '../../../i18n/t.pipe';
import { RichText } from '../rich-text';

const ROLES = ['lord', 'loyalist', 'rebel', 'traitor'] as const satisfies readonly IdentityRole[];

// Identity's Overview: what the game is, the four roles, a game in four beats. Text only; the design leaves scenes out.
@Component({
  selector: 'app-rules-identity-overview',
  imports: [RichText, TPipe],
  styleUrls: ['../rules-page.css'],
  template: `
    <h2>{{ 'nav.rules.overview' | t }}</h2>
    <p class="lead">{{ 'rules.identity.overview.lead' | t }}</p>
    <p><app-rich key="rules.identity.overview.intro" /></p>
    <h3>{{ 'rules.identity.overview.rolesHead' | t }}</h3>
    <ul>
      @for (role of roles; track role.id) {
        <li>
          <b>{{ role.name | t }}.</b>&ngsp;<app-rich [key]="role.text" />
        </li>
      }
    </ul>
    <h3>{{ 'rules.overview.beats' | t }}</h3>
    <ol class="steps">
      @for (beat of beats; track beat) {
        <li>
          <div class="body">
            <p>
              <b>{{ beatTitleKey(beat) | t }}.</b>&ngsp;<app-rich [key]="beatKey(beat)" />
            </p>
          </div>
        </li>
      }
    </ol>
    <p class="next"><app-rich key="rules.identity.overview.next" /></p>
  `,
})
export class RulesIdentityOverview {
  protected readonly beats = [1, 2, 3, 4] as const;
  protected readonly beatTitleKey = (n: number) => `rules.overview.beat${n}.title` as MessageKey;
  protected readonly beatKey = (n: number) => `rules.identity.overview.beat${n}` as MessageKey;
  protected readonly roles: { id: IdentityRole; name: MessageKey; text: MessageKey }[] = ROLES.map((id) => ({
    id,
    name: `role.${id}` as MessageKey,
    text: `rules.identity.setup.${id}` as MessageKey,
  }));
}
