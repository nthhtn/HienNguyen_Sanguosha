import { Component } from '@angular/core';
import { IDENTITY_MAX_SEATS, IDENTITY_MIN_SEATS, roleSet } from 'content';
import type { IdentityRole } from 'content';
import type { MessageKey } from '../../../i18n/messages';
import { TPipe } from '../../../i18n/t.pipe';
import { RoleBadge } from '../../../game-board/role-badge';
import { RichText } from '../rich-text';
import { SceneCard } from '../scene/scene-card';
import { SceneFrame } from '../scene/scene-frame';
import { SceneGeneral } from '../scene/scene-general';
import { SceneHp } from '../scene/scene-hp';

const ROLES = ['lord', 'loyalist', 'rebel', 'traitor'] as const satisfies readonly IdentityRole[];

// The role table, one row per seat count, counted from the mode's own role set so the page cannot disagree with the game.
const TABLE = Array.from({ length: IDENTITY_MAX_SEATS - IDENTITY_MIN_SEATS + 1 }, (_, i) => {
  const seats = IDENTITY_MIN_SEATS + i;
  const set = roleSet(seats);
  return { seats, counts: ROLES.map((role) => set.filter((r) => r === role).length) };
});

@Component({
  selector: 'app-rules-identity-setup',
  imports: [RichText, TPipe, RoleBadge, SceneCard, SceneFrame, SceneGeneral, SceneHp],
  styleUrls: ['../rules-page.css', '../scene/scene.css'],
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
    <app-scene caption="rules.identity.setup.dealCap">
      <div class="scene-row top">
        @for (seat of dealt; track seat.n) {
          <figure class="fig">
            <app-scene-general id="hidden" size="small" />
            <b>{{ 'label.seat' | t: { n: seat.n } }}</b>
            @if (seat.lord) {
              <app-role-badge role="lord" />
            } @else {
              <span class="role-hidden">{{ 'rules.identity.scene.roleHidden' | t }}</span>
            }
          </figure>
        }
      </div>
      <p><app-rich key="rules.identity.setup.deal" /></p>
    </app-scene>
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
    <app-scene caption="rules.identity.setup.pickCap">
      <div class="scene-row top">
        @for (id of candidates; track id) {
          <figure class="fig">
            <app-scene-general [id]="id" size="small" />
          </figure>
        }
        <span class="arrow" aria-hidden="true">→</span>
        <figure class="fig">
          <app-scene-general id="cao-cao" size="small" />
          <app-role-badge role="lord" />
        </figure>
      </div>
      <p><app-rich key="rules.identity.setup.pick" /></p>
    </app-scene>
    <h3>{{ 'rules.identity.setup.statsHead' | t }}</h3>
    <ul>
      <li><app-rich key="rules.identity.setup.stats1" /></li>
      <li><app-rich key="rules.identity.setup.stats2" /></li>
    </ul>
    <app-scene caption="rules.identity.setup.hpCap">
      <div class="scene-row center">
        <app-scene-hp [hp]="4" />
        <span class="arrow" aria-hidden="true">→</span>
        <app-scene-hp [hp]="5" />
      </div>
      <p><app-rich key="rules.identity.setup.hp" /></p>
    </app-scene>
    <app-scene caption="rules.identity.setup.handCap">
      <div class="scene-row">
        @for (n of [1, 2, 3, 4]; track n) {
          <app-scene-card id="back" />
        }
      </div>
      <p><app-rich key="rules.identity.setup.hand" /></p>
    </app-scene>
    <h3>{{ 'rules.identity.setup.firstTurnHead' | t }}</h3>
    <p><app-rich key="rules.identity.setup.firstTurn" /></p>
    <p class="next"><app-rich key="rules.identity.setup.next" /></p>
  `,
  styles: `
    caption { text-align: left; font: var(--mat-sys-title-small); padding: 4px 0; }
    td, th[scope='row'] { text-align: center; }
    th[scope='col'] { text-align: center; }
    figure { margin: 0; }
    .role-hidden { padding: 0 6px; border: 1px dashed var(--mat-sys-outline); border-radius: 999px; font: var(--mat-sys-label-small); line-height: 16px; color: var(--mat-sys-on-surface-variant); }
  `,
})
export class RulesIdentitySetup {
  // A five-seat table, roles just dealt: the Lord's seat shows its role, the others do not (made-up seats).
  protected readonly dealt = [1, 2, 3, 4, 5].map((n) => ({ n, lord: n === 1 }));
  // Some of the Lord's candidates: Lord-skill Generals (made up; the real list is longer).
  protected readonly candidates = ['cao-cao', 'liu-bei', 'sun-quan', 'zhang-jiao'];
  protected readonly table = TABLE;
  protected readonly roles: { id: IdentityRole; name: MessageKey; text: MessageKey }[] = ROLES.map((id) => ({
    id,
    name: `role.${id}` as MessageKey,
    text: `rules.identity.setup.${id}` as MessageKey,
  }));
}
