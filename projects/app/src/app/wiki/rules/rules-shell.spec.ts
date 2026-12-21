import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { FEATURE_FLAGS, featureFlagsFor } from '../../feature-flags';
import { LIBRARY_REGISTRY, LibraryMode } from '../../library/library-mode';
import { developmentOnlyIdentityRegistry } from '../../library/library.testing';

describe('the Identity Rules shell', () => {
  beforeEach(() => localStorage.clear());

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

  it('lists the eight Identity topics, and the six Guozhan ones beside them', async () => {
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
    expect(hrefs(await openWith('/wiki/rules/turn', true), '.rules-index a')).toHaveLength(6);
  });

  it('a production build leaves out the development-only Landlord page, and sends its address to the Identity Overview', async () => {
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
    expect((await open('/wiki/rules/landlord/turn')).url).toBe('/wiki/rules/identity/overview');
    TestBed.resetTestingModule();
    expect((await open('/wiki/rules/identity/landlord')).url).toBe('/wiki/rules/identity/overview');
  });

  it('shows a switch outside the index that marks the current mode', async () => {
    const el = await openWith('/wiki/rules/identity/turn', true);
    const links = [...el.querySelectorAll('.rules-mode a')] as HTMLAnchorElement[];
    expect(links.map((a) => a.textContent!.trim())).toEqual(['Guozhan', 'Identity', 'Landlord']);
    expect(links.filter((a) => a.getAttribute('aria-current') === 'page').map((a) => a.textContent!.trim())).toEqual(['Identity']);
  });

  it('switches to the same page when the other mode has it, and to the Overview when it has not', async () => {
    expect(hrefs(await openWith('/wiki/rules/identity/turn', true), '.rules-mode a')).toEqual(['/wiki/rules/turn', '/wiki/rules/identity/turn', '/wiki/rules/landlord/turn']);
    TestBed.resetTestingModule();
    expect(hrefs(await openWith('/wiki/rules/identity/winning', true), '.rules-mode a')).toEqual(['/wiki/rules/overview', '/wiki/rules/identity/winning', '/wiki/rules/landlord/overview']);
    TestBed.resetTestingModule();
    expect(hrefs(await openWith('/wiki/rules/glossary', true), '.rules-mode a')).toEqual(['/wiki/rules/glossary', '/wiki/rules/identity/glossary', '/wiki/rules/landlord/glossary']);
  });

  it('lists Landlord\'s own pages and the shared ones, with the switch on Landlord', async () => {
    const el = await openWith('/wiki/rules/landlord/turn', true);
    expect(hrefs(el, '.rules-index a')).toEqual(['overview', 'rules', 'skills', 'turn', 'attack', 'judgment', 'glossary'].map((page) => `/wiki/rules/landlord/${page}`));
    expect(hrefs(el, '.rules-mode a')).toEqual(['/wiki/rules/turn', '/wiki/rules/identity/turn', '/wiki/rules/landlord/turn']);
    expect([...el.querySelectorAll('.rules-mode a.active')].map((a) => a.textContent!.trim())).toEqual(['Landlord']);
    expect(TestBed.inject(LibraryMode).mode()).toBe('identity');
  });

  it('switches from a Landlord-only page to the other modes\' Overviews', async () => {
    const el = await openWith('/wiki/rules/landlord/overview', true);
    expect(hrefs(el, '.rules-mode a')).toEqual(['/wiki/rules/overview', '/wiki/rules/identity/overview', '/wiki/rules/landlord/overview']);
    TestBed.resetTestingModule();
    expect(hrefs(await openWith('/wiki/rules/landlord/turn', true), '.rules-mode a')[0]).toBe('/wiki/rules/turn');
  });

  it('sends the old Landlord address to its Overview', async () => {
    await openWith('/wiki/rules/identity/landlord', true);
    expect(TestBed.inject(Router).url).toBe('/wiki/rules/landlord/overview');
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
    expect(links.map((a) => a.getAttribute('href'))).toHaveLength(6);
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
