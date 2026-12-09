import { Component } from '@angular/core';
import type { IdentityRole } from 'content';
import type { MessageKey } from '../../../i18n/messages';
import { TPipe } from '../../../i18n/t.pipe';
import { RichText } from '../rich-text';
import { SceneFrame } from '../scene/scene-frame';
import { SceneSeat } from '../scene/scene-seat';

const ROLES = ['lord', 'loyalist', 'rebel', 'traitor'] as const satisfies readonly IdentityRole[];

// Identity's Overview: what the game is, the four roles, a game in four beats. Text only; the design leaves scenes out.
@Component({
  selector: 'app-rules-identity-overview',
  imports: [RichText, TPipe, SceneFrame, SceneSeat],
  styleUrls: ['../rules-page.css', '../scene/scene.css'],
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
    <app-scene caption="rules.identity.overview.rolesCap">
      <div class="scene-row top">
        @for (seat of seats; track seat.n) {
          <app-scene-seat [general]="seat.general" [n]="seat.n" [role]="seat.role" />
        }
      </div>
    </app-scene>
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
    <app-scene caption="rules.identity.overview.winExampleCap">
      <div class="scene-row top">
        @for (seat of winExample; track seat.n) {
          <app-scene-seat [general]="seat.general" [n]="seat.n" [role]="seat.role" [out]="seat.out" />
        }
      </div>
      <p><app-rich key="rules.identity.overview.winExample" /></p>
    </app-scene>
    <p class="next"><app-rich key="rules.identity.overview.next" /></p>
  `,
})
export class RulesIdentityOverview {
  // One seat per role, with a General each (made up; the roles are what the scene shows).
  protected readonly seats = [
    { n: 1, general: 'cao-cao', role: 'lord' },
    { n: 2, general: 'zhang-liao', role: 'loyalist' },
    { n: 3, general: 'gan-ning', role: 'rebel' },
    { n: 4, general: 'guo-jia', role: 'traitor' },
  ];
  // The Lord side has won: the Rebel and the Traitor are out, and every role is shown at the end of a game.
  protected readonly winExample = this.seats.map((seat) => ({ ...seat, out: seat.role === 'rebel' || seat.role === 'traitor' }));
  protected readonly beats = [1, 2, 3, 4] as const;
  protected readonly beatTitleKey = (n: number) => `rules.overview.beat${n}.title` as MessageKey;
  protected readonly beatKey = (n: number) => `rules.identity.overview.beat${n}` as MessageKey;
  protected readonly roles: { id: IdentityRole; name: MessageKey; text: MessageKey }[] = ROLES.map((id) => ({
    id,
    name: `role.${id}` as MessageKey,
    text: `rules.identity.setup.${id}` as MessageKey,
  }));
}
