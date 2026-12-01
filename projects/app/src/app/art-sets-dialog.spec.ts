import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { generalSkinUrl, type ArtSetCatalog } from 'content';
import { ART_SET_CATALOG_TOKEN, ArtSets } from './art-sets.service';
import { provideFakeArtSets } from './art-sets.testing';
import { ArtSetsDialog } from './art-sets-dialog';
import { I18n } from './i18n/i18n.service';

function render() {
  TestBed.configureTestingModule({ imports: [ArtSetsDialog], providers: [...provideFakeArtSets(), provideRouter([])] });
  const fixture = TestBed.createComponent(ArtSetsDialog);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, arts: TestBed.inject(ArtSets) };
}

const radios = (el: HTMLElement) => [...el.querySelectorAll('input[type="radio"]')] as HTMLInputElement[];

describe('ArtSetsDialog', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    localStorage.clear();
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  it('offers one radio per set with its coverage as a fraction of Generals, and checks the global set', () => {
    const { el } = render();
    expect(radios(el).map((r) => r.value)).toEqual(['classic', 'ink']);
    expect(radios(el).map((r) => r.checked)).toEqual([true, false]);
    const labels = [...el.querySelectorAll('label.set')].map((l) => l.textContent!.replace(/\s+/g, ' ').trim());
    expect(labels[0]).toContain('Classic');
    expect(labels[0]).toContain('4/4 Generals');
    expect(labels[1]).toContain('Ink Wash');
    expect(labels[1]).toContain('2/4 Generals');
    expect(labels.join(' ')).not.toMatch(/ of /);
  });

  describe('previews', () => {
    const REPRESENTATIVES = ['cao-cao', 'liu-bei', 'sun-quan', 'zhang-jiao'];
    const entry = (portraits: string[]) => ({ names: { en: 'Set', vi: 'Bộ' }, provenance: { en: 'x', vi: 'x' }, portraits, faces: [] });
    const previews = (catalog: ArtSetCatalog) => {
      TestBed.configureTestingModule({ imports: [ArtSetsDialog], providers: [{ provide: ART_SET_CATALOG_TOKEN, useValue: catalog }, provideRouter([])] });
      const fixture = TestBed.createComponent(ArtSetsDialog);
      fixture.detectChanges();
      return [...(fixture.nativeElement as HTMLElement).querySelectorAll('label.set')].map((l) => [...l.querySelectorAll('.previews img')].map((i) => i.getAttribute('data-general')));
    };

    it('shows one General per Force for each set: Cao Cao, Liu Bei, Sun Quan and Zhang Jiao', () => {
      const all = ['a-first', 'cao-cao', 'guan-yu', 'liu-bei', 'sun-quan', 'zhang-jiao'];
      expect(previews({ order: ['classic', 'other'], sets: { classic: entry(all), other: entry(all) } })).toEqual([REPRESENTATIVES, REPRESENTATIVES]);
    });

    it('shows each representative at that set, as the board does', () => {
      const catalog: ArtSetCatalog = { order: ['classic', 'other'], sets: { classic: entry(REPRESENTATIVES), other: entry(REPRESENTATIVES) } };
      TestBed.configureTestingModule({ imports: [ArtSetsDialog], providers: [{ provide: ART_SET_CATALOG_TOKEN, useValue: catalog }, provideRouter([])] });
      const fixture = TestBed.createComponent(ArtSetsDialog);
      fixture.detectChanges();
      const img = (fixture.nativeElement as HTMLElement).querySelector('label.set:nth-of-type(2) .previews img[data-general="liu-bei"]')!;
      expect(img.getAttribute('src')).toBe(generalSkinUrl('liu-bei', { global: 'other', overrides: {}, catalog }));
    });

    it("skips a representative the set lacks and fills up to four from the set's other Generals", () => {
      const partial = ['a-first', 'cao-cao', 'liu-bei', 'zhang-jiao', 'zz-last'];
      expect(previews({ order: ['classic', 'partial'], sets: { classic: entry(REPRESENTATIVES), partial: entry(partial) } })).toEqual([REPRESENTATIVES, ['cao-cao', 'liu-bei', 'zhang-jiao', 'a-first']]);
    });

    it('shows only what a small set has', () => {
      expect(previews({ order: ['classic', 'tiny'], sets: { classic: entry(REPRESENTATIVES), tiny: entry(['guan-yu']) } })[1]).toEqual(['guan-yu']);
    });
  });

  it('chooses the global set when a radio is picked', () => {
    const { fixture, el, arts } = render();
    radios(el)[1].click();
    fixture.detectChanges();
    expect(arts.global()).toBe('ink');
    expect(radios(el).map((r) => r.checked)).toEqual([false, true]);
  });

  it('has no per General settings: one General\'s art is changed from its Wiki entry', () => {
    const { el } = render();
    expect(el.querySelector('li[data-general]')).toBeNull();
    expect(el.querySelector('mat-select, select')).toBeNull();
    expect(el.querySelector('button.clear')).toBeNull();
    expect(el.textContent).not.toContain('Per General');
  });

  it('has a Browse All Art Sets link to the Art Sets page that closes the dialog', () => {
    const { el } = render();
    const browse = el.querySelector('a.browse') as HTMLAnchorElement;
    expect(browse.textContent!.trim()).toBe('Browse All Art Sets');
    expect(browse.getAttribute('href')).toBe('/wiki/art-sets');
    expect(browse.hasAttribute('mat-dialog-close')).toBe(true);
  });

  it('shows set names in Vietnamese', async () => {
    const { fixture, el } = render();
    await TestBed.inject(I18n).setLocale('vi');
    fixture.detectChanges();
    expect(el.textContent).toContain('Thủy mặc');
    expect(el.textContent).toContain('Cổ điển');
  });
});
