import { Component } from '@angular/core';
import { TPipe } from '../../../i18n/t.pipe';
import { RichText } from '../rich-text';

// Landlord's Rules: the six confirmed rules, setup and winning together.
@Component({
  selector: 'app-rules-landlord-rules',
  imports: [RichText, TPipe],
  styleUrls: ['../rules-page.css'],
  template: `
    <h2>{{ 'rules.custom.group.rules' | t }}</h2>
    <ol>
      <li><app-rich key="rules.identity.landlord.rule1" /></li>
      <li><app-rich key="rules.identity.landlord.rule2" /></li>
      <li><app-rich key="rules.identity.landlord.rule3" /></li>
      <li><app-rich key="rules.identity.landlord.rule4" /></li>
      <li><app-rich key="rules.identity.landlord.rule5" /></li>
      <li><app-rich key="rules.identity.landlord.rule6" /></li>
    </ol>
    <p><app-rich key="rules.identity.landlord.library" /></p>
  `,
})
export class RulesLandlordRules {}
