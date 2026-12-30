import { cardArtUrl, cardDisplayData, MODE_REGISTRATIONS } from 'content';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { FEATURE_FLAGS, featureFlagsFor } from '../../feature-flags';
import { LIBRARY_REGISTRY, LibraryMode } from '../../library/library-mode';
import { developmentOnlyIdentityRegistry } from '../../library/library.testing';

describe('the Identity Rules shell', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => jest.restoreAllMocks());

  // Without Identity: a production build whose registry has Identity development-only, as before 2026-12-11.
  const openWith = async (url: string, identity: boolean) => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), { provide: FEATURE_FLAGS, useValue: featureFlagsFor(identity) }, ...(identity ? [] : [{ provide: LIBRARY_REGISTRY, useValue: developmentOnlyIdentityRegistry() }])],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    harness.detectChanges();
    return harness.routeNativeElement as HTMLElement;
  };
  const hrefs = (el: HTMLElement, selector: string) => [...el.querySelectorAll(selector)].map((a) => a.getAttribute('href'));

  it('lists the eight Identity topics, and the eight Guozhan ones beside them', async () => {
    const el = await openWith('/wiki/rules/identity/turn', true);
    expect(hrefs(el, '.rules-index a')).toEqual([
      '/wiki/rules/identity/overview',
      '/wiki/rules/identity/setup',
      '/wiki/rules/identity/winning',
      '/wiki/rules/identity/lord-skills',
      '/wiki/rules/identity/turn',
      '/wiki/rules/identity/attack',
      '/wiki/rules/identity/judgment',
      '/wiki/rules/identity/glossary',
    ]);
    TestBed.resetTestingModule();
    expect(hrefs(await openWith('/wiki/rules/turn', true), '.rules-index a')).toHaveLength(8);
  });

  it('a production build shows Other Modes with Landlord and Hulao Gate', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: FEATURE_FLAGS, useValue: featureFlagsFor(false) }] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/wiki/rules/other/landlord');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/wiki/rules/other/landlord');
    const el = harness.routeNativeElement as HTMLElement;
    expect(hrefs(el, '.rules-mode a')).toContain('/wiki/rules/other');
    expect(hrefs(el, '.rules-index a')).toEqual(['/wiki/rules/other/landlord', '/wiki/rules/other/hulao-gate']);
  });

  it('a production build leaves out the Other Modes tab while its modes are development-only, and sends its addresses to the Identity Overview', async () => {
    for (const id of ['landlord', 'hulao-gate']) jest.replaceProperty(MODE_REGISTRATIONS[id], 'production', false);
    const open = async (url: string) => {
      TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: FEATURE_FLAGS, useValue: { ...featureFlagsFor(false), productionContent: true } }] });
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url);
      await harness.fixture.whenStable();
      harness.detectChanges();
      return { el: harness.routeNativeElement as HTMLElement, url: TestBed.inject(Router).url };
    };
    const { el } = await open('/wiki/rules/identity/turn');
    expect(hrefs(el, '.rules-mode a')).toEqual(['/wiki/rules/turn', '/wiki/rules/identity/turn']);
    expect(hrefs(el, '.rules-index a')).toHaveLength(8);
    TestBed.resetTestingModule();
    expect((await open('/wiki/rules/other/landlord')).url).toBe('/wiki/rules/identity/overview');
    TestBed.resetTestingModule();
    expect((await open('/wiki/rules/other')).url).toBe('/wiki/rules/identity/overview');
    TestBed.resetTestingModule();
    expect((await open('/wiki/rules/identity/landlord')).url).toBe('/wiki/rules/identity/overview');
    TestBed.resetTestingModule();
    expect((await open('/wiki/rules/other/hulao-gate')).url).toBe('/wiki/rules/identity/overview');
  });

  it('shows a switch outside the index that marks the current mode', async () => {
    const el = await openWith('/wiki/rules/identity/turn', true);
    const links = [...el.querySelectorAll('.rules-mode a')] as HTMLAnchorElement[];
    expect(links.map((a) => a.textContent!.trim())).toEqual(['Guozhan', 'Identity', 'Other Modes']);
    expect(links.filter((a) => a.getAttribute('aria-current') === 'page').map((a) => a.textContent!.trim())).toEqual(['Identity']);
  });

  it('switches to the same page when the other mode has it, and to the Overview when it has not', async () => {
    expect(hrefs(await openWith('/wiki/rules/identity/turn', true), '.rules-mode a')).toEqual(['/wiki/rules/turn', '/wiki/rules/identity/turn', '/wiki/rules/other']);
    TestBed.resetTestingModule();
    expect(hrefs(await openWith('/wiki/rules/identity/winning', true), '.rules-mode a')).toEqual(['/wiki/rules/overview', '/wiki/rules/identity/winning', '/wiki/rules/other']);
    TestBed.resetTestingModule();
    expect(hrefs(await openWith('/wiki/rules/glossary', true), '.rules-mode a')).toEqual(['/wiki/rules/glossary', '/wiki/rules/identity/glossary', '/wiki/rules/other']);
  });

  it('lists one entry per custom mode in the Other Modes tab, with the switch on it', async () => {
    const el = await openWith('/wiki/rules/other/landlord', true);
    expect(hrefs(el, '.rules-index a')).toEqual(['/wiki/rules/other/landlord', '/wiki/rules/other/hulao-gate']);
    expect(hrefs(el, '.rules-mode a')).toEqual(['/wiki/rules/overview', '/wiki/rules/identity/overview', '/wiki/rules/other']);
    expect([...el.querySelectorAll('.rules-mode a.active')].map((a) => a.textContent!.trim())).toEqual(['Other Modes']);
    expect(TestBed.inject(LibraryMode).mode()).toBe('identity');
  });

  it('opens the first offered mode from the bare Other Modes address, and sends the old Landlord address to its entry', async () => {
    await openWith('/wiki/rules/other', true);
    expect(TestBed.inject(Router).url).toBe('/wiki/rules/other/landlord');
    TestBed.resetTestingModule();
    await openWith('/wiki/rules/identity/landlord', true);
    expect(TestBed.inject(Router).url).toBe('/wiki/rules/other/landlord');
  });

  it('tells the layout whether a mode switch sits in it, so the sticky bars below it leave room', async () => {
    expect((await openWith('/wiki/rules/turn', true)).querySelector('.rules-layout')!.classList.contains('has-mode')).toBe(true);
    TestBed.resetTestingModule();
    expect((await openWith('/wiki/rules/turn', false)).querySelector('.rules-layout')!.classList.contains('has-mode')).toBe(false);
  });

  it('remembers the mode of the Rules page it opens', async () => {
    await openWith('/wiki/rules/identity/turn', true);
    expect(TestBed.inject(LibraryMode).mode()).toBe('identity');
    await TestBed.inject(Router).navigateByUrl('/wiki/rules/turn');
    TestBed.tick();
    expect(TestBed.inject(LibraryMode).mode()).toBe('guozhan');
  });

  it('opens the Identity Rules whenever the Library offers Identity, whatever the Identity flag says', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: FEATURE_FLAGS, useValue: { ...featureFlagsFor(true), identity: false } }] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/wiki/rules/identity/winning');
    expect(TestBed.inject(Router).url).toBe('/wiki/rules/identity/winning');
  });

  it('with the flag off shows no switch and sends an Identity address to the Overview', async () => {
    const el = await openWith('/wiki/rules/identity/winning', false);
    expect(el.querySelector('.rules-mode')).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/wiki/rules/overview');
    expect(el.querySelector('.rules-page h2')!.textContent).toContain('Overview');
  });
});

