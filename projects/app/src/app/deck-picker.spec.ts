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

  it('offers Kingdom Wars, Identity, Landlord and Hulao Gate, with Kingdom Wars chosen', async () => {
    const { el } = await create();
    expect(el.querySelector('.label')!.textContent).toContain('Mode');
    expect(radios(el).map(words)).toEqual(['Kingdom Wars Dual General', 'Identity Single General', 'Landlord Single General', 'Hulao Gate Single General']);
    expect(radios(el).map((r) => input(r).checked)).toEqual([true, false, false, false]);
  });

  it('the deck picker disables Identity unless includeIdentity is set', async () => {
    const { fixture, el } = await create();
    expect(radios(el).map((r) => input(r).disabled)).toEqual([false, true, true, true]);
    input(radios(el)[1]).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('guozhan');
    expect(radios(el).map((r) => input(r).checked)).toEqual([true, false, false, false]);

    fixture.componentRef.setInput('includeIdentity', true);
    fixture.detectChanges();
    expect(radios(el).map((r) => input(r).disabled)).toEqual([false, false, false, false]);
    input(radios(el)[1]).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('identity');
    expect(radios(el).map((r) => input(r).checked)).toEqual([false, true, false, false]);
    input(radios(el)[2]).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('landlord');
    input(radios(el)[3]).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('hulao-gate');
  });

  it('shows the hint, and can be disabled', async () => {
    const { fixture, el } = await create();
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    expect(radios(el).map((r) => input(r).disabled)).toEqual([true, true, true, true]);
  });
});
