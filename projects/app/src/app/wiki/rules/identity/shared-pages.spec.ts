import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';
import { en } from '../../../i18n/en';
import { BANNED_ON_IDENTITY, readIdentityPage } from './testing';

// What else only Guozhan has: two Generals, a shared HP pool, a face-down General.
const GUOZHAN_ONLY = new RegExp(`${BANNED_ON_IDENTITY.source}|reveal|Main General|Hidden General|both Generals|two Generals|shared HP|Synergistic`, 'i');

describe('the shared Rules pages on the Identity side', () => {
  beforeEach(() => localStorage.clear());

  it.each(['turn', 'attack', 'judgment', 'glossary'])('%s says nothing that belongs to Guozhan', async (page) => {
    const { text } = await readIdentityPage(page);
    expect(text.filter((line) => GUOZHAN_ONLY.test(line))).toEqual([]);
  });

  it.each(['turn', 'attack', 'judgment'])('%s: a scene seat shows no Force name or Force colour', async (page) => {
    const { el } = await readIdentityPage(page);
    expect(el.querySelectorAll('app-scene-seat .force')).toHaveLength(0);
    expect(el.querySelectorAll('app-scene-seat .seat[data-force]')).toHaveLength(0);
  });

  it('the Guozhan Attack page still shows them', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/wiki/rules/attack');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const el = harness.routeNativeElement as HTMLElement;
    expect(el.querySelectorAll('app-scene-seat .force').length).toBeGreaterThan(0);
  });

  it('the Identity Glossary lists the four roles and none of the Guozhan terms', async () => {
    const { text } = await readIdentityPage('glossary');
    const terms = text.join(' | ');
    for (const role of ['Lord', 'Loyalist', 'Rebel', 'Traitor']) expect(terms).toContain(role);
    expect(terms).not.toMatch(/Deputy General|Main General|Hidden General/);
    expect(text).not.toContain('Force');
  });

  it('the Guozhan pages keep their own sentences', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/wiki/rules/attack');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const whole = (harness.routeNativeElement as HTMLElement).querySelector('.rules-page')!.textContent!.replace(/\s+/g, ' ');
    expect(whole).toContain(en['rules.damage.outText'].replace(/\[\[[^|]+\|([^\]]+)\]\]/g, '$1'));
  });

  it('every Identity sibling key has a Guozhan original', () => {
    const siblings = Object.keys(en).filter((key) => key.startsWith('rules.') && key.endsWith('.identity'));
    for (const key of siblings) expect(key.replace(/\.identity$/, '') in en).toBe(true);
  });
});
