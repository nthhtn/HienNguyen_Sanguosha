import { TestBed } from '@angular/core/testing';
import { wikiKingdomWarsGenerals } from 'content';
import { provideFakeArtSets } from '../art-sets.testing';
import { WikiKingdomWarsGeneralEntry } from './wiki-kingdom-wars-general-entry';

// Only Zhou Tai's Refuting Death has a preview here, so the entry's behaviour does not depend on which files ship.
jest.mock('content', () => ({
  ...jest.requireActual('content'),
  skillPreviewUrl: (generalId: string, skillName: string, language: string, kingdom: string) =>
    generalId === 'zhou-tai' && skillName === 'Refuting Death' ? `/preview/${kingdom.toLowerCase()}/zhou-tai_refuting-death_${language}.mp4` : null,
}));

function render(generalId: string) {
  localStorage.clear();
  const fixture = TestBed.createComponent(WikiKingdomWarsGeneralEntry);
  fixture.componentRef.setInput('general', wikiKingdomWarsGenerals().find((g) => g.id === generalId)!);
  fixture.detectChanges();
  return fixture;
}

it('lists the skills Bestowed Command strengthens, each with its stronger text, under it alone', () => {
  const fixture = TestBed.createComponent(WikiKingdomWarsGeneralEntry);
  fixture.componentRef.setInput('general', wikiKingdomWarsGenerals(['formation']).find((g) => g.id === 'lord-liu-bei')!);
  fixture.detectChanges();
  const lists = [...(fixture.nativeElement as HTMLElement).querySelectorAll('app-strengthened-skills')];
  expect(lists).toHaveLength(1);
  expect([...lists[0].querySelectorAll('strong')].map((s) => s.textContent)).toEqual(['Warrior Saint:', 'Berserk:', 'Dragon Heart:', 'Fearsome Archer:', 'Iron Calvary:']);
});

describe('A skill preview in the Kingdom Wars General entry', () => {
  afterEach(() => localStorage.clear());

  it('offers a Play Preview button, and loads no video until it is pressed', () => {
    const fixture = render('zhou-tai');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('button.preview-play')!.textContent).toContain('Play Preview');
    expect(el.querySelector('video')).toBeNull();
  });

  it('swaps the button for a player of the app’s language when it is pressed', () => {
    const fixture = render('zhou-tai');
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('button.preview-play') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('button.preview-play')).toBeNull();
    const video = el.querySelector('video')!;
    expect(video.getAttribute('src')).toBe('/preview/wu/zhou-tai_refuting-death_en.mp4'); // the folder is the General's force
    expect(video.hasAttribute('controls')).toBe(true);
  });

  it('shows nothing for a General whose skills have no preview', () => {
    const el = render('cao-cao').nativeElement as HTMLElement;
    expect(el.querySelector('.preview-play')).toBeNull();
    expect(el.querySelector('video')).toBeNull();
  });
});

describe('The Kingdom Wars General entry art sets', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: provideFakeArtSets() }));
  afterEach(() => localStorage.clear());

  it('has an Art Sets button for a General two sets cover, and none for one only classic covers', () => {
    expect((render('guan-yu').nativeElement as HTMLElement).querySelector('app-general-art-button button.art-sets-button')).not.toBeNull();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: provideFakeArtSets() });
    expect((render('zhou-tai').nativeElement as HTMLElement).querySelector('app-general-art-button button.art-sets-button')).toBeNull();
  });
});