describe('the Rules shell', () => {
  beforeEach(() => localStorage.clear());

  const open = async (url: string) => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    harness.detectChanges();
    return harness.routeNativeElement as HTMLElement;
  };

  it('opens the Overview by default', async () => {
    const el = await open('/wiki/rules');
    expect(el.querySelector('.rules-page h2')!.textContent).toContain('Overview');
  });

  it('lists every topic on the left and marks the current one', async () => {
    const el = await open('/wiki/rules/turn');
    const links = [...el.querySelectorAll('.rules-index a')] as HTMLAnchorElement[];
    expect(links.map((a) => a.getAttribute('href'))).toHaveLength(8);
    expect(links.filter((a) => a.getAttribute('aria-current') === 'page').map((a) => a.getAttribute('href'))).toEqual(['/wiki/rules/turn']);
  });

  it('holds its topics as sections, with a list of them at the top', async () => {
    const el = await open('/wiki/rules/attack');
    expect([...el.querySelectorAll('.rules-page section')].map((section) => section.id)).toEqual(['distance', 'response', 'damage']);
    expect([...el.querySelectorAll('app-rules-contents a')].map((a) => a.textContent!.trim())).toEqual(['Distance / Range', 'Response Windows', 'Damage and Dying']);
  });

  it.each([
    ['allegiance', '/wiki/rules/setup#allegiance'],
    ['card-types', '/wiki/rules/turn#card-types'],
    ['distance', '/wiki/rules/attack#distance'],
    ['response', '/wiki/rules/attack#response'],
    ['damage', '/wiki/rules/attack#damage'],
    ['chains', '/wiki/rules/judgment#chains'],
  ])('sends the old %s address to its section', async (page, target) => {
    await open(`/wiki/rules/${page}`);
    expect(TestBed.inject(Router).url).toBe(target);
  });
});

