import { Component } from '@angular/core';
import type { MessageKey } from '../../../i18n/messages';
import { TPipe } from '../../../i18n/t.pipe';
import { RichText } from '../rich-text';
import { SceneCard } from '../scene/scene-card';
import { SceneFrame } from '../scene/scene-frame';
import { SceneSeat } from '../scene/scene-seat';

@Component({
  selector: 'app-rules-identity-winning',
  imports: [RichText, TPipe, SceneCard, SceneFrame, SceneSeat],
  styleUrls: ['../rules-page.css', '../scene/scene.css'],
  template: `
    <h2>{{ 'rules.identity.group.winning' | t }}</h2>
    <p class="lead">{{ 'rules.identity.winning.lead' | t }}</p>
    <h3>{{ 'rules.identity.winning.winHead' | t }}</h3>
    <ul>
      <li><app-rich key="rules.identity.winning.winLord" /></li>
      <li><app-rich key="rules.identity.winning.winRebels" /></li>
      <li><app-rich key="rules.identity.winning.winTraitor" /></li>
    </ul>
    @for (scene of endings; track scene.cap) {
      <app-scene [caption]="scene.cap">
        <div class="scene-row top">
          @for (seat of scene.seats; track seat.n) {
            <app-scene-seat [general]="seat.general" [n]="seat.n" [role]="seat.role" [out]="seat.out" />
          }
        </div>
        <p><app-rich [key]="scene.text" /></p>
      </app-scene>
    }
    <h3>{{ 'rules.identity.winning.sameTimeHead' | t }}</h3>
    <ul>
      <li><app-rich key="rules.identity.winning.sameTime1" /></li>
      <li><app-rich key="rules.identity.winning.sameTime2" /></li>
    </ul>
    <h3>{{ 'rules.identity.winning.killsHead' | t }}</h3>
    <p><app-rich key="rules.identity.winning.kills" /></p>
    <ul>
      <li><app-rich key="rules.identity.winning.killRebel" /></li>
      <li><app-rich key="rules.identity.winning.killLoyalist" /></li>
      <li><app-rich key="rules.identity.winning.killNone" /></li>
      <li><app-rich key="rules.identity.winning.killEnds" /></li>
    </ul>
    <div class="pair">
      <app-scene caption="rules.identity.winning.killRebelCap">
        <div class="scene-row center">
          <app-scene-seat general="zhang-liao" [n]="2" role="loyalist" [label]="'rules.identity.scene.killer' | t" />
          <span class="arrow" aria-hidden="true">→</span>
          <app-scene-seat general="gan-ning" [n]="3" role="rebel" [out]="true" />
          <span class="then">
            <span class="arrow" aria-hidden="true">→</span>
            @for (n of [1, 2, 3]; track n) {
              <app-scene-card id="back" size="small" />
            }
          </span>
        </div>
        <p><app-rich key="rules.identity.winning.killRebelEx" /></p>
      </app-scene>
      <app-scene caption="rules.identity.winning.killLoyalistCap">
        <div class="scene-row center">
          <app-scene-seat general="cao-cao" [n]="1" role="lord" [label]="'rules.identity.scene.killer' | t" />
          <span class="arrow" aria-hidden="true">→</span>
          <app-scene-seat general="zhang-liao" [n]="2" role="loyalist" [out]="true" />
          <span class="then">
            <span class="arrow" aria-hidden="true">→</span>
            @for (n of [1, 2, 3]; track n) {
              <app-scene-card id="back" size="small" [dim]="true" />
            }
            <span class="discarded">{{ 'rules.identity.winning.discarded' | t }}</span>
          </span>
        </div>
        <p><app-rich key="rules.identity.winning.killLoyalistEx" /></p>
      </app-scene>
    </div>
    <p class="next"><app-rich key="rules.identity.winning.next" /></p>
  `,
  styles: `
    .pair { display: flex; flex-wrap: wrap; gap: 12px; }
    .pair app-scene { flex: 1 1 300px; margin: 8px 0; }
    /* The arrow and what it leads to wrap together, never leaving an arrow at the end of a line. */
    .then { display: inline-flex; align-items: center; gap: 10px; }
    .discarded { font: var(--mat-sys-label-small); color: var(--mat-sys-on-surface-variant); }
  `,
})
export class RulesIdentityWinning {
  // The three endings, on one five-seat table (made-up seats). Every role is shown, as it is at the end of a game.
  private readonly table = [
    { n: 1, general: 'cao-cao', role: 'lord' },
    { n: 2, general: 'zhang-liao', role: 'loyalist' },
    { n: 3, general: 'gan-ning', role: 'rebel' },
    { n: 4, general: 'guan-yu', role: 'rebel' },
    { n: 5, general: 'guo-jia', role: 'traitor' },
  ];
  private readonly ending = (outRoles: string[]) => this.table.map((seat) => ({ ...seat, out: outRoles.includes(seat.role) }));
  protected readonly endings: { cap: MessageKey; text: MessageKey; seats: { n: number; general: string; role: string; out: boolean }[] }[] = [
    { cap: 'rules.identity.winning.lordSideCap', text: 'rules.identity.winning.lordSide', seats: this.ending(['rebel', 'traitor']) },
    { cap: 'rules.identity.winning.rebelsCap', text: 'rules.identity.winning.rebels', seats: this.ending(['lord', 'loyalist']) },
    { cap: 'rules.identity.winning.traitorCap', text: 'rules.identity.winning.traitor', seats: this.ending(['lord', 'loyalist', 'rebel']) },
  ];
}
