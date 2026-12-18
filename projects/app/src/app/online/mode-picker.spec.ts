import { TestBed } from '@angular/core/testing';
import type { ModeOffer } from 'protocol';
import { FEATURE_FLAGS, featureFlagsFor } from '../feature-flags';
import { ModePicker } from './mode-picker';
import { LANDLORD_OFFER, modeLabelOf } from './testing';

const GUOZHAN: ModeOffer = {
  id: 'guozhan',
  style: 'dual',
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
  style: 'single',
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
  const texts = (radios: Element[]) => radios.map(modeLabelOf);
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

  it('choosing Guozhan resets the pack to Kingdom Wars, and no pack is ever a choice', async () => {
    const { fixture, el } = await create(true);
    input(group(el, 'modes')[1]).click();
    fixture.detectChanges();
    input(group(el, 'modes')[0]).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.modeId()).toBe('guozhan');
    expect(fixture.componentInstance.packId()).toBe('kingdomWars');
    expect(el.querySelector('.packs')).toBeNull();
    expect(el.textContent).not.toContain('Content Pack');
  });

  it('a disabled picker disables every radio', async () => {
    const { fixture, el } = await create(true);
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    const all = group(el, 'modes');
    expect(all.length).toBe(2);
    expect(all.map((r) => input(r).disabled)).toEqual([true, true]);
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

  it('with keepCurrent a mode the server no longer offers stays what the picker shows, as a radio that cannot be chosen', async () => {
    const { fixture, el } = await create(true, [GUOZHAN]);
    fixture.componentRef.setInput('keepCurrent', true);
    fixture.componentRef.setInput('modeId', 'identity');
    fixture.componentRef.setInput('packId', 'identity');
    fixture.detectChanges();
    expect([fixture.componentInstance.modeId(), fixture.componentInstance.packId()]).toEqual(['identity', 'identity']);
    const radios = group(el, 'modes');
    expect(texts(radios)).toEqual(['Guozhan', 'Identity']);
    expect(radios.map((r) => input(r).checked)).toEqual([false, true]);
    expect(radios.map((r) => input(r).disabled)).toEqual([false, true]);
  });

  it('reports a pick as one change, a mode with its pack, and never reports the fallback', async () => {
    const { fixture, el } = await create(true);
    const picks: { modeId: string; packId: string }[] = [];
    fixture.componentInstance.picked.subscribe((pick) => picks.push(pick));
    input(group(el, 'modes')[1]).click();
    fixture.detectChanges();
    expect(picks).toEqual([{ modeId: 'identity', packId: 'identity' }]);
    input(group(el, 'modes')[0]).click();
    fixture.detectChanges();
    expect(picks.slice(1)).toEqual([{ modeId: 'guozhan', packId: 'kingdomWars' }]);
    // A choice the server stopped offering falls back without a report.
    fixture.componentRef.setInput('offers', [GUOZHAN]);
    fixture.componentInstance.modeId.set('identity');
    fixture.detectChanges();
    expect(fixture.componentInstance.modeId()).toBe('guozhan');
    expect(picks).toHaveLength(2);
  });

  it('keeps the parent\'s valid choice when the offers arrive late, and renders nothing until they do', async () => {
    const { fixture, el } = await create(true, []);
    fixture.componentRef.setInput('modeId', 'identity');
    fixture.componentRef.setInput('packId', 'identity');
    fixture.detectChanges();
    expect(el.querySelector('.picker')).toBeNull();
    expect([fixture.componentInstance.modeId(), fixture.componentInstance.packId()]).toEqual(['identity', 'identity']);
    fixture.componentRef.setInput('offers', [GUOZHAN, IDENTITY]);
    fixture.detectChanges();
    expect([fixture.componentInstance.modeId(), fixture.componentInstance.packId()]).toEqual(['identity', 'identity']);
    expect(texts(group(el, 'modes'))).toEqual(['Guozhan', 'Identity']);
  });

  it('resets only the pack to the mode\'s default when the mode stays offered but its pack is not allowed', async () => {
    const { fixture } = await create(false, [GUOZHAN, IDENTITY]);
    fixture.componentRef.setInput('modeId', 'guozhan');
    fixture.componentRef.setInput('packId', 'identity');
    fixture.detectChanges();
    expect([fixture.componentInstance.modeId(), fixture.componentInstance.packId()]).toEqual(['guozhan', 'kingdomWars']);
  });

  it('with the production flags and the Identity flag off offers only Guozhan and Kingdom Wars, even when the server offers more', async () => {
    await TestBed.configureTestingModule({ imports: [ModePicker], providers: [{ provide: FEATURE_FLAGS, useValue: { ...featureFlagsFor(false), identity: false } }] }).compileComponents();
    const fixture = TestBed.createComponent(ModePicker);
    fixture.componentRef.setInput('offers', [GUOZHAN, IDENTITY]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(texts(group(el, 'modes'))).toEqual(['Guozhan']);
    expect(group(el, 'packs')).toEqual([]);
    expect(el.innerHTML).not.toContain('Identity');
  });
});

describe('ModePicker add-on packs', () => {
  const IDENTITY_OKF: ModeOffer = { ...IDENTITY, packs: [{ id: 'identity', developmentOnly: true }, { id: 'okf', developmentOnly: true, addOn: true }] };
  const create = async (offers: ModeOffer[] = [GUOZHAN, IDENTITY_OKF]) => {
    await TestBed.configureTestingModule({
      imports: [ModePicker],
      providers: [{ provide: FEATURE_FLAGS, useValue: { ...featureFlagsFor(false), identity: true } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(ModePicker);
    fixture.componentRef.setInput('offers', offers);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };
  const modeRadio = (el: HTMLElement, index: number) => el.querySelectorAll('mat-radio-group.modes input')[index] as HTMLInputElement;
  const boxes = (el: HTMLElement) => [...el.querySelectorAll('mat-checkbox.add-on')];
  const boxInput = (box: Element) => box.querySelector('input') as HTMLInputElement;

  it('shows an OKF checkbox for Identity only, and never lists the add-on as a mode', async () => {
    const { fixture, el } = await create();
    expect(boxes(el)).toHaveLength(0);
    modeRadio(el, 1).click();
    fixture.detectChanges();
    expect(boxes(el).map((box) => box.textContent!.trim())).toEqual(['OKF']);
    expect([...el.querySelectorAll('mat-radio-group.modes mat-radio-button')].map(modeLabelOf)).toEqual(['Guozhan', 'Identity']);
  });

  it('ticking the box sets addOnPackIds and reports it, and unticking clears it', async () => {
    const { fixture, el } = await create();
    const reported: string[][] = [];
    fixture.componentInstance.addOnsPicked.subscribe((ids) => reported.push(ids));
    modeRadio(el, 1).click();
    fixture.detectChanges();
    boxInput(boxes(el)[0]).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.addOnPackIds()).toEqual(['okf']);
    boxInput(boxes(el)[0]).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.addOnPackIds()).toEqual([]);
    expect(reported).toEqual([['okf'], []]);
  });

  it('choosing another mode clears the ticked add-ons', async () => {
    const { fixture, el } = await create();
    modeRadio(el, 1).click();
    fixture.detectChanges();
    boxInput(boxes(el)[0]).click();
    fixture.detectChanges();
    modeRadio(el, 0).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.addOnPackIds()).toEqual([]);
  });

  it('shows no checkbox when the server does not offer the add-on, and drops a stale one', async () => {
    const { fixture, el } = await create([GUOZHAN, IDENTITY]);
    fixture.componentRef.setInput('modeId', 'identity');
    fixture.componentInstance.addOnPackIds.set(['okf']);
    fixture.detectChanges();
    expect(boxes(el)).toHaveLength(0);
    expect(fixture.componentInstance.addOnPackIds()).toEqual([]);
  });
});

describe('ModePicker style badges', () => {
  const GOD_IDENTITY: ModeOffer = { ...IDENTITY, packs: [{ id: 'identity', developmentOnly: true }, { id: 'okf', developmentOnly: true, addOn: true }, { id: 'god', developmentOnly: true, addOn: true }] };
  const create = async (offers: ModeOffer[]) => {
    await TestBed.configureTestingModule({
      imports: [ModePicker],
      providers: [{ provide: FEATURE_FLAGS, useValue: { ...featureFlagsFor(false), identity: true } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(ModePicker);
    fixture.componentRef.setInput('offers', offers);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };
  const badges = (el: HTMLElement) => [...el.querySelectorAll('mat-radio-group.modes app-mode-style-badge')].map((b) => b.textContent!.replace(/\s+/g, ' ').trim());
  const boxes = (el: HTMLElement) => [...el.querySelectorAll('mat-checkbox.add-on')].map((box) => box.textContent!.trim());

  it('badges each mode with the style the server offers, with no legend', async () => {
    const { el } = await create([GUOZHAN, IDENTITY]);
    expect(badges(el)).toEqual(['groupDual General', 'personSingle General']);
    expect(el.querySelector('app-mode-style-legend')).toBeNull();
  });

  it('offers God Generals beside OKF under Identity only, and drops a ticked one when the mode changes', async () => {
    const { fixture, el } = await create([GUOZHAN, GOD_IDENTITY]);
    const radio = (i: number) => el.querySelectorAll('mat-radio-group.modes input')[i] as HTMLInputElement;
    radio(1).click();
    fixture.detectChanges();
    expect(boxes(el)).toEqual(['OKF', 'God Generals']);
    expect(el.querySelector('.boxes')!.previousElementSibling!.textContent!.trim()).toBe('Expansion');
    (el.querySelectorAll('mat-checkbox.add-on')[1].querySelector('input') as HTMLInputElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.addOnPackIds()).toEqual(['god']);
    radio(0).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.addOnPackIds()).toEqual([]);
    expect(boxes(el)).toEqual([]);
  });

  it('shows no God Generals box when the server does not offer the pack', async () => {
    const { fixture, el } = await create([GUOZHAN, IDENTITY]);
    (el.querySelectorAll('mat-radio-group.modes input')[1] as HTMLInputElement).click();
    fixture.detectChanges();
    expect(boxes(el)).toEqual([]);
  });

  describe('Landlord choice', () => {
    const choices = (el: HTMLElement) => [...el.querySelectorAll('.landlord-choice mat-radio-button')];
    const group = (el: HTMLElement, name: string) => [...el.querySelectorAll(`mat-radio-group.${name} mat-radio-button`)];
    const input = (radio: Element) => radio.querySelector('input') as HTMLInputElement;

    it('shows Landlord with Host (checked) and Random for the Landlord mode, and hides it for Identity', async () => {
      const { fixture, el } = await create([GUOZHAN, IDENTITY, LANDLORD_OFFER]);
      expect(choices(el)).toEqual([]);
      input(group(el, 'modes')[2]).click();
      fixture.detectChanges();
      expect(el.textContent).toContain('Landlord');
      expect(choices(el).map(modeLabelOf)).toEqual(['Host', 'Random']);
      expect(choices(el).map((r) => input(r).checked)).toEqual([true, false]);
      input(group(el, 'modes')[1]).click();
      fixture.detectChanges();
      expect(choices(el)).toEqual([]);
    });

    it('labels the host "You" for a solo room', async () => {
      const { fixture, el } = await create([GUOZHAN, LANDLORD_OFFER]);
      fixture.componentRef.setInput('soloHost', true);
      fixture.componentInstance.modeId.set('landlord');
      fixture.detectChanges();
      expect(choices(el).map(modeLabelOf)).toEqual(['You', 'Random']);
    });

    it('reports the pick with the choice, and a change of the choice on its own', async () => {
      const { fixture, el } = await create([GUOZHAN, LANDLORD_OFFER]);
      const picks: unknown[] = [];
      const choicesMade: unknown[] = [];
      fixture.componentInstance.picked.subscribe((pick) => picks.push(pick));
      fixture.componentInstance.landlordPicked.subscribe((choice) => choicesMade.push(choice));
      input(group(el, 'modes')[1]).click();
      fixture.detectChanges();
      input(choices(el)[1]).click();
      fixture.detectChanges();
      expect(fixture.componentInstance.landlord()).toBe('random');
      expect(picks).toEqual([{ modeId: 'landlord', packId: 'identity', landlord: 'host' }]);
      expect(choicesMade).toEqual(['random']);
    });
  });
});
