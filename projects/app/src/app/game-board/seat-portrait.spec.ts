import { TestBed } from '@angular/core/testing';
import { SeatGenerals } from 'engine';
import { HIDDEN_GENERAL_ART_URL, generalSkinUrl } from 'content';
import { SeatPortrait } from './seat-portrait';
import { provideFakeArtSets } from '../art-sets.testing';

function render(generals: SeatGenerals | null, inputs: Record<string, unknown> = {}): HTMLElement {
  const fixture = TestBed.createComponent(SeatPortrait);
  fixture.componentRef.setInput('generals', generals);
  for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const srcs = (el: HTMLElement) => [...el.querySelectorAll('img')].map((i) => i.getAttribute('src'));

describe('SeatPortrait', () => {
  it('shows the Main General on the left and a face-down Deputy as the card back', () => {
    const el = render({ main: { generalDefinitionId: 'cao-cao', revealed: true }, deputy: { generalDefinitionId: 'hidden', revealed: false } });
    expect(srcs(el)).toEqual([generalSkinUrl('cao-cao'), HIDDEN_GENERAL_ART_URL]);
  });

  it('shows two card backs when the seat is not known', () => {
    expect(srcs(render(null))).toEqual([HIDDEN_GENERAL_ART_URL, HIDDEN_GENERAL_ART_URL]);
  });

  it('at a one-General table a seat that is not known shows one card back, not two', () => {
    expect(srcs(render(null, { oneGeneral: true }))).toEqual([HIDDEN_GENERAL_ART_URL]);
    expect(srcs(render(null))).toEqual([HIDDEN_GENERAL_ART_URL, HIDDEN_GENERAL_ART_URL]);
  });

  it('a one-General seat shows one portrait, and a masked one the card back', () => {
    expect(srcs(render({ main: { generalDefinitionId: 'cao-cao', revealed: true } }))).toEqual([generalSkinUrl('cao-cao')]);
    expect(srcs(render({ main: { generalDefinitionId: 'hidden', revealed: false } }))).toEqual([HIDDEN_GENERAL_ART_URL]);
  });

  it('is not interactive', () => {
    expect(render({ main: { generalDefinitionId: 'guan-yu', revealed: true }, deputy: { generalDefinitionId: 'zhang-fei', revealed: true } }).querySelector('button')).toBeNull();
  });

  it('falls back to the card back when art does not load', () => {
    const fixture = TestBed.createComponent(SeatPortrait);
    fixture.componentRef.setInput('generals', { main: { generalDefinitionId: 'guan-yu', revealed: true }, deputy: { generalDefinitionId: 'zhang-fei', revealed: true } });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(srcs(el)[0]).toBe(HIDDEN_GENERAL_ART_URL);
  });
});

describe('SeatPortrait art sets', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: provideFakeArtSets() });
  });
  afterEach(() => localStorage.clear());

  it('shows the override the viewer set for a General', () => {
    localStorage.setItem('art-set-overrides', JSON.stringify({ 'guan-yu': 'ink' }));
    const el = render({ main: { generalDefinitionId: 'guan-yu', revealed: true }, deputy: { generalDefinitionId: 'zhang-fei', revealed: true } });
    expect(srcs(el)).toEqual(['/images/generals/skins/ink/shu/guanyu.webp', '/images/generals/skins/classic/shu/zhangfei.webp']);
  });
});