describe('the Strategic Advantage Rules page', () => {
  beforeEach(() => localStorage.clear());

  const open = async (productionContent: boolean, url = '/wiki/rules/strategic-advantage') => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: FEATURE_FLAGS, useValue: { ...featureFlagsFor(!productionContent), productionContent } }] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    harness.detectChanges();
    const el = harness.routeNativeElement as HTMLElement;
    return { el, url: TestBed.inject(Router).url, listed: [...el.querySelectorAll('.rules-index a')].map((a) => a.getAttribute('href')) };
  };

  it('is listed in a development build and tells big from small Kingdoms with an example', async () => {
    const { el, url, listed } = await open(false);
    expect(url).toBe('/wiki/rules/strategic-advantage');
    expect(listed).toContain('/wiki/rules/strategic-advantage');
    expect(el.querySelector('.rules-page h2')!.textContent).toBe('Strategic Advantage');
    const text = el.querySelector('.rules-page')!.textContent!;
    expect(text).not.toContain('in the game yet');
    expect(text).toContain('sit next to each other in an unbroken row');
    expect(text).toContain('A lured player does not count for distance or seating');
    expect(text).toContain('Kingdoms tied for the most are all big');
    expect(text).toContain('a gold crown marks each player');
    expect(el.querySelector('.rules-page app-big-kingdom-crown')!.getAttribute('aria-label')).toBe('Big Kingdom');
    expect(el.querySelector('.rules-mode a.active')!.getAttribute('href')).toBe('/wiki/rules/strategic-advantage');
    expect([...el.querySelectorAll('.rules-page .size')].map((s) => s.textContent!.trim())).toEqual(['Big Kingdom', 'Big Kingdom', 'Small Kingdom', 'Neither Big Nor Small', 'In Formation', 'In Formation', 'Row of One', 'Row of One']);
  });

  it('shows the picture of Lure Tiger and of each Treasure beside its rules', async () => {
    const { el } = await open(false);
    const blocks = [...el.querySelectorAll('.card-rules')];
    expect(blocks.map((b) => [b.querySelector('img')!.alt, b.querySelector('img')!.getAttribute('src')])).toEqual([
      ['Lure Tiger', cardArtUrl('lure-tiger')],
      ['Wooden Ox', cardArtUrl('wooden-ox')],
      ['Jade Seal', cardArtUrl('jade-seal')],
    ]);
    expect(blocks.map((b) => b.querySelectorAll('li').length)).toEqual([3, 6, 4]);
    expect(blocks[0].querySelector('.card-text')!.textContent).toBe(cardDisplayData('lure-tiger')!.text);
    expect(blocks[0].querySelector('.card-text')!.textContent).toContain('one or two other players');
  });

  it('is listed in a production build too, at its own address', async () => {
    const { url, listed } = await open(true);
    expect(url).toBe('/wiki/rules/strategic-advantage');
    expect(listed).toContain('/wiki/rules/strategic-advantage');
  });
});

