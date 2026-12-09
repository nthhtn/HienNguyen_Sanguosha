import { Component } from '@angular/core';
import { TPipe } from '../../../i18n/t.pipe';

// A stand-in for the Identity pages that are not written yet; each task replaces its route and this file goes at the end.
@Component({
  selector: 'app-rules-identity-pending',
  imports: [TPipe],
  template: `<h2>{{ 'nav.rules.overview' | t }}</h2>`,
})
export class RulesIdentityPending {}
