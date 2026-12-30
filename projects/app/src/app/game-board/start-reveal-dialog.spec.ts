import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { generalSkinUrl } from 'content';
import { StartRevealDialog, StartRevealDialogData } from './start-reveal-dialog';

function render(lord?: StartRevealDialogData['lord']) {
  const close = jest.fn();
  const data: StartRevealDialogData = {
    options: [
      { slot: 'main', slotLabel: 'Main General', name: 'Cao Cao', generalId: 'cao-cao' },
      { slot: 'deputy', slotLabel: 'Deputy General', name: 'Sima Yi', generalId: 'sima-yi' },
    ],
    ...(lord ? { lord } : {}),
  };
  TestBed.configureTestingModule({ providers: [{ provide: MAT_DIALOG_DATA, useValue: data }, { provide: MatDialogRef, useValue: { close } }] });
  const fixture = TestBed.createComponent(StartRevealDialog);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, close };
}

describe('StartRevealDialog', () => {
  it('shows each hidden General’s art with name and role on the right; tap toggles selection', () => {
    const { el, fixture } = render();
    const art = [...el.querySelectorAll('.general img')].map((i) => i.getAttribute('src'));
    expect(art).toEqual([generalSkinUrl('cao-cao'), generalSkinUrl('sima-yi')]);
    expect(el.querySelectorAll('mat-icon')).toHaveLength(0);
    const main = el.querySelector('.general[data-slot="main"]')!;
    expect(main.querySelector('.name')!.textContent).toBe('Cao Cao');
    expect(main.querySelector('.slot')!.textContent).toBe('Main General');
    (main as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(main.classList.contains('checked')).toBe(true);
  });

  it('closes with the ticked slots, Main first', () => {
    const { fixture, el, close } = render();
    (el.querySelector('.general[data-slot="deputy"]') as HTMLButtonElement).click();
    (el.querySelector('.general[data-slot="main"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (el.querySelector('button.confirm') as HTMLButtonElement).click();
    expect(close).toHaveBeenCalledWith(['main', 'deputy']);
  });
});

describe('StartRevealDialog: Reveal as Lord', () => {
  const lord = { generalId: 'kingdomWars:lord-liu-bei', name: 'Lord Liu Bei' };
  const tile = (el: HTMLElement, slot: string) => el.querySelector(`.general[data-slot="${slot}"]`) as HTMLButtonElement;
  const slots = (el: HTMLElement) => [...el.querySelectorAll('.general')].map((b) => b.getAttribute('data-slot'));

  it('is absent when it is not offered', () => expect(slots(render().el)).toEqual(['main', 'deputy']));

  it('stands after the Main General, with the Lord’s picture and what it means', () => {
    const { el } = render(lord);
    expect(slots(el)).toEqual(['main', 'lord', 'deputy']);
    expect(tile(el, 'lord').querySelector('img')!.getAttribute('src')).toBe(generalSkinUrl(lord.generalId));
    expect(tile(el, 'lord').querySelector('.name')!.textContent).toBe('Reveal as Lord');
    expect(tile(el, 'lord').querySelector('.slot')!.textContent).toBe('He becomes Lord Liu Bei. You can do this only on your first turn.');
  });

  it('is ticked instead of the plain Main General, never with him', () => {
    const { el, fixture } = render(lord);
    const pressed = () => ['main', 'lord'].filter((slot) => tile(el, slot).getAttribute('aria-pressed') === 'true');
    for (const [slot, now] of [['main', ['main']], ['lord', ['lord']], ['main', ['main']], ['main', []]] as const) {
      tile(el, slot).click();
      fixture.detectChanges();
      expect(pressed()).toEqual(now);
    }
  });

  it('closes with the Lord, and the Deputy when that is ticked too', () => {
    const { el, fixture, close } = render(lord);
    tile(el, 'deputy').click();
    tile(el, 'lord').click();
    fixture.detectChanges();
    (el.querySelector('button.confirm') as HTMLButtonElement).click();
    expect(close).toHaveBeenCalledWith(['lord', 'deputy']);
  });
});

describe('StartRevealDialog tutorial anchors', () => {
  it('marks the whole window, which a step with several clicks spotlights as one', () => {
    const { el } = render();
    expect(el.getAttribute('data-tutorial')).toBe('reveal-dialog');
    // A block, so the host has a box the spotlight can cut a hole around.
    expect(el.style.display).toBe('block');
  });

  it('marks each General slot and the confirm button', () => {
    const { el } = render();
    const marked = [...el.querySelectorAll('[data-tutorial]')].map((e) => [e.tagName.toLowerCase(), e.getAttribute('data-tutorial')]);
    expect(marked).toEqual([
      ['button', 'reveal-slot:main'],
      ['button', 'reveal-slot:deputy'],
      ['button', 'reveal-confirm'],
    ]);
  });
});

