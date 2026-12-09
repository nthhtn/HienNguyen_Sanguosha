import { Component } from '@angular/core';
import { TPipe } from '../../../i18n/t.pipe';
import { RichText } from '../rich-text';

@Component({
  selector: 'app-rules-identity-winning',
  imports: [RichText, TPipe],
  styleUrls: ['../rules-page.css'],
  template: `
    <h2>{{ 'rules.identity.group.winning' | t }}</h2>
    <p class="lead">{{ 'rules.identity.winning.lead' | t }}</p>
    <h3>{{ 'rules.identity.winning.winHead' | t }}</h3>
    <ul>
      <li><app-rich key="rules.identity.winning.winLord" /></li>
      <li><app-rich key="rules.identity.winning.winRebels" /></li>
      <li><app-rich key="rules.identity.winning.winTraitor" /></li>
    </ul>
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
    <p class="next"><app-rich key="rules.identity.winning.next" /></p>
  `,
})
export class RulesIdentityWinning {}
