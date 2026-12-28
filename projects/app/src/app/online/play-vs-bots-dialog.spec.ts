import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import type { RoomList, RoomListItem } from 'protocol';
import { ApiError } from '../auth/auth.service';
import { FEATURE_FLAGS, featureFlagsFor } from '../feature-flags';
import { PlayVsBotsDialog, PlayVsBotsDialogData } from './play-vs-bots-dialog';
import { RoomsService } from './rooms.service';
import { EXPANSION_OFFERS, LANDLORD_OFFER, MODE_OFFERS, modeLabelOf } from './testing';

describe('PlayVsBotsDialog', () => {
  const rooms = { createSolo: jest.fn(), refresh: jest.fn(), list: jest.fn(), modes: (): typeof MODE_OFFERS => MODE_OFFERS };
  const listing = (rooms: Partial<RoomListItem>[]): RoomList => ({
    seatLimits: { min: 2, max: 8 },
    modes: [],
    rooms: rooms.map((room) => ({ id: 'r', visibility: 'open', hostName: 'Ann', memberCount: 1, capacity: 4, status: 'lobby', youAreMember: false, modeId: 'guozhan', contentPackIds: ['kingdomWars'], ...room })),
  });
  const dialogRef = { close: jest.fn() };

  async function create(existingRoomId: string | null = null, identity = false) {
    const data: PlayVsBotsDialogData = { seatLimits: { min: 2, max: 8 }, existingRoomId };
    await TestBed.configureTestingModule({
      imports: [PlayVsBotsDialog],
      providers: [
        { provide: RoomsService, useValue: rooms },
        { provide: FEATURE_FLAGS, useValue: { ...featureFlagsFor(identity), identity } },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(PlayVsBotsDialog);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }


  const radios = (el: HTMLElement, group: 'modes' | 'packs') => [...el.querySelectorAll(`.${group} mat-radio-button`)];
  const click = (fixture: { detectChanges(): void }, el: HTMLElement, group: 'modes' | 'packs', label: string) => {
    (radios(el, group).find((r) => modeLabelOf(r) === label)!.querySelector('input') as HTMLInputElement).click();
    fixture.detectChanges();
  };
  const seatLabels = (el: HTMLElement) => [...el.querySelectorAll('.seats mat-button-toggle')].map((t) => t.textContent?.trim());

  beforeEach(() => {
    rooms.createSolo.mockReset();
    rooms.refresh.mockReset().mockResolvedValue(undefined);
    rooms.list.mockReset().mockReturnValue(listing([]));
    dialogRef.close.mockReset();
  });

  it('offers the seat counts the server allows, and starts a game against bots', async () => {
    rooms.createSolo.mockResolvedValue('r-solo');
    const { el, component } = await create();
    expect(el.querySelector('[mat-dialog-title]')?.textContent).toContain('Play vs Bots');
    expect([...el.querySelectorAll('.seats mat-button-toggle')].map((t) => t.textContent?.trim())).toEqual(['2', '3', '4', '5', '6', '7', '8']);
    expect(component.seatCount()).toBe(4);
    component.seatCount.set(5);
    await component.submit();
    expect(rooms.createSolo).toHaveBeenCalledWith({ seatCount: 5, rules: { firstRevealDraw: true } });
    expect(dialogRef.close).toHaveBeenCalledWith('r-solo');
  });

  it('offers Resume Game or Abandon and Start New when a game against bots is running', async () => {
    rooms.createSolo.mockResolvedValue('r-new');
    const { fixture, component, el } = await create('r-old');
    expect(el.querySelector('.in-progress')?.textContent?.trim()).toBe('You have a game against bots in progress');
    expect(el.querySelector('.seats')).toBeNull();
    (el.querySelector('button.resume') as HTMLButtonElement).click();
    expect(dialogRef.close).toHaveBeenCalledWith('r-old');
    (el.querySelector('button.abandon') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('.seats')).not.toBeNull();
    await component.submit();
    expect(rooms.createSolo).toHaveBeenCalledWith({ seatCount: 4, rules: {}, replace: true });
  });

  it("stays open with the server's message when it refuses", async () => {
    rooms.createSolo.mockRejectedValue(new ApiError('solo_exists', 'You already have a game against bots in progress', 409));
    const { fixture, component, el } = await create();
    await component.submit();
    fixture.detectChanges();
    expect(dialogRef.close).not.toHaveBeenCalled();
    expect(el.querySelector('.error')?.textContent?.trim()).toBe('You already have a game against bots in progress');
  });

  it('offers Resume Game or Abandon and Start New when Start Game finds one already running', async () => {
    rooms.createSolo.mockRejectedValueOnce(new ApiError('solo_exists', 'You already have a game against bots in progress', 409));
    rooms.list.mockReturnValue(
      listing([
        { id: 'r-open', visibility: 'open', status: 'playing', youAreMember: true },
        { id: 'r-done', visibility: 'solo', status: 'lobby', youAreMember: true },
        { id: 'r-solo', visibility: 'solo', status: 'playing', youAreMember: true },
      ])
    );
    const { fixture, component, el } = await create();
    await component.submit();
    fixture.detectChanges();
    expect(rooms.refresh).toHaveBeenCalled();
    expect(el.querySelector('.in-progress')?.textContent?.trim()).toBe('You have a game against bots in progress');
    expect(el.querySelector('.error')).toBeNull();
    (el.querySelector('button.resume') as HTMLButtonElement).click();
    expect(dialogRef.close).toHaveBeenCalledWith('r-solo');
    (el.querySelector('button.abandon') as HTMLButtonElement).click();
    fixture.detectChanges();
    rooms.createSolo.mockResolvedValue('r-new');
    await component.submit();
    expect(rooms.createSolo).toHaveBeenLastCalledWith({ seatCount: 4, rules: {}, replace: true });
    expect(dialogRef.close).toHaveBeenLastCalledWith('r-new');
  });

  it('offers only Guozhan with the flag off: no Identity mode and no pack choice', async () => {
    const { el } = await create();
    expect(radios(el, 'modes').map(modeLabelOf)).toEqual(['Guozhan']);
    expect(radios(el, 'packs')).toEqual([]);
  });

  it('sends no mode fields for Guozhan with Kingdom Wars, beside First Reveal Bonus from 5 seats', async () => {
    rooms.createSolo.mockResolvedValue('r-solo');
    const { component } = await create(null, true);
    await component.submit();
    expect(rooms.createSolo).toHaveBeenLastCalledWith({ seatCount: 4, rules: {} });
    component.seatCount.set(6);
    await component.submit();
    expect(rooms.createSolo).toHaveBeenLastCalledWith({ seatCount: 6, rules: { firstRevealDraw: true } });
  });

  it('ticking OKF under Identity sends it after the base pack', async () => {
    rooms.createSolo.mockResolvedValue('r-solo');
    const { fixture, component, el } = await create(null, true);
    click(fixture, el, 'modes', 'Identity');
    (el.querySelector('mat-checkbox.add-on input') as HTMLInputElement).click();
    fixture.detectChanges();
    await component.submit();
    expect(rooms.createSolo).toHaveBeenLastCalledWith({ seatCount: 4, modeId: 'identity', contentPackIds: ['identity', 'okf'], rules: {} });
  });

  it('with the flag on, Identity sends modeId identity and contentPackIds ["identity"] and no firstRevealDraw', async () => {
    rooms.createSolo.mockResolvedValue('r-solo');
    const { fixture, component, el } = await create(null, true);
    expect(radios(el, 'modes').map(modeLabelOf)).toEqual(['Guozhan', 'Identity']);
    click(fixture, el, 'modes', 'Identity');
    component.seatCount.set(6);
    await component.submit();
    expect(rooms.createSolo).toHaveBeenLastCalledWith({ seatCount: 6, modeId: 'identity', contentPackIds: ['identity'], rules: {} });
  });

  it('choosing Identity moves the seats to 4 to the maximum and clamps a seat count of 2; Guozhan restores 2 to the maximum', async () => {
    const { fixture, component, el } = await create(null, true);
    component.seatCount.set(2);
    fixture.detectChanges();
    click(fixture, el, 'modes', 'Identity');
    expect(seatLabels(el)).toEqual(['4', '5', '6', '7', '8']);
    expect(component.seatCount()).toBe(4);
    click(fixture, el, 'modes', 'Guozhan');
    expect(seatLabels(el)).toEqual(['2', '3', '4', '5', '6', '7', '8']);
  });

  it('lists the Mode picker above Seats', async () => {
    const { el } = await create(null, true);
    const picker = el.querySelector('app-mode-picker')!;
    const seats = el.querySelector('.seats-field')!;
    expect(picker.compareDocumentPosition(seats) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('hides the Guozhan-only rows for Identity', async () => {
    const { fixture, el } = await create(null, true);
    expect(el.querySelector('.first-reveal')).not.toBeNull();
    click(fixture, el, 'modes', 'Identity');
    expect(el.querySelector('.first-reveal')).toBeNull();
  });

  describe('Strategic Advantage', () => {
    beforeEach(() => {
      rooms.modes = () => EXPANSION_OFFERS;
      rooms.createSolo.mockResolvedValue('r-new');
    });
    afterEach(() => {
      rooms.modes = () => MODE_OFFERS;
    });

    const tick = (fixture: { detectChanges(): void }, el: HTMLElement) => {
      (el.querySelector('mat-checkbox.add-on input') as HTMLInputElement).click();
      fixture.detectChanges();
    };

    it('sends the mode and both packs when ticked under Kingdom Wars, and neither key when unticked', async () => {
      const { fixture, component, el } = await create(null, true);
      await component.submit();
      expect(rooms.createSolo).toHaveBeenLastCalledWith({ seatCount: 4, rules: {} });
      tick(fixture, el);
      await component.submit();
      expect(rooms.createSolo).toHaveBeenLastCalledWith({ seatCount: 4, modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage'], rules: {} });
    });
  });

  describe('Landlord', () => {
    afterEach(() => {
      rooms.modes = () => MODE_OFFERS;
    });

    it('shows no Landlord choice, sends no rule, and fixes the seats at 3', async () => {
      rooms.modes = () => [...MODE_OFFERS, LANDLORD_OFFER];
      rooms.createSolo.mockResolvedValue('r-new');
      const { fixture, component, el } = await create(null, true);
      click(fixture, el, 'modes', 'Landlord');
      expect(el.querySelector('.landlord-choice')).toBeNull();
      expect([...el.querySelectorAll('.seats mat-button-toggle')].map((t) => t.textContent?.trim())).toEqual(['3']);
      await component.submit();
      expect(rooms.createSolo).toHaveBeenCalledWith(expect.objectContaining({ seatCount: 3, modeId: 'landlord', rules: {} }));
    });
  });
});
