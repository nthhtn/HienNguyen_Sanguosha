import { TestBed } from '@angular/core/testing';
import { wikiGenerals } from 'content';
import { provideFakeArtSets } from '../art-sets.testing';
import { WikiGeneralEntry } from './wiki-general-entry';

// Every Cao Cao skill has a film here, to show that only a Lord skill's is offered in the Identity entry (the films are
// the Lord skills'; a base skill with the same name could differ from the Kingdom Wars one the index also lists).
jest.mock('content', () => ({
  ...jest.requireActual('content'),
  skillPreviewUrl: (generalId: string, skillName: string, language: string, kingdom: string) =>
    generalId === 'cao-cao' ? `/preview/${kingdom.toLowerCase()}/cao-cao_${skillName.toLowerCase().replace(/ /g, '-')}_${language}.mp4` : null,
}));

function render(generalId: string) {
  localStorage.clear();
  const fixture = TestBed.createComponent(WikiGeneralEntry);
  fixture.componentRef.setInput('general', wikiGenerals().find((g) => g.id === generalId)!);
  fixture.detectChanges();
  return fixture;
}

describe('A Lord skill preview in the Identity General entry', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: provideFakeArtSets() }));
  afterEach(() => localStorage.clear());

  it('offers Play Preview on a Lord skill only, and loads no video until it is pressed', () => {
    const el = render('cao-cao').nativeElement as HTMLElement;
    const rows = [...el.querySelectorAll('.skills li')];
    const withButton = rows.filter((li) => li.querySelector('button.preview-play')).map((li) => li.querySelector('strong')!.textContent!.trim());
    expect(withButton).toEqual(['Escort']);
    expect(rows.length).toBeGreaterThan(1);
    expect(el.querySelector('video')).toBeNull();
  });

  it('swaps the button for a player of the app’s language when it is pressed', () => {
    const fixture = render('cao-cao');
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('button.preview-play') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('button.preview-play')).toBeNull();
    const video = el.querySelector('video')!;
    expect(video.getAttribute('src')).toBe('/preview/wei/cao-cao_escort_en.mp4');
    expect(video.hasAttribute('controls')).toBe(true);
  });

  it('shows nothing for a General without a Lord skill', () => {
    const el = render('zhang-liao').nativeElement as HTMLElement;
    expect(el.querySelector('.preview-play')).toBeNull();
  });
});