describe('the Formation Rules page', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  const open = async (productionContent: boolean, url = '/wiki/rules/formation', locale = 'en') => {
    localStorage.setItem('locale', locale);
    TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: FEATURE_FLAGS, useValue: { ...featureFlagsFor(!productionContent), productionContent } }] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    harness.detectChanges();
    const el = harness.routeNativeElement as HTMLElement;
    return { el, url: TestBed.inject(Router).url, listed: [...el.querySelectorAll('.rules-index a')].map((a) => a.getAttribute('href')) };
  };
  const texts = (el: ParentNode, selector: string) => [...el.querySelectorAll(selector)].map((n) => n.textContent!.replace(/\s+/g, ' ').trim());

  it.each([
    ['en', 'Formation', ['Main General and Deputy General', 'Formations and Sieges', 'Formation Skills', 'The Formation Call', 'The Lord', 'Dragon Phoenix']],
    ['vi', 'Trận', ['Chủ tướng và Phó tướng', 'Đội hình và vây', 'Trận pháp kỹ', 'Kêu gọi lập trận', 'Quân chủ', 'Phi Long Đoạt Phượng']],
  ])('is listed in a development build with its six sections (%s)', async (locale, title, headings) => {
    const { el, url, listed } = await open(false, undefined, locale);
    expect(url).toBe('/wiki/rules/formation');
    expect(listed).toContain('/wiki/rules/formation');
    expect(texts(el, '.rules-page h2')).toEqual([title]);
    expect(texts(el, '.rules-page h3')).toEqual(headings);
  });

  it('shows the picture and the text of Dragon Phoenix', async () => {
    const { el } = await open(false);
    const block = el.querySelector('.rules-page .card-rules')!;
    expect(block.querySelector('img')!.getAttribute('src')).toBe(cardArtUrl('dragon-phoenix'));
    expect(block.querySelector('.card-text')!.textContent).toBe(cardDisplayData('dragon-phoenix')!.text);
  });

  it('shows a siege: the Wei seat between two Wu seats is besieged, and no other seat', async () => {
    const { el } = await open(false);
    const scene = el.querySelectorAll('.rules-page app-scene')[0];
    expect([...scene.querySelectorAll('.seat')].map((s) => s.getAttribute('data-force'))).toEqual(['Wu', 'Wei', 'Wu']);
    const figures = [...scene.querySelectorAll('figure')];
    expect(figures).toHaveLength(4);
    expect(figures.map((f) => f.querySelector('app-siege-mark') !== null)).toEqual([false, true, false, false]);
    expect(texts(scene, 'figcaption')).toEqual(['Besieged']);
  });

  it('shows the Lord’s death: his two Shu members become Ambitionists', async () => {
    const { el } = await open(false);
    const [before, after] = el.querySelectorAll('.rules-page app-scene:last-of-type ol.steps > li');
    const forces = (step: Element) => [...step.querySelectorAll('.seat')].map((s) => s.getAttribute('data-force'));
    expect(forces(before)).toEqual(['Shu', 'Shu', 'Shu']);
    expect(before.querySelectorAll('.seat.out')).toHaveLength(0);
    expect(forces(after)).toEqual(['Shu', 'Ambitionist', 'Ambitionist']);
    expect([...after.querySelectorAll('.seat')].map((s) => s.classList.contains('out'))).toEqual([true, false, false]);
    for (const step of [before, after]) expect([...step.querySelectorAll('figure')].map((f) => f.querySelector('app-lord-badge') !== null)).toEqual([true, false, false, false]);
    // A seat still hidden keeps the game going: with only Shu left, Shu would have won.
    for (const step of [before, after]) expect(step.querySelectorAll('figure:last-child app-scene-general')).toHaveLength(1);
  });

  it.each([
    ['en', 'Exception: In a game with the Formation pack, a Lord can change allegiances and lifts the size limit of the Lord\'s Kingdom.'],
    ['vi', 'Ngoại lệ: Trong ván dùng gói Trận, Quân chủ có thể làm phe phái thay đổi và bỏ giới hạn số người của thế lực mình.'],
  ])('the Allegiance page names the exception right after the rule, with a link to the page (%s)', async (locale, line) => {
    const { el } = await open(false, '/wiki/rules/setup', locale);
    const paragraphs = [...el.querySelectorAll('section#allegiance app-rules-allegiance > p')];
    const at = paragraphs.findIndex((p) => p.classList.contains('exception'));
    expect(texts(el, 'section#allegiance .exception')).toEqual([line]);
    expect(paragraphs[at - 1].textContent).toMatch(/It never changes afterward|Sau đó nó không bao giờ đổi/);
    expect(paragraphs[at].querySelector('a')!.getAttribute('href')).toBe('/wiki/rules/formation');
  });

  it('a production build has no page, no entry and no exception', async () => {
    const { url, listed } = await open(true);
    expect(url).toBe('/wiki/rules/overview');
    expect(listed).not.toContain('/wiki/rules/formation');
    TestBed.resetTestingModule();
    const { el } = await open(true, '/wiki/rules/setup');
    expect(el.querySelector('section#allegiance')!.textContent).toContain('It never changes afterward');
    expect(el.querySelector('.exception')).toBeNull();
    expect(el.querySelector('a[href="/wiki/rules/formation"]')).toBeNull();
  });
});
