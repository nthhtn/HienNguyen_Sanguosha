import { Component } from '@angular/core';
import { TPipe } from '../../../i18n/t.pipe';
import { RichText } from '../rich-text';

// Landlord's Overview: who plays and the goal, then on to the rules.
@Component({
  selector: 'app-rules-landlord-overview',
  imports: [RichText, TPipe],
  styleUrls: ['../rules-page.css'],
  template: `
    <h2>{{ 'rules.identity.group.landlord' | t }}</h2>
    <p class="lead">{{ 'rules.identity.landlord.lead' | t }}</p>
    <p>{{ 'rules.identity.landlord.goal' | t }}</p>
    <p><app-rich key="rules.identity.landlord.next" /></p>
  `,
})
export class RulesLandlordOverview {}
