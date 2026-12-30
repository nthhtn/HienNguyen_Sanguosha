import { Component } from '@angular/core';
import { LordBadge } from '../../game-board/lord-badge';
import { SiegeMark } from '../../game-board/siege-mark';
import type { MessageKey } from '../../i18n/messages';
import { TPipe } from '../../i18n/t.pipe';
import { RichText } from './rich-text';
import { SceneFrame } from './scene/scene-frame';
import { SceneGeneral } from './scene/scene-general';
import { SceneForce, SceneSeat } from './scene/scene-seat';

interface LordSceneSeat {
  n: number;
  general: string;
  lord?: boolean;
}

// The Formation pack's rules: skills tied to a slot, formations and sieges with an example table, formation skills, the
// formation call, and the Lord with an example of the Lord's death.
@Component({
  selector: 'app-rules-formation',
  imports: [LordBadge, RichText, SceneFrame, SceneGeneral, SceneSeat, SiegeMark, TPipe],
  styleUrls: ['./rules-page.css', './scene/scene.css'],
  template: `
    <h2>{{ 'nav.rules.formation' | t }}</h2>
    <p class="lead">{{ 'rules.formation.lead' | t }}</p>

    <h3>{{ 'rules.formation.slotsTitle' | t }}</h3>
    <ul>
      @for (rule of slotRules; track rule) {
        <li><app-rich [key]="rule" /></li>
      }
    </ul>

    <h3>{{ 'rules.formation.siegesTitle' | t }}</h3>
    <ul>
      @for (rule of siegeRules; track rule) {
        <li><app-rich [key]="rule" /></li>
      }
    </ul>

    <app-scene caption="rules.formation.siegeCap">
      <div class="scene-row top">
        @for (seat of siegeSeats; track seat.n) {
          <figure class="fig">
            <app-scene-seat [general]="seat.general" [n]="seat.n" [force]="seat.force" />
            @if (seat.besieged) {
              <figcaption><app-siege-mark /> {{ 'seat.besieged' | t }}</figcaption>
            }
          </figure>
        }
        <figure class="fig">
          <app-scene-general id="hidden" size="small" />
          <b>{{ 'label.seat' | t: { n: 4 } }}</b>
        </figure>
      </div>
      <p>{{ 'rules.formation.siegeExample' | t }}</p>
    </app-scene>

    <h3>{{ 'rules.formation.skillsTitle' | t }}</h3>
    <p>{{ 'rules.formation.always' | t }}</p>

    <h3>{{ 'rules.formation.callTitle' | t }}</h3>
    <ul>
      @for (rule of callRules; track rule) {
        <li><app-rich [key]="rule" /></li>
      }
    </ul>

    <h3>{{ 'rules.formation.lordTitle' | t }}</h3>
    <ul>
      @for (rule of lordRules; track rule) {
        <li><app-rich [key]="rule" /></li>
      }
    </ul>

    <app-scene caption="rules.formation.lordCap">
      <ol class="steps">
        @for (lordDied of [false, true]; track lordDied) {
          <li>
            <div class="body scene-row top">
              @for (seat of lordSeats; track seat.n) {
                <figure class="fig">
                  <app-scene-seat
                    [general]="seat.general"
                    [n]="seat.n"
                    force="Shu"
                    [out]="lordDied && !!seat.lord"
                    [ambitionist]="lordDied && !seat.lord"
                    [note]="lordDied && seat.lord ? ('seat.eliminated' | t) : undefined"
                  />
                  @if (seat.lord) {
                    <app-lord-badge />
                  }
                </figure>
              }
              <figure class="fig">
                <app-scene-general id="hidden" size="small" />
                <b>{{ 'label.seat' | t: { n: 4 } }}</b>
              </figure>
            </div>
          </li>
        }
      </ol>
      <p>{{ 'rules.formation.lordExample' | t }}</p>
    </app-scene>
  `,
  styles: `
    figure { margin: 0; }
  `,
})
export class RulesFormation {
  protected readonly slotRules: MessageKey[] = ['rules.formation.slots', 'rules.formation.halfHp'];
  protected readonly siegeRules: MessageKey[] = ['rules.formation.row', 'rules.formation.besieged', 'rules.formation.siegeAmbitionist', 'rules.formation.gaps'];
  protected readonly callRules: MessageKey[] = ['rules.formation.call', 'rules.formation.callAsked', 'rules.formation.callAnswer', 'rules.formation.callLimits'];
  protected readonly lordRules: MessageKey[] = ['rules.formation.lordReveal', 'rules.formation.lordSize', 'rules.formation.lordFixed', 'rules.formation.lordDeath'];
  protected readonly siegeSeats: { n: number; general: string; force: SceneForce; besieged?: boolean }[] = [
    { n: 1, general: 'sun-quan', force: 'Wu' },
    { n: 2, general: 'cao-cao', force: 'Wei', besieged: true },
    { n: 3, general: 'gan-ning', force: 'Wu' },
  ];
  protected readonly lordSeats: LordSceneSeat[] = [
    { n: 1, general: 'kingdomWars:lord-liu-bei', lord: true },
    { n: 2, general: 'guan-yu' },
    { n: 3, general: 'zhang-fei' },
  ];
}
