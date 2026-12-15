import { TestBed } from '@angular/core/testing';
import { DeckPicker } from './deck-picker';

// The words of an element without its icons (an icon's name is its text).
const words = (el: Element): string => {
  const copy = el.cloneNode(true) as Element;
  copy.querySelectorAll('mat-icon').forEach((icon) => icon.remove());
  return copy.textContent!.replace(/\s+/g, ' ').trim();
};

describe('DeckPicker', () => {
  const create = async () => {
    await TestBed.configureTestingModule({ imports: [DeckPicker] }).compileComponents();
    const fixture = TestBed.createComponent(DeckPicker);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };
  const radios = (el: HTMLElement) => [...el.querySelectorAll('mat-radio-button')];
  const input = (radio: Element) => radio.querySelector('input') as HTMLInputElement;

  it('offers Kingdom Wars and Identity, with Kingdom Wars chosen', async () => {
    const { el } = await create();
    expect(el.querySelector('.label')!.textContent).toContain('Deck');
    expect(radios(el).map(words)).toEqual(['Kingdom Wars Dual General', 'Identity Single General']);
    expect(el.querySelector('app-mode-style-legend')).not.toBeNull();
    expect(radios(el).map((r) => input(r).checked)).toEqual([true, false]);
  });

  it('the deck picker disables Identity unless includeIdentity is set', async () => {
    const { fixture, el } = await create();
    expect(radios(el).map((r) => input(r).disabled)).toEqual([false, true]);
    input(radios(el)[1]).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('kingdomWars');
    expect(radios(el).map((r) => input(r).checked)).toEqual([true, false]);

    fixture.componentRef.setInput('includeIdentity', true);
    fixture.detectChanges();
    expect(radios(el).map((r) => input(r).disabled)).toEqual([false, false]);
    input(radios(el)[1]).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('identity');
    expect(radios(el).map((r) => input(r).checked)).toEqual([false, true]);
  });

  it('shows the hint, and can be disabled', async () => {
    const { fixture, el } = await create();
    expect(el.querySelector('.hint')!.textContent).toContain('Which card distribution the game is dealt from.');
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    expect(radios(el).map((r) => input(r).disabled)).toEqual([true, true]);
  });
});
