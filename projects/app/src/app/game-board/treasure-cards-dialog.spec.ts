import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import type { CardInstance } from 'engine';
import { CardInfoDialog } from './card-info-dialog';
import { TreasureCardsDialog } from './treasure-cards-dialog';

const card = (instanceId: string, definitionId: string): CardInstance => ({ instanceId, definitionId, suit: 'heart', rank: 3 });

describe('TreasureCardsDialog', () => {
  function render(cards: CardInstance[]) {
    const live = signal(cards);
    const open = jest.fn();
    const close = jest.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { cards: live, treasure: signal('Wooden Ox') } },
        { provide: MatDialogRef, useValue: { close } },
        { provide: MatDialog, useValue: { open } },
      ],
    });
    const fixture = TestBed.createComponent(TreasureCardsDialog);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, live, open, close, el, names: () => [...el.querySelectorAll('button.card')].map((b) => b.textContent!.trim()) };
  }
  const three = [card('a', 'peach'), card('b', 'sha'), card('c', 'shan')];

  it('lists the cards by name under a title that counts them', () => {
    const { el, names } = render(three);
    expect(el.querySelector('h2')!.textContent!.trim()).toBe('Under Wooden Ox (3)');
    expect(names()).toEqual(['Peach (3 ♥)', 'Slash (3 ♥)', 'Dodge (3 ♥)']);
  });

  it('opens a card’s info window', () => {
    const { el, open } = render(three);
    (el.querySelector('button.card') as HTMLButtonElement).click();
    expect(open).toHaveBeenCalledWith(CardInfoDialog, expect.objectContaining({ data: { card: three[0], name: 'Peach' } }));
  });

  it('follows the game, and closes once nothing is left', () => {
    const { fixture, live, close, names } = render(three);
    live.set(three.slice(1));
    fixture.detectChanges();
    expect(names()).toHaveLength(2);
    expect(close).not.toHaveBeenCalled();
    live.set([]);
    fixture.detectChanges();
    expect(close).toHaveBeenCalled();
  });
});
