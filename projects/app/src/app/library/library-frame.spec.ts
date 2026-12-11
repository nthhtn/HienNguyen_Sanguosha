import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { FEATURE_FLAGS, featureFlagsFor } from '../feature-flags';
import { LIBRARY_REGISTRY, LibraryMode } from './library-mode';
import { expansionRegistry } from './library.testing';

describe('LibraryFrame', () => {
  beforeEach(() => localStorage.clear());

  const open = async (url: string, remembered?: string, withExpansion = false) => {
    if (remembered) localStorage.setItem('library-mode', remembered);
    const registry = withExpansion ? [{ provide: LIBRARY_REGISTRY, useValue: expansionRegistry() }] : [];
    TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: FEATURE_FLAGS, useValue: featureFlagsFor(true) }, ...registry] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    harness.detectChanges();
    return { el: harness.routeNativeElement as HTMLElement, router: TestBed.inject(Router) };
  };
  const anchors = (el: HTMLElement, selector: string) => [...el.querySelectorAll(selector)] as HTMLAnchorElement[];
  const texts = (links: HTMLAnchorElement[]) => links.map((a) => a.textContent!.trim());
  const current = (links: HTMLAnchorElement[]) => texts(links.filter((a) => a.getAttribute('aria-current') === 'page'));

  it('shows no pack tabs while Guozhan has no expansion pack, and no Identity tab under Guozhan', async () => {
    const { el } = await open('/wiki/kingdom-wars/generals');
    expect(el.querySelector('.library-packs')).toBeNull();
    expect(current(anchors(el, 'app-library-mode-switch a'))).toEqual(['Guozhan']);
  });

  it('shows a tab per expansion pack, the base pack first', async () => {
    const { el } = await open('/wiki/kingdom-wars/generals', undefined, true);
    expect(anchors(el, '.library-packs a').map((a) => a.getAttribute('href'))).toEqual(['/wiki/kingdom-wars/generals', '/wiki/expansion/generals']);
    expect(current(anchors(el, '.library-packs a'))).toEqual(['Kingdom Wars']);
  });

  it('keeps the address and its tab on a deep link, in the mode the pack belongs to', async () => {
    const { el, router } = await open('/wiki/identity/tools?tab=weapon', 'guozhan');
    expect(router.url).toBe('/wiki/identity/tools?tab=weapon');
    expect(current(anchors(el, 'app-library-mode-switch a'))).toEqual(['Identity']);
    expect(TestBed.inject(LibraryMode).mode()).toBe('identity');
  });

  it('drops ?tab= when the pack changes', async () => {
    const { el } = await open('/wiki/kingdom-wars/tools?tab=weapon', undefined, true);
    expect(anchors(el, '.library-packs a').map((a) => a.getAttribute('href'))).toEqual(['/wiki/kingdom-wars/tools', '/wiki/expansion/tools']);
  });

  it("switches mode to the new mode's pack when it does not accept this one", async () => {
    const { el } = await open('/wiki/kingdom-wars/basic');
    expect(anchors(el, 'app-library-mode-switch a').map((a) => a.getAttribute('href'))).toEqual(['/wiki/kingdom-wars/basic', '/wiki/identity/basic']);
  });

  it("switches from the Identity deck's page to Guozhan's own deck", async () => {
    const { el } = await open('/wiki/identity/equipment');
    expect(anchors(el, 'app-library-mode-switch a').map((a) => a.getAttribute('href'))).toEqual(['/wiki/kingdom-wars/equipment', '/wiki/identity/equipment']);
  });

  it('hides the tab row with one pack', async () => {
    const { el } = await open('/wiki/identity/generals', 'identity');
    expect(current(anchors(el, 'app-library-mode-switch a'))).toEqual(['Identity']);
    expect(el.querySelector('.library-packs')).toBeNull();
  });

  it('remembers the only mode that accepts the pack it opens', async () => {
    await open('/wiki/kingdom-wars/generals', 'identity');
    expect(TestBed.inject(LibraryMode).mode()).toBe('guozhan');
  });

  it('opens /wiki on the remembered mode', async () => {
    expect((await open('/wiki')).router.url).toBe('/wiki/kingdom-wars/generals');
    TestBed.resetTestingModule();
    expect((await open('/wiki', 'identity')).router.url).toBe('/wiki/identity/generals');
  });

  it.each([
    ['/wiki/generals', '/wiki/identity/generals'],
    ['/wiki/default/basic', '/wiki/identity/basic'],
    ['/wiki/dynasty-wars/tools', '/wiki/identity/tools'],
    ['/wiki/alternate/tools', '/wiki/kingdom-wars/tools'],
    ['/wiki/rules/chains', '/wiki/rules/judgment#chains'],
  ])('keeps every old address working: %s', async (from, to) => {
    expect((await open(from)).router.url).toBe(to);
  });
});
