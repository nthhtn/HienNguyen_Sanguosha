import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { FEATURE_FLAGS, featureFlagsFor } from '../feature-flags';
import { LibraryMode } from './library-mode';

describe('LibraryFrame', () => {
  beforeEach(() => localStorage.clear());

  const open = async (url: string, remembered?: string) => {
    if (remembered) localStorage.setItem('library-mode', remembered);
    TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: FEATURE_FLAGS, useValue: featureFlagsFor(true) }] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    harness.detectChanges();
    return { el: harness.routeNativeElement as HTMLElement, router: TestBed.inject(Router) };
  };
  const anchors = (el: HTMLElement, selector: string) => [...el.querySelectorAll(selector)] as HTMLAnchorElement[];
  const texts = (links: HTMLAnchorElement[]) => links.map((a) => a.textContent!.trim());
  const current = (links: HTMLAnchorElement[]) => texts(links.filter((a) => a.getAttribute('aria-current') === 'page'));

  it('shows Guozhan with Kingdom Wars and Identity tabs on Kingdom Wars Generals', async () => {
    const { el } = await open('/wiki/kingdom-wars/generals');
    expect(texts(anchors(el, '.library-packs a'))).toEqual(['Kingdom Wars', 'Identity']);
    expect(current(anchors(el, '.library-packs a'))).toEqual(['Kingdom Wars']);
    expect(current(anchors(el, 'app-library-mode-switch a'))).toEqual(['Guozhan']);
  });

  it('keeps the address and its tab on a deep link', async () => {
    const { el, router } = await open('/wiki/identity/tools?tab=weapon', 'guozhan');
    expect(router.url).toBe('/wiki/identity/tools?tab=weapon');
    expect(current(anchors(el, 'app-library-mode-switch a'))).toEqual(['Guozhan']);
    expect(current(anchors(el, '.library-packs a'))).toEqual(['Identity']);
  });

  it('drops ?tab= when the pack changes', async () => {
    const { el } = await open('/wiki/kingdom-wars/tools?tab=weapon');
    expect(anchors(el, '.library-packs a').map((a) => a.getAttribute('href'))).toEqual(['/wiki/kingdom-wars/tools', '/wiki/identity/tools']);
  });

  it("switches mode to the new mode's pack when it does not accept this one", async () => {
    const { el } = await open('/wiki/kingdom-wars/basic');
    expect(anchors(el, 'app-library-mode-switch a').map((a) => a.getAttribute('href'))).toEqual(['/wiki/kingdom-wars/basic', '/wiki/identity/basic']);
  });

  it('keeps a pack the new mode also accepts when switching mode', async () => {
    const { el } = await open('/wiki/identity/equipment', 'guozhan');
    expect(anchors(el, 'app-library-mode-switch a').map((a) => a.getAttribute('href'))).toEqual(['/wiki/identity/equipment', '/wiki/identity/equipment']);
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
