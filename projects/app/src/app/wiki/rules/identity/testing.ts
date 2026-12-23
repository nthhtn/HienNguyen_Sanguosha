import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';
import { FEATURE_FLAGS, featureFlagsFor } from '../../../feature-flags';

// Words that belong to Guozhan: they must not show on an Identity rules page.
export const BANNED_ON_IDENTITY = /Deputy|Force|Allegiance|Ambitionist|face down/i;

// A Rules page by its address after /wiki/rules/ (`identity/setup`, `landlord/rules`, ...) with the Identity flag on: the text a
// reader sees as one array and its links as another, with the page's element.
export async function readRulesPage(path: string): Promise<{ text: string[]; links: string[]; el: HTMLElement }> {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: FEATURE_FLAGS, useValue: featureFlagsFor(true) }] });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(`/wiki/rules/${path}`);
  await harness.fixture.whenStable();
  harness.detectChanges();
  const el = (harness.routeNativeElement as HTMLElement).querySelector('.rules-page') as HTMLElement;
  return {
    el,
    text: [...el.querySelectorAll('h2, h3, h4, h5, p, li, th, td, dt, dd, .cap, figcaption')].map((node) => node.textContent!.replace(/\s+/g, ' ').trim()),
    links: [...el.querySelectorAll('a')].map((a) => `${a.getAttribute('href')} ${a.textContent!.trim()}`),
  };
}

// An Identity rules page (`setup`, `turn`, ...).
export const readIdentityPage = (page: string) => readRulesPage(`identity/${page}`);
