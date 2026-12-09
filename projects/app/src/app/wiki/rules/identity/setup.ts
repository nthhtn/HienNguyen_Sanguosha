import { Component } from '@angular/core';
import { IDENTITY_MAX_SEATS, IDENTITY_MIN_SEATS, roleSet } from 'content';
import type { IdentityRole } from 'content';
import type { MessageKey } from '../../../i18n/messages';
import { TPipe } from '../../../i18n/t.pipe';
import { RichText } from '../rich-text';

const ROLES = ['lord', 'loyalist', 'rebel', 'traitor'] as const satisfies readonly IdentityRole[];

// The role table, one row per seat count, counted from the mode's own role set so the page cannot disagree with the game.
const TABLE = Array.from({ length: IDENTITY_MAX_SEATS - IDENTITY_MIN_SEATS + 1 }, (_, i) => {
  const seats = IDENTITY_MIN_SEATS + i;
  const set = roleSet(seats);
  return { seats, counts: ROLES.map((role) => set.filter((r) => r === role).length) };
});

@Component({
  selector: 'app-rules-identity-setup',
  imports: [RichText, TPipe],
  styleUrls: ['../rules-page.css'],
  template: `
    <h2>{{ 'rules.identity.group.setup' | t }}</h2>
    <p class="lead">{{ 'rules.identity.setup.lead' | t }}</p>
    <h3>{{ 'rules.identity.setup.rolesHead' | t }}</h3>
    <p><app-rich key="rules.identity.setup.roles" /></p>
    <ul>
      @for (role of roles; track role.id) {
        <li>
          <b>{{ role.name | t }}.</b>&ngsp;<app-rich [key]="role.text" />
        </li>
      }
    </ul>
    <table class="roles">
      <caption>{{ 'rules.identity.setup.tableHead' | t }}</caption>
      <thead>
        <tr>
          <th scope="col">{{ 'rules.identity.setup.seats' | t }}</th>
          @for (role of roles; track role.id) {
            <th scope="col">{{ role.name | t }}</th>
          }
        </tr>
      </thead>
      <tbody>
        @for (row of table; track row.seats) {
          <tr>
            <th scope="row">{{ row.seats }}</th>
            @for (count of row.counts; track $index) {
              <td>{{ count }}</td>
            }
          </tr>
        }
      </tbody>
    </table>
    <h3>{{ 'rules.identity.setup.revealHead' | t }}</h3>
    <ul>
      <li><app-rich key="rules.identity.setup.reveal1" /></li>
      <li><app-rich key="rules.identity.setup.reveal2" /></li>
    </ul>
    <h3>{{ 'rules.identity.setup.selectHead' | t }}</h3>
    <ul>
      <li><app-rich key="rules.identity.setup.select1" /></li>
      <li><app-rich key="rules.identity.setup.select2" /></li>
      <li><app-rich key="rules.identity.setup.select3" /></li>
    </ul>
    <h3>{{ 'rules.identity.setup.statsHead' | t }}</h3>
    <ul>
      <li><app-rich key="rules.identity.setup.stats1" /></li>
      <li><app-rich key="rules.identity.setup.stats2" /></li>
    </ul>
    <h3>{{ 'rules.identity.setup.firstTurnHead' | t }}</h3>
    <p><app-rich key="rules.identity.setup.firstTurn" /></p>
    <p class="next"><app-rich key="rules.identity.setup.next" /></p>
  `,
  styles: `
    caption { text-align: left; font: var(--mat-sys-title-small); padding: 4px 0; }
    td, th[scope='row'] { text-align: center; }
    th[scope='col'] { text-align: center; }
  `,
})
export class RulesIdentitySetup {
  protected readonly table = TABLE;
  protected readonly roles: { id: IdentityRole; name: MessageKey; text: MessageKey }[] = ROLES.map((id) => ({
    id,
    name: `role.${id}` as MessageKey,
    text: `rules.identity.setup.${id}` as MessageKey,
  }));
}
