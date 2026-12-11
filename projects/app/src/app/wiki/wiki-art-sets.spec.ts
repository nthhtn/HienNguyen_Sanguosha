import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { ArtSets } from '../art-sets.service';
import { provideFakeArtSets } from '../art-sets.testing';

async function open(url: string) {
  localStorage.clear();
  TestBed.configureTestingModule({ providers: [provideRouter(routes), ...provideFakeArtSets()] });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  await harness.fixture.whenStable();
  const el = () => harness.routeNativeElement as HTMLElement;
  return { harness, el };
}

const tabLabels = (el: HTMLElement) => [...el.querySelectorAll('[role="tab"]')].map((t) => t.textContent!.trim());
const selectedTab = (el: HTMLElement) => el.querySelector('[role="tab"][aria-selected="true"]')!.textContent!.trim();

describe('The Art Sets page', () => {
  afterEach(() => localStorage.clear());

  it('has the title and an intro, and one tab per art set with its count, the first set first', async () => {
    const { el } = await open('/wiki/art-sets');
    expect(el().querySelector('h2')!.textContent).toContain('Art Sets');
    expect(tabLabels(el())).toEqual(['Classic (4)', 'Ink Wash (2)']);
    expect(selectedTab(el())).toBe('Classic (4)');
    expect(el().querySelector('section.set')!.getAttribute('data-set')).toBe('classic');
  });

  it('has no By General tab, and the intro points to the General entries for one General', async () => {
    const { el } = await open('/wiki/art-sets');
    expect(tabLabels(el()).some((t) => t.includes('General'))).toBe(false);
    expect(el().querySelector('.intro')!.textContent).toContain('open its entry');
    expect(el().querySelector('button.tile')).toBeNull();
  });

  it('opens on the set named in the address, and falls back to the first set for a bad one', async () => {
    const ink = await open('/wiki/art-sets?tab=ink');
    expect(selectedTab(ink.el())).toBe('Ink Wash (2)');
    expect(ink.el().querySelector('section.set')!.getAttribute('data-set')).toBe('ink');
    TestBed.resetTestingModule();
    expect(selectedTab((await open('/wiki/art-sets?tab=bogus')).el())).toBe('Classic (4)');
  });

  it('follows a change made through ArtSets, as the picker makes it', async () => {
    const { harness, el } = await open('/wiki/art-sets');
    TestBed.inject(ArtSets).selectGlobal('classic');
    harness.fixture.detectChanges();
    expect(el().querySelector('button.use')!.textContent!.trim()).toBe('In Use');
  });

  it('has no art set picker: the art set is chosen from the Settings menu', async () => {
    const { el } = await open('/wiki/art-sets');
    expect(el().querySelector('app-art-set-picker')).toBeNull();
    expect(el().querySelector('input[type="radio"]')).toBeNull();
  });
});
