import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { wikiGenerals } from 'content';
import { routes } from '../app.routes';
import { FEATURE_FLAGS, featureFlagsFor } from '../feature-flags';

async function open(url: string, productionContent = false) {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: FEATURE_FLAGS, useValue: { ...featureFlagsFor(!productionContent), productionContent } }] });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  await harness.fixture.whenStable();
  const el = () => harness.routeNativeElement as HTMLElement;
  return { harness, el, router: TestBed.inject(Router) };
}

const tabLabels = (el: HTMLElement) => [...el.querySelectorAll('[role="tab"]')].map((t) => t.textContent!.trim());
const selectedTab = (el: HTMLElement) => el.querySelector('[role="tab"][aria-selected="true"]')!.textContent!.trim();
// The OKF Generals, which the Wiki adds to the base 57.
const okf = wikiGenerals(['okf']).filter((g) => g.pack === 'okf');
const entryIds = (el: HTMLElement) => [...el.querySelectorAll('article.entry')].map((a) => a.getAttribute('data-id'));

describe('Wiki pages', () => {
  beforeEach(() => localStorage.clear());

  it('redirects /wiki to the Kingdom Wars Generals page', async () => {
    const { router } = await open('/wiki');
    expect(router.url).toBe('/wiki/kingdom-wars/generals');
  });

  it.each([
    ['/wiki/generals', '/wiki/identity/generals'],
    ['/wiki/generals?tab=wu', '/wiki/identity/generals?tab=wu'],
    ['/wiki/basic', '/wiki/identity/basic'],
    ['/wiki/equipment', '/wiki/identity/equipment'],
    ['/wiki/tools', '/wiki/identity/tools'],
    ['/wiki/default/generals', '/wiki/identity/generals'],
    ['/wiki/dynasty-wars/tools', '/wiki/identity/tools'],
    ['/wiki/alternate/tools', '/wiki/kingdom-wars/tools'],
  ])('sends %s to %s', async (from, to) => {
    const { router } = await open(from);
    expect(router.url).toBe(to);
  });

  it.each(['/wiki/kingdom-wars/generals', '/wiki/kingdom-wars/basic', '/wiki/kingdom-wars/equipment', '/wiki/kingdom-wars/tools', '/wiki/identity/generals', '/wiki/identity/tools'])('keeps %s where it is', async (path) => {
    const { router } = await open(path);
    expect(router.url).toBe(path);
  });

  it('a production build lists the OKF Generals and leaves the development-only God Generals out of the Generals page', async () => {
    const { el } = await open('/wiki/identity/generals', true);
    expect(el().querySelector('.summary')!.textContent).toMatch(new RegExp(`${57 + okf.length} generals`));
    const count = (kingdom: string) => okf.filter((g) => g.kingdom === kingdom).length;
    expect(tabLabels(el())).toEqual([`Wei (${15 + count('Wei')})`, `Shu (${15 + count('Shu')})`, `Wu (${15 + count('Wu')})`, `Qun (${12 + count('Qun')})`]);
    expect(el().querySelector('[data-id="cao-zhi"]')).not.toBeNull();
  });

  it('shows Generals in Wei, Shu, Wu and Qun tabs, opening on Wei', async () => {
    const { el } = await open('/wiki/generals');
    expect(el().querySelector('h2')!.textContent).toBe('Generals');
    expect(el().querySelector('.summary')!.textContent).toMatch(new RegExp(`${65 + okf.length} generals · \\d+ with skills in the game`));
    // A development build also lists the God Generals; a production build holds them back until the pack is production.
    const wei = 15 + okf.filter((g) => g.kingdom === 'Wei').length;
    expect(tabLabels(el())).toEqual([`Wei (${wei})`, `Shu (${15 + okf.filter((g) => g.kingdom === 'Shu').length})`, `Wu (${15 + okf.filter((g) => g.kingdom === 'Wu').length})`, `Qun (${12 + okf.filter((g) => g.kingdom === 'Qun').length})`, 'God (8)']);
    expect(selectedTab(el())).toBe(`Wei (${wei})`);
    expect(el().querySelectorAll('app-wiki-general-entry')).toHaveLength(wei);
  });

  it.each([
    ['/wiki/identity/generals', 'Deck: Identity'],
    ['/wiki/identity/tools', 'Deck: Identity'],
    ['/wiki/kingdom-wars/tools', 'Deck: Kingdom Wars'],
  ])('names the deck on %s', async (path, line) => {
    const { el } = await open(path);
    expect(el().querySelector('.deck-line')!.textContent!.trim()).toBe(line);
  });

  it('lists the six Kingdom Wars basic cards with their own copies', async () => {
    const { el } = await open('/wiki/kingdom-wars/basic');
    expect(el().querySelector('mat-tab-group')).toBeNull();
    expect(entryIds(el())).toEqual(['sha', 'fire-attack', 'lightning-attack', 'shan', 'wine', 'peach']);
    expect(el().querySelector('.summary')!.textContent).toBe('6 cards · 6 in the game');
    expect(el().querySelector('article.entry[data-id="sha"] .printings')!.textContent).toContain('21 copies');
    expect(el().querySelectorAll('.expansion-tag')).toHaveLength(0);
  });

  it('splits Kingdom Wars equipment into five tabs with nothing left over, and counts what the game cannot play', async () => {
    const { el } = await open('/wiki/kingdom-wars/equipment', true);
    expect(tabLabels(el())).toEqual(['Weapons (12)', 'Armors (6)', 'Defensive Mount (3)', 'Offensive Mount (4)', 'Treasures (2)']);
    expect(el().querySelector('.summary')!.textContent).toBe('27 cards · 27 in the game');
  });

  it('lists the 26 Kingdom Wars tools, all in the game', async () => {
    const { el } = await open('/wiki/kingdom-wars/tools', true);
    expect(tabLabels(el())).toEqual(['Instant (23)', 'Delayed (3)']);
    expect(el().querySelector('.summary')!.textContent).toBe('26 cards · 26 in the game');
    expect(el().querySelector('article.entry[data-id="wuxie-guo"] .badge')!.textContent!.trim()).toBe('In the game');
    expect(el().querySelector('article.entry[data-id="ascertain"] .badge')!.textContent!.trim()).toBe('In the game');
  });

  it('lists all six basic cards together, with no tabs', async () => {
    const { el } = await open('/wiki/basic');
    expect(el().querySelector('mat-tab-group')).toBeNull();
    expect(entryIds(el())).toEqual(['sha', 'fire-attack', 'lightning-attack', 'shan', 'wine', 'peach']);
  });

  it.each(['/wiki/equipment', '/wiki/tools'])('tags each card on %s with Base or its expansion pack', async (path) => {
    const { el } = await open(path);
    const tags = [...el().querySelectorAll('.expansion-tag')].map((t) => t.textContent!.trim());
    expect(tags.length).toBeGreaterThan(0);
    expect(tags.every((t) => ['Base', 'EX', 'Army'].includes(t))).toBe(true);
  });

  it('opens the tab named in the URL (Review Focus 1)', async () => {
    const { el } = await open('/wiki/equipment?tab=offensive-mount');
    expect(tabLabels(el())).toEqual(['Weapons (11)', 'Armors (4)', 'Defensive Mount (4)', 'Offensive Mount (3)']);
    expect(selectedTab(el())).toBe('Offensive Mount (3)');
    expect(entryIds(el())).toEqual(['da-yuan', 'red-hare', 'zi-xing']);
  });

  it('falls back to the first tab for an unknown tab (Review Focus 2)', async () => {
    const { el } = await open('/wiki/equipment?tab=nope');
    expect(selectedTab(el())).toBe('Weapons (11)');
    expect(el().querySelectorAll('app-wiki-card-entry')).toHaveLength(11);
  });

  it('records the chosen tab in the URL', async () => {
    const { harness, el, router } = await open('/wiki/tools');
    expect(tabLabels(el())).toEqual(['Instant (12)', 'Delayed (3)']);
    (el().querySelectorAll('[role="tab"]')[1] as HTMLElement).click();
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
    expect(router.url).toBe('/wiki/identity/tools?tab=delayed');
    expect(entryIds(el())).toEqual(['capture', 'lightning', 'starvation']);
  });

  it('each card route renders its own category', async () => {
    const { harness, el } = await open('/wiki/basic');
    expect(el().querySelector('h2')!.textContent).toBe('Basic Cards');
    await harness.navigateByUrl('/wiki/tools');
    await harness.fixture.whenStable();
    expect(el().querySelector('h2')!.textContent).toBe('Tools');
    expect(el().querySelector('.summary')!.textContent).toContain('15 cards · 15 in the game');
  });

  it('redirects /wiki/rules to the Overview page', async () => {
    const { router } = await open('/wiki/rules');
    expect(router.url).toBe('/wiki/rules/overview');
  });

  it.each([
    ['overview', 'Overview'],
    ['setup', 'Setup'],
    ['turn', 'Turn Structure'],
    ['attack', 'Distance / Range'],
    ['judgment', 'Judgment'],
  ])('renders the %s rules page', async (path, title) => {
    const { el } = await open(`/wiki/rules/${path}`);
    expect(el().querySelector('h2')!.textContent).toBe(title);
  });

  it('links each card type to its Wiki page, General Cards first', async () => {
    const { el } = await open('/wiki/rules/card-types');
    const hrefs = [...el().querySelectorAll('h3 > a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/wiki/generals', '/wiki/basic', '/wiki/tools', '/wiki/equipment']);
  });

  it('shows the Strategic Advantage cards with their pack label, and the Treasures tab', async () => {
    const { el, harness } = await open('/wiki/kingdom-wars/equipment');
    expect(tabLabels(el())).toEqual(['Weapons (13)', 'Armors (6)', 'Defensive Mount (3)', 'Offensive Mount (4)', 'Treasures (2)']);
    await harness.navigateByUrl('/wiki/kingdom-wars/equipment?tab=treasures');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const seal = el().querySelector('article.entry[data-id="jade-seal"]')!;
    expect(seal.querySelector('.expansion-tag')!.textContent).toBe('Strategic Advantage');
    expect(seal.querySelector('.badge')!.classList).toContain('on');
    const ox = el().querySelector('article.entry[data-id="wooden-ox"]')!;
    expect(ox.querySelector('.badge')!.classList).toContain('on');
    expect(seal.querySelector('app-card-art img')!.getAttribute('src')).toBe('/images/playing-cards/cropped/equipment/treasure/jade-seal.webp');
    expect(seal.querySelector('.card-art-placeholder')).toBeNull();
    expect(seal.querySelector('.text')!.textContent).toContain('Ascertain');
  });

  it('marks every Strategic Advantage Tool as in the game', async () => {
    const { el } = await open('/wiki/kingdom-wars/tools');
    for (const id of ['lure-tiger', 'burning-camps', 'imperial-order', 'threaten-emperor']) {
      expect(el().querySelector(`article.entry[data-id="${id}"] .badge`)!.classList).toContain('on');
    }
  });

  it.each([
    ['en', ['Treasures', 'Alliance Marks'], ['Wooden Ox', 'Jade Seal'], 'Jade Seal: While its wearer has a face-up General'],
    ['vi', ['Bảo vật', 'Dấu hợp tung'], ['Mộc Ngưu Lưu Mã', 'Ngọc Tỷ'], 'Ngọc Tỷ: Khi người trang bị có Tướng ngửa'],
  ])('tells the Treasures and the alliance marks on the Strategic Advantage rules page (%s)', async (locale, lastHeadings, names, bigLine) => {
    localStorage.setItem('locale', locale);
    const { el, harness } = await open('/wiki/rules/strategic-advantage');
    harness.detectChanges();
    const page = el().querySelector('.rules-page')!;
    const headings = [...page.querySelectorAll('h3')].map((h) => h.textContent!.trim());
    expect(headings).toHaveLength(5);
    expect(headings.slice(3)).toEqual(lastHeadings);
    expect([...page.querySelectorAll('h4')].map((h) => h.textContent!.trim())).toEqual(names);
    expect(page.querySelector('ul')!.textContent).toContain(bigLine);
  });

  it('a production build reaches both Treasures, by their cards and by the rules page', async () => {
    const { el, router, harness } = await open('/wiki/kingdom-wars/equipment?tab=treasures', true);
    expect(tabLabels(el()).join()).toContain('Treasures');
    for (const id of ['wooden-ox', 'jade-seal']) expect(el().querySelector(`[data-id="${id}"]`)).not.toBeNull();
    await harness.navigateByUrl('/wiki/rules/strategic-advantage');
    expect(router.url).toBe('/wiki/rules/strategic-advantage');
  });

  it('gives the Strategic Advantage weapons the pictures of the Identity cards', async () => {
    const { el } = await open('/wiki/kingdom-wars/equipment?tab=weapons');
    const src = (id: string) => el().querySelector(`article.entry[data-id="${id}"] img`)?.getAttribute('src');
    expect(src('strategic-sky-scorcher')).toContain('/weapon/sky-scorcher');
    expect(src('strategic-green-dragon-blade')).toContain('/weapon/green-dragon-blade');
  });

  it('shows Dragon Phoenix with its pack label and its picture', async () => {
    const { el } = await open('/wiki/kingdom-wars/equipment?tab=weapons');
    const entry = el().querySelector('article.entry[data-id="dragon-phoenix"]')!;
    expect(entry.querySelector('.expansion-tag')!.textContent).toBe('Formation');
    expect(entry.querySelector('.badge')!.classList).toContain('on');
    expect(entry.querySelector('.card-art-placeholder')).toBeNull();
    expect(entry.querySelector('img')!.getAttribute('src')).toContain('/weapon/dragon-phoenix');
  });

  it('shows the pack’s Slash copies as extra ones', async () => {
    const { el } = await open('/wiki/kingdom-wars/basic');
    const sha = el().querySelector('article.entry[data-id="sha"]')!;
    expect(sha.querySelector('.printings:not(.extra)')!.textContent).toContain('21 copies');
    const extra = sha.querySelector('.printings.extra[data-expansion="StrategicAdvantage"]')!;
    expect(extra.textContent).toContain('Strategic Advantage');
    expect(extra.querySelectorAll('.printing')).toHaveLength(9);
  });

  it.each(['basic', 'tools', 'equipment'])('a production build shows the Strategic Advantage cards or copies on the %s page, and nothing of the Formation pack', async (page) => {
    const { el } = await open(`/wiki/kingdom-wars/${page}`, true);
    expect(el().textContent).toContain('Strategic Advantage');
    expect(el().textContent).not.toContain('Formation');
    expect(el().querySelector('[data-id="dragon-phoenix"]')).toBeNull();
  });
});
