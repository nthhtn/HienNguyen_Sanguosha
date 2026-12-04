import { TestBed } from '@angular/core/testing';
import type { ModeOffer } from 'protocol';
import { FEATURE_FLAGS, featureFlagsFor } from '../feature-flags';
import { ModePicker } from './mode-picker';

const GUOZHAN: ModeOffer = {
  id: 'guozhan',
  packs: [
    { id: 'kingdomWars', developmentOnly: false },
    { id: 'identity', developmentOnly: true },
  ],
  defaultPackId: 'kingdomWars',
  developmentOnly: false,
  seatLimits: { min: 2, max: 8 },
};
const IDENTITY: ModeOffer = {
  id: 'identity',
  packs: [{ id: 'identity', developmentOnly: true }],
  defaultPackId: 'identity',
  developmentOnly: true,
  seatLimits: { min: 4, max: 8 },
};

describe('ModePicker', () => {
  const create = async (identity: boolean, offers: ModeOffer[] = [GUOZHAN, IDENTITY]) => {
    await TestBed.configureTestingModule({
      imports: [ModePicker],
      providers: [{ provide: FEATURE_FLAGS, useValue: { ...featureFlagsFor(false), identity } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(ModePicker);
    fixture.componentRef.setInput('offers', offers);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };
  const group = (el: HTMLElement, name: string) => [...el.querySelectorAll(`mat-radio-group.${name} mat-radio-button`)];
  const texts = (radios: Element[]) => radios.map((r) => r.textContent!.trim());
  const input = (radio: Element) => radio.querySelector('input') as HTMLInputElement;

  it('lists Guozhan and, with the flag on, Identity', async () => {
    const off = await create(false);
    expect(texts(group(off.el, 'modes'))).toEqual(['Guozhan']);
    TestBed.resetTestingModule();
    const on = await create(true);
    expect(texts(group(on.el, 'modes'))).toEqual(['Guozhan', 'Identity']);
    expect(on.el.querySelector('.modes')!.getAttribute('aria-labelledby')).toBeTruthy();
    expect(on.el.textContent).toContain('Mode');
  });

  it('with the flag off Identity and the Identity pack are not rendered', async () => {
    const { el } = await create(false);
    expect(el.textContent).not.toContain('Identity');
    expect(el.querySelector('.packs')).toBeNull();
  });

  it('a server offer without Identity never shows it, flag on', async () => {
    const { el } = await create(true, [{ ...GUOZHAN, packs: [GUOZHAN.packs[0]] }]);
    expect(texts(group(el, 'modes'))).toEqual(['Guozhan']);
    expect(el.textContent).not.toContain('Identity');
  });

  it('choosing Identity hides the pack choice and sets its pack', async () => {
    const { fixture, el } = await create(true);
    input(group(el, 'modes')[1]).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.modeId()).toBe('identity');
    expect(fixture.componentInstance.packId()).toBe('identity');
    expect(el.querySelector('.packs')).toBeNull();
  });

  it('choosing Guozhan shows Kingdom Wars (and the Identity pack with the flag) and resets the pack to Kingdom Wars', async () => {
    const { fixture, el } = await create(true);
    input(group(el, 'modes')[1]).click();
    fixture.detectChanges();
    input(group(el, 'modes')[0]).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.modeId()).toBe('guozhan');
    expect(fixture.componentInstance.packId()).toBe('kingdomWars');
    expect(texts(group(el, 'packs'))).toEqual(['Kingdom Wars', 'Identity']);
    expect(el.textContent).toContain('Content Pack');
    expect(group(el, 'packs').map((r) => input(r).checked)).toEqual([true, false]);
  });

  it('a disabled picker disables every radio', async () => {
    const { fixture, el } = await create(true);
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    const all = [...group(el, 'modes'), ...group(el, 'packs')];
    expect(all.length).toBe(4);
    expect(all.map((r) => input(r).disabled)).toEqual([true, true, true, true]);
  });

  it('falls back to the first offered mode and its default pack when the selected mode is not offered', async () => {
    const { fixture } = await create(true, [GUOZHAN]);
    fixture.componentRef.setInput('modeId', 'identity');
    fixture.componentRef.setInput('packId', 'identity');
    fixture.detectChanges();
    expect(fixture.componentInstance.modeId()).toBe('guozhan');
    expect(fixture.componentInstance.packId()).toBe('kingdomWars');
    expect(fixture.componentInstance.seatLimitsOf('guozhan')).toEqual({ min: 2, max: 8 });
    expect(fixture.componentInstance.seatLimitsOf('identity')).toBeNull();
  });
});
