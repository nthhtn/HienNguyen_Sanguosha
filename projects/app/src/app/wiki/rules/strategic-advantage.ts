import { Component } from '@angular/core';
import { BigKingdomCrown } from '../../game-board/big-kingdom-crown';
import type { MessageKey } from '../../i18n/messages';
import { TPipe } from '../../i18n/t.pipe';
import { SceneFrame } from './scene/scene-frame';
import { SceneGeneral } from './scene/scene-general';
import { SceneSeat, SceneForce } from './scene/scene-seat';

// The add-on pack's rules: what it is, and big and small Kingdoms with one example table.
@Component({
  selector: 'app-rules-strategic-advantage',
  imports: [BigKingdomCrown, TPipe, SceneFrame, SceneGeneral, SceneSeat],
  styleUrls: ['./rules-page.css', './scene/scene.css'],
  template: `
    <h2>{{ 'nav.rules.strategicAdvantage' | t }}</h2>
    <p class="lead">{{ 'rules.strategicAdvantage.lead' | t }}</p>
    <p>{{ 'rules.strategicAdvantage.partial' | t }}</p>

    <h3>{{ 'rules.strategicAdvantage.kingdomsTitle' | t }}</h3>
    <ul>
      @for (rule of rules; track rule) {
        <li>{{ rule | t }}</li>
      }
    </ul>
    <p>{{ 'rules.strategicAdvantage.crown' | t }} <app-big-kingdom-crown /></p>

    <app-scene caption="rules.strategicAdvantage.exampleCap">
      <div class="scene-row top">
        @for (seat of seats; track seat.n) {
          <figure class="fig">
            <app-scene-seat [general]="seat.general" [n]="seat.n" [force]="seat.force" />
            <figcaption class="size">{{ seat.size | t }}</figcaption>
          </figure>
        }
        <figure class="fig">
          <app-scene-general id="hidden" size="small" />
          <b>{{ 'label.seat' | t: { n: 4 } }}</b>
          <figcaption class="size">{{ 'rules.strategicAdvantage.neither' | t }}</figcaption>
        </figure>
      </div>
      <p>{{ 'rules.strategicAdvantage.example' | t }}</p>
    </app-scene>
  `,
  styles: `
    figure { margin: 0; }
  `,
})
export class RulesStrategicAdvantage {
  protected readonly rules: MessageKey[] = [
    'rules.strategicAdvantage.kingdom',
    'rules.strategicAdvantage.ambitionist',
    'rules.strategicAdvantage.big',
    'rules.strategicAdvantage.small',
    'rules.strategicAdvantage.none',
    'rules.strategicAdvantage.when',
  ];
  protected readonly seats: { n: number; general: string; force: SceneForce; size: MessageKey }[] = [
    { n: 1, general: 'cao-cao', force: 'Wei', size: 'seat.bigKingdom' },
    { n: 2, general: 'guo-jia', force: 'Wei', size: 'seat.bigKingdom' },
    { n: 3, general: 'liu-bei', force: 'Shu', size: 'rules.strategicAdvantage.smallSeat' },
  ];
}
