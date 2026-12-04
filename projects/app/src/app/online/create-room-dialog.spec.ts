import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ApiError } from '../auth/auth.service';
import { FEATURE_FLAGS, featureFlagsFor } from '../feature-flags';
import { CreateRoomDialog } from './create-room-dialog';
import { RoomsService } from './rooms.service';
import { MODE_OFFERS } from './testing';

describe('CreateRoomDialog', () => {
  const rooms = { create: jest.fn(), modes: () => MODE_OFFERS };
  const dialogRef = { close: jest.fn() };

  async function create(identity = false) {
    await TestBed.configureTestingModule({
      imports: [CreateRoomDialog],
      providers: [
        { provide: RoomsService, useValue: rooms },
        { provide: FEATURE_FLAGS, useValue: featureFlagsFor(identity) },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: { seatLimits: { min: 2, max: 8 }, displayName: 'Ann' } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(CreateRoomDialog);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }


  const radios = (el: HTMLElement, group: 'modes' | 'packs') => [...el.querySelectorAll(`.${group} mat-radio-button`)];
  const click = (fixture: { detectChanges(): void }, el: HTMLElement, group: 'modes' | 'packs', label: string) => {
    (radios(el, group).find((r) => r.textContent!.trim() === label)!.querySelector('input') as HTMLInputElement).click();
    fixture.detectChanges();
  };
  const seatLabels = (el: HTMLElement) => [...el.querySelectorAll('.seats mat-button-toggle')].map((t) => t.textContent?.trim());

  beforeEach(() => {
    rooms.create.mockReset();
    dialogRef.close.mockReset();
  });

  it('offers the seat counts the server allows, starting at 4', async () => {
    const { el, component } = await create();
    expect(el.querySelector('[mat-dialog-title]')?.textContent).toContain('Create Room');
    expect([...el.querySelectorAll('.seats mat-button-toggle')].map((t) => t.textContent?.trim())).toEqual(['2', '3', '4', '5', '6', '7', '8']);
    expect(component.seatCount()).toBe(4);
  });

  it('always shows First Reveal Bonus, disabled: unchecked below 5 seats, checked from 5', async () => {
    const { fixture, component, el } = await create();
    const box = () => el.querySelector('.first-reveal input') as HTMLInputElement;
    expect(el.querySelector('.first-reveal')?.textContent).toContain('First Reveal Bonus');
    expect([box().checked, box().disabled]).toEqual([false, true]);
    component.seatCount.set(5);
    fixture.detectChanges();
    expect([box().checked, box().disabled]).toEqual([true, true]);
  });

  it('creates the room and closes with its id', async () => {
    rooms.create.mockResolvedValue('r-new');
    const { component } = await create();
    component.seatCount.set(6);
    await component.submit();
    expect(rooms.create).toHaveBeenCalledWith({ seatCount: 6, rules: { firstRevealDraw: true }, displayName: 'Ann' });
    expect(dialogRef.close).toHaveBeenCalledWith('r-new');
  });

  it('sends no rules below 5 seats', async () => {
    rooms.create.mockResolvedValue('r-new');
    const { component } = await create();
    await component.submit();
    expect(rooms.create).toHaveBeenCalledWith({ seatCount: 4, rules: {}, displayName: 'Ann' });
  });

  it("stays open with the server's message on failure", async () => {
    rooms.create.mockRejectedValue(new ApiError('already_in_room', "You're already in another room. Leave it first", 409));
    const { fixture, component, el } = await create();
    await component.submit();
    fixture.detectChanges();
    expect(dialogRef.close).not.toHaveBeenCalled();
    expect(el.querySelector('.error')?.textContent).toContain("You're already in another room. Leave it first");
  });

  it('offers only Guozhan with the flag off: no Identity mode and no pack choice', async () => {
    const { el } = await create(false);
    expect(radios(el, 'modes').map((r) => r.textContent!.trim())).toEqual(['Guozhan']);
    expect(radios(el, 'packs')).toEqual([]);
  });

  it('with the flag on offers Guozhan and Identity, and Guozhan\'s packs, Kingdom Wars chosen', async () => {
    const { el } = await create(true);
    expect(radios(el, 'modes').map((r) => r.textContent!.trim())).toEqual(['Guozhan', 'Identity']);
    expect(radios(el, 'packs').map((r) => r.textContent!.trim())).toEqual(['Kingdom Wars', 'Identity']);
  });

  it('sends no mode fields for Guozhan with Kingdom Wars, beside First Reveal Bonus from 5 seats', async () => {
    rooms.create.mockResolvedValue('r-new');
    const { component } = await create(true);
    await component.submit();
    expect(rooms.create).toHaveBeenLastCalledWith({ seatCount: 4, rules: {}, displayName: 'Ann' });
    component.seatCount.set(6);
    await component.submit();
    expect(rooms.create).toHaveBeenLastCalledWith({ seatCount: 6, rules: { firstRevealDraw: true }, displayName: 'Ann' });
  });

  it('sends the Identity pack of Guozhan as a content pack', async () => {
    rooms.create.mockResolvedValue('r-new');
    const { fixture, component, el } = await create(true);
    click(fixture, el, 'packs', 'Identity');
    await component.submit();
    expect(rooms.create).toHaveBeenLastCalledWith({ seatCount: 4, modeId: 'guozhan', contentPackIds: ['identity'], rules: {}, displayName: 'Ann' });
  });

  it('with the flag on, Identity sends modeId identity and contentPackIds ["identity"] and no firstRevealDraw', async () => {
    rooms.create.mockResolvedValue('r-new');
    const { fixture, component, el } = await create(true);
    click(fixture, el, 'modes', 'Identity');
    component.seatCount.set(6);
    await component.submit();
    expect(rooms.create).toHaveBeenLastCalledWith({ seatCount: 6, modeId: 'identity', contentPackIds: ['identity'], rules: {}, displayName: 'Ann' });
  });

  it('choosing Identity moves the seats to 4 to the maximum and clamps a seat count of 2; Guozhan restores 2 to the maximum', async () => {
    const { fixture, component, el } = await create(true);
    component.seatCount.set(2);
    fixture.detectChanges();
    click(fixture, el, 'modes', 'Identity');
    expect(seatLabels(el)).toEqual(['4', '5', '6', '7', '8']);
    expect(component.seatCount()).toBe(4);
    click(fixture, el, 'modes', 'Guozhan');
    expect(seatLabels(el)).toEqual(['2', '3', '4', '5', '6', '7', '8']);
  });

  it('hides the Guozhan-only rows for Identity', async () => {
    const { fixture, el } = await create(true);
    expect(el.querySelector('.generals-dealt')).not.toBeNull();
    expect(el.querySelector('.first-reveal')).not.toBeNull();
    click(fixture, el, 'modes', 'Identity');
    expect(el.querySelector('.generals-dealt')).toBeNull();
    expect(el.querySelector('.first-reveal')).toBeNull();
  });
});
