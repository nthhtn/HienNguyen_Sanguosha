import { Component, computed, inject } from '@angular/core';
import { cardDisplayData } from 'content';
import type { CardInstance } from 'engine';
import { BigKingdomCrown } from '../../game-board/big-kingdom-crown';
import { PlayingCard } from '../../game-board/playing-card';
import { I18n } from '../../i18n/i18n.service';
import type { MessageKey } from '../../i18n/messages';
import { TPipe } from '../../i18n/t.pipe';
import { RichText } from './rich-text';
import { SceneCard } from './scene/scene-card';
import { SceneFrame } from './scene/scene-frame';
import { SceneGeneral } from './scene/scene-general';
import { SceneSeat, SceneForce } from './scene/scene-seat';

// The add-on pack's rules: what it is, big and small Kingdoms and formations with an example table each, Lure Tiger, Treasures, and alliance marks.
@Component({
  selector: 'app-rules-strategic-advantage',
  imports: [BigKingdomCrown, PlayingCard, RichText, TPipe, SceneCard, SceneFrame, SceneGeneral, SceneSeat],
  styleUrls: ['./rules-page.css', './scene/scene.css'],
  template: `
    <h2>{{ 'nav.rules.strategicAdvantage' | t }}</h2>
    <p class="lead">{{ 'rules.strategicAdvantage.lead' | t }}</p>

    <h3>{{ 'rules.strategicAdvantage.kingdomsTitle' | t }}</h3>
    <ul>
      @for (rule of rules; track rule) {
        <li><app-rich [key]="rule" /></li>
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

    <h3>{{ 'rules.strategicAdvantage.formationsTitle' | t }}</h3>
    <ul>
      @for (rule of formationRules; track rule) {
        <li><app-rich [key]="rule" /></li>
      }
    </ul>

    <app-scene caption="rules.strategicAdvantage.formationCap">
      <div class="scene-row top">
        @for (seat of formationSeats; track seat.n) {
          <figure class="fig">
            <app-scene-seat [general]="seat.general" [n]="seat.n" [force]="seat.force" />
            <figcaption class="size">{{ seat.row | t }}</figcaption>
          </figure>
        }
        <figure class="fig">
          <app-scene-general id="hidden" size="small" />
          <b>{{ 'label.seat' | t: { n: 4 } }}</b>
          <figcaption class="size">{{ 'rules.strategicAdvantage.rowOfOne' | t }}</figcaption>
        </figure>
      </div>
      <p>{{ 'rules.strategicAdvantage.formationExample' | t }}</p>
    </app-scene>

    <h3>{{ 'rules.strategicAdvantage.lureTitle' | t }}</h3>
    <div class="card-rules">
      <app-scene-card id="lure-tiger" size="large" />
      <div class="text">
        <p class="card-text">{{ lureText() }}</p>
        <ul>
          @for (rule of lureRules; track rule) {
            <li><app-rich [key]="rule" /></li>
          }
        </ul>
      </div>
    </div>

    <h3>{{ 'rules.strategicAdvantage.treasuresTitle' | t }}</h3>
    <p>{{ 'rules.strategicAdvantage.treasure' | t }}</p>
    @for (treasure of treasures; track treasure.id) {
      <h4><app-rich [text]="'{card:' + treasure.id + '}'" /></h4>
      <div class="card-rules">
        <app-scene-card [id]="treasure.id" size="large" />
        <ul>
          @for (rule of treasure.rules; track rule) {
            <li><app-rich [key]="rule" /></li>
          }
        </ul>
      </div>
    }

    <h3>{{ 'rules.strategicAdvantage.allianceTitle' | t }}</h3>
    <app-scene caption="rules.strategicAdvantage.allianceCap">
      <div class="scene-row"><app-playing-card [card]="markedCard" /></div>
    </app-scene>
    <ul>
      @for (rule of allianceRules; track rule) {
        <li><app-rich [key]="rule" /></li>
      }
    </ul>
  `,
  styles: `
    figure { margin: 0; }
    .card-rules { display: flex; align-items: flex-start; gap: 20px; margin: 12px 0; }
    .card-rules app-scene-card { flex: none; }
    .card-rules > ul, .card-rules .text { flex: 1; min-width: 0; margin: 0; }
    .card-text { margin: 0 0 12px; }
    .card-rules .text ul { margin: 0; }
    @media (max-width: 599px) { .card-rules { flex-direction: column; gap: 12px; } }
  `,
})
export class RulesStrategicAdvantage {
  private readonly i18n = inject(I18n);
  // The card's own text, as its Wiki entry shows it.
  protected readonly lureText = computed(() => cardDisplayData('lure-tiger', this.i18n.locale())?.text ?? '');
  protected readonly rules: MessageKey[] = [
    'rules.strategicAdvantage.kingdom',
    'rules.strategicAdvantage.ambitionist',
    'rules.strategicAdvantage.big',
    'rules.strategicAdvantage.small',
    'rules.strategicAdvantage.jadeSeal',
    'rules.strategicAdvantage.none',
    'rules.strategicAdvantage.when',
  ];
  protected readonly formationRules: MessageKey[] = ['rules.strategicAdvantage.formation', 'rules.strategicAdvantage.formationGaps', 'rules.strategicAdvantage.formationAlone'];
  protected readonly lureRules: MessageKey[] = ['rules.strategicAdvantage.lureAway', 'rules.strategicAdvantage.lurePeach', 'rules.strategicAdvantage.lureStill'];
  protected readonly allianceRules: MessageKey[] = [
    'rules.strategicAdvantage.allianceMark',
    'rules.strategicAdvantage.allianceGive',
    'rules.strategicAdvantage.allianceDraw',
    'rules.strategicAdvantage.allianceAmbitionist',
    'rules.strategicAdvantage.allianceNotCard',
    'rules.strategicAdvantage.allianceSeen',
    'rules.strategicAdvantage.allianceOx',
  ];
  protected readonly markedCard: CardInstance = { instanceId: 'rules-alliance', definitionId: 'lightning-attack', suit: 'spade', rank: 11, alliance: true };
  protected readonly formationSeats: { n: number; general: string; force: SceneForce; row: MessageKey }[] = [
    { n: 1, general: 'cao-cao', force: 'Wei', row: 'rules.strategicAdvantage.inFormation' },
    { n: 2, general: 'guo-jia', force: 'Wei', row: 'rules.strategicAdvantage.inFormation' },
    { n: 3, general: 'liu-bei', force: 'Shu', row: 'rules.strategicAdvantage.rowOfOne' },
  ];
  protected readonly treasures: { id: string; rules: MessageKey[] }[] = [
    {
      id: 'wooden-ox',
      rules: [
        'rules.strategicAdvantage.oxStore',
        'rules.strategicAdvantage.oxMove',
        'rules.strategicAdvantage.oxLost',
        'rules.strategicAdvantage.oxSee',
        'rules.strategicAdvantage.oxUse',
        'rules.strategicAdvantage.oxNotHand',
      ],
    },
    {
      id: 'jade-seal',
      rules: [
        'rules.strategicAdvantage.sealNeeds',
        'rules.strategicAdvantage.sealBig',
        'rules.strategicAdvantage.sealDraw',
        'rules.strategicAdvantage.sealAscertain',
      ],
    },
  ];
  protected readonly seats: { n: number; general: string; force: SceneForce; size: MessageKey }[] = [
    { n: 1, general: 'cao-cao', force: 'Wei', size: 'seat.bigKingdom' },
    { n: 2, general: 'guo-jia', force: 'Wei', size: 'seat.bigKingdom' },
    { n: 3, general: 'liu-bei', force: 'Shu', size: 'rules.strategicAdvantage.smallSeat' },
  ];
}
