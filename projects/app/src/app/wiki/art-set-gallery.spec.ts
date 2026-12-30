import { TestBed } from '@angular/core/testing';
import { generalSkinUrl } from 'content';
import { ART_SET_CATALOG_TOKEN, ArtSets } from '../art-sets.service';
import { fakeCatalog } from '../art-sets.testing';
import { I18n } from '../i18n/i18n.service';
import { ArtSetGallery } from './art-set-gallery';

function render(set: string, catalog = fakeCatalog()) {
  TestBed.configureTestingModule({ imports: [ArtSetGallery], providers: [{ provide: ART_SET_CATALOG_TOKEN, useValue: catalog }] });
  const fixture = TestBed.createComponent(ArtSetGallery);
  fixture.componentRef.setInput('set', set);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, arts: TestBed.inject(ArtSets) };
}

const text = (e: Element | null) => e!.textContent!.replace(/\s+/g, ' ').trim();
const ids = (el: Element) => [...el.querySelectorAll('figure.tile')].map((t) => t.getAttribute('data-general'));

describe('ArtSetGallery', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('shows one set, with its coverage and description', () => {
    const { el } = render('ink');
    expect(el.querySelectorAll('section.set')).toHaveLength(1);
    expect(el.querySelector('section.set')!.getAttribute('data-set')).toBe('ink');
    expect(text(el.querySelector('.coverage'))).toBe('2/4 Generals');
    expect(text(el.querySelector('.provenance'))).toBe('test');
    expect(el.querySelector('h3')).toBeNull();
  });

  it('groups the Generals the set covers by Force in the order Wei, Shu, Wu, Qun, leaving empty Forces out', () => {
    const { el } = render('classic');
    expect([...el.querySelectorAll('section.force')].map((f) => f.getAttribute('data-force'))).toEqual(['Wei', 'Shu']);
    expect(ids(el.querySelector('section.force[data-force="Shu"]')!)).toEqual(['guan-yu', 'zhang-fei', 'zhao-yun']);
    TestBed.resetTestingModule();
    expect(ids(render('ink').el)).toEqual(['cao-cao', 'guan-yu']);
  });

  it('lists base game Generals before expansion ones in each Force', () => {
    const base = fakeCatalog();
    const catalog = { ...base, sets: { ...base.sets, ink: { ...base.sets['ink'], portraits: ['cao-chong', 'xu-chu', 'yue-jin'] } } };
    expect(ids(render('ink', catalog).el.querySelector('section.force[data-force="Wei"]')!)).toEqual(['xu-chu', 'yue-jin', 'cao-chong']);
  });

  it("shows each General's picture from that set, as the board does", () => {
    TestBed.resetTestingModule();
    const { el } = render('ink');
    const tile = el.querySelector('figure.tile[data-general="guan-yu"]')!;
    expect(tile.querySelector('img')!.getAttribute('src')).toBe(generalSkinUrl('guan-yu', { global: 'ink', overrides: {}, catalog: fakeCatalog() }));
    expect(text(tile.querySelector('figcaption'))).toBe('Guan Yu');
  });

  it('notes how many Generals fall back to Classic in a partial set, and not in a complete one', () => {
    expect(text(render('ink').el.querySelector('.fallback-note'))).toBe('2 Generals show their Classic portrait in this set.');
    TestBed.resetTestingModule();
    expect(render('classic').el.querySelector('.fallback-note')).toBeNull();
  });

  it('says "1 General shows" when a set lacks exactly one General', () => {
    const base = fakeCatalog();
    const catalog = { ...base, sets: { ...base.sets, ink: { ...base.sets['ink'], portraits: ['cao-cao', 'guan-yu', 'zhang-fei'] } } };
    expect(text(render('ink', catalog).el.querySelector('.fallback-note'))).toBe('1 General shows its Classic portrait in this set.');
  });

  it('has no per General controls: the gallery only shows, and Use This Set is its one action', () => {
    const { el } = render('ink');
    expect(el.querySelector('button.tile')).toBeNull();
    expect(el.querySelector('select, mat-select')).toBeNull();
    expect([...el.querySelectorAll('button')].map((b) => b.className.includes('use'))).toEqual([true]);
  });

  it('sets the global set from Use This Set, then shows In Use on it', () => {
    const { fixture, el, arts } = render('ink');
    const use = el.querySelector('button.use') as HTMLButtonElement;
    expect(text(use)).toBe('Use This Set');
    expect(use.disabled).toBe(false);
    use.click();
    fixture.detectChanges();
    expect(arts.global()).toBe('ink');
    expect(text(use)).toBe('In Use');
    expect(use.disabled).toBe(true);
  });

  it('shows the description in Vietnamese in Vietnamese', async () => {
    const { fixture, el } = render('ink');
    await TestBed.inject(I18n).setLocale('vi');
    fixture.detectChanges();
    expect(text(el.querySelector('.provenance'))).toBe('thử');
  });
});
