import type { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { FEATURE_FLAGS, featureFlagsFor } from '../feature-flags';

// The base deck: what a production build shows while no Kingdom Wars add-on is in production.
const baseDeckOnly = { provide: FEATURE_FLAGS, useValue: featureFlagsFor(false) };

async function open(url: string, providers: Provider[] = [baseDeckOnly]) {
  localStorage.clear();
  TestBed.configureTestingModule({ providers: [provideRouter(routes), ...providers] });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  await harness.fixture.whenStable();
  harness.detectChanges();
  return harness.routeNativeElement as HTMLElement;
}

const text = (el: Element | null) => el!.textContent!.replace(/\s+/g, ' ').trim();
const tabLabels = (el: HTMLElement) => [...el.querySelectorAll('[role="tab"]')].map((t) => text(t));
const selectedTab = (el: HTMLElement) => text(el.querySelector('[role="tab"][aria-selected="true"]'));
const entryIds = (el: HTMLElement) => [...el.querySelectorAll('article.entry')].map((a) => a.getAttribute('data-id'));

describe('The Kingdom Wars Generals page', () => {
  afterEach(() => localStorage.clear());

  it('lists sixty Generals in four Kingdom tabs', async () => {
    const el = await open('/wiki/kingdom-wars/generals');
    expect(text(el.querySelector('h2'))).toBe('Generals');
    expect(text(el.querySelector('.deck-line'))).toBe('Deck: Kingdom Wars');
    expect(tabLabels(el)).toEqual(['Wei (15)', 'Shu (15)', 'Wu (15)', 'Qun (15)']);
    expect(entryIds(el)).toHaveLength(15);
  });

  it('counts the Generals and those with every skill working in the summary line', async () => {
    const el = await open('/wiki/kingdom-wars/generals');
    expect(text(el.querySelector('.summary'))).toMatch(/^60 Generals · \d+ with skills in the game$/);
  });

  it('adds the Generals of the add-on packs in a development build, with their slot tags', async () => {
    expect(entryIds(await open('/wiki/kingdom-wars/generals'))).not.toContain('deng-ai');
    TestBed.resetTestingModule();
    const el = await open('/wiki/kingdom-wars/generals', []);
    const traits = (id: string) => [...el.querySelectorAll(`article.entry[data-id="${id}"] .trait`)].map((t) => text(t));
    expect(traits('deng-ai')).toEqual(['Main-Only', 'Deputy-Only']);
    expect(traits('cao-hong')).toEqual(['Formation Skill']);
  });

  it('tags Jiang Wei’s skills: one is both Main-only and a formation skill', async () => {
    const el = await open('/wiki/kingdom-wars/generals?tab=shu', []);
    const traits = [...el.querySelectorAll('article.entry[data-id="jiang-wei"] .trait')].map((t) => text(t));
    expect(traits.sort()).toEqual(['Deputy-Only', 'Formation Skill', 'Main-Only', 'Once Per Turn']);
  });

  it('lists Jiang Qin among the Wu Generals of a development build', async () => {
    const el = await open('/wiki/kingdom-wars/generals?tab=wu', []);
    expect([...el.querySelectorAll('article.entry[data-id="jiang-qin"] .trait')].map((t) => text(t))).toEqual(['Formation Skill']);
  });

  it('lists Lord Liu Bei apart from Liu Bei in a development build: placeholder picture, no voice, tags, partners and note', async () => {
    expect(entryIds(await open('/wiki/kingdom-wars/generals?tab=shu'))).not.toContain('lord-liu-bei');
    TestBed.resetTestingModule();
    const el = await open('/wiki/kingdom-wars/generals?tab=shu', []);
    expect(entryIds(el)).toEqual(expect.arrayContaining(['liu-bei', 'lord-liu-bei']));
    const lord = el.querySelector('article.entry[data-id="lord-liu-bei"]')!;
    expect(text(lord.querySelector('h4 .name'))).toBe('Lord Liu Bei');
    expect(text(lord.querySelector('.card-art-placeholder'))).toBe('Lord Liu Bei');
    expect(lord.querySelector('.voices')).toBeNull();
    expect([...lord.querySelectorAll('.trait')].map((t) => text(t))).toEqual(['Locked', 'Lord Skill', 'Locked', 'Limited']);
    expect(text(lord.querySelector('.partners li'))).toBe('Every Shu General');
    expect(text(lord.querySelector('.difference p'))).toBe('A new General for Kingdom Wars. Identity has no General like this.');
  });

  it('opens a tab from the tab query parameter', async () => {
    const wu = await open('/wiki/kingdom-wars/generals?tab=wu');
    expect(selectedTab(wu)).toBe('Wu (15)');
    expect(entryIds(wu)).toContain('sun-quan');
  });

  it('opens the first tab for an unknown tab', async () => {
    const unknown = await open('/wiki/kingdom-wars/generals?tab=nowhere');
    expect(selectedTab(unknown)).toBe('Wei (15)');
  });

  it('shows the nine new Generals with their own art', async () => {
    const el = await open('/wiki/kingdom-wars/generals?tab=qun');
    expect(entryIds(el)).toContain('ji-ling');
    const ji = el.querySelector('article.entry[data-id="ji-ling"]')!;
    expect(ji.querySelector('.card-art-placeholder')).toBeNull();
    expect(ji.querySelector('app-card-art img')!.getAttribute('src')).toBe('/images/generals/skins/classic/qun/jiling.webp');
  });

  it('shows the page in Vietnamese', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter(routes), baseDeckOnly] });
    const { I18n } = await import('../i18n/i18n.service');
    await TestBed.inject(I18n).setLocale('vi');
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/wiki/kingdom-wars/generals');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const el = harness.routeNativeElement as HTMLElement;
    expect(text(el.querySelector('h2'))).toBe('Tướng');
    expect(tabLabels(el)).toEqual(['Ngụy (15)', 'Thục (15)', 'Ngô (15)', 'Quần (15)']);
    expect(text(el.querySelector('.summary'))).toMatch(/^60 Tướng · \d+ đã có kỹ năng trong trò chơi$/);
    expect(text(el.querySelector('article.entry[data-id="cao-cao"] .name'))).toBe('Tào Tháo');
  });
});
