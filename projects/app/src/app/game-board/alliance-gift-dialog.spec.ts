import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import type { CardInstance, GameState } from 'engine';
import { AllianceGiftDialog, AllianceGiftDialogData, AllianceGiftPicks } from './alliance-gift-dialog';
import { testSeat } from './phone/phone.testing';

const marked = (instanceId: string, definitionId: string, rank: number): CardInstance => ({ instanceId, definitionId, suit: 'spade', rank, alliance: true });
const hand = [marked('m1', 'lightning-attack', 11), marked('m2', 'wine', 6), marked('m3', 'burning-camps', 4), marked('m4', 'peach', 3)];
const state = {
  seats: [testSeat('seat-0', 0), testSeat('seat-1', 1), testSeat('seat-2', 2)],
  players: [{ id: 'p1', seatId: 'seat-1', kind: 'human', name: 'Hing' }],
  zones: [{ id: 'seat-0:hand', kind: 'hand', ownerSeatId: 'seat-0', cards: [...hand, { instanceId: 'x', definitionId: 'shan', suit: 'heart', rank: 2 }] }],
} as unknown as GameState;

describe('AllianceGiftDialog', () => {
  let fixture: ComponentFixture<AllianceGiftDialog>;
  let closed: (AllianceGiftPicks | undefined)[];
  const el = () => fixture.nativeElement as HTMLElement;
  const texts = (selector: string) => [...el().querySelectorAll(selector)].map((n) => n.textContent!.trim());
  const button = (text: string) => [...el().querySelectorAll('button')].find((b) => b.textContent!.trim() === text) as HTMLButtonElement;
  const press = (target: HTMLElement) => {
    target.click();
    fixture.detectChanges();
  };
  const card = (i: number) => el().querySelectorAll<HTMLButtonElement>('.gift-card')[i];
  const player = (i: number) => el().querySelectorAll<HTMLButtonElement>('.receiver')[i];

  const open = (cardIds = ['m1', 'm2', 'm3', 'm4'], max = 3) => {
    closed = [];
    const data: AllianceGiftDialogData = { pick: { cardIds, max, receivers: [{ seatId: 'seat-1', draws: true }, { seatId: 'seat-2', draws: false }] }, state };
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: (picks?: AllianceGiftPicks) => closed.push(picks) } },
      ],
    });
    fixture = TestBed.createComponent(AllianceGiftDialog);
    fixture.detectChanges();
  };

  it('asks for the cards first: only the marked ones, by name, at least one', () => {
    open();
    expect(texts('h2')).toEqual(['Give Alliance Cards']);
    expect(el().textContent).toContain('Choose up to 3 cards to give');
    expect(el().querySelectorAll('.gift-card')).toHaveLength(4);
    expect(card(1).getAttribute('aria-label')).toBe('Wine (6 ♠)');
    expect(button('Next').disabled).toBe(true);
    press(card(0));
    expect(card(0).getAttribute('aria-pressed')).toBe('true');
    expect(button('Next').disabled).toBe(false);
  });

  it('takes no more cards than the limit, and lets one be put back', () => {
    open();
    [0, 1, 2].forEach((i) => press(card(i)));
    expect(card(3).disabled).toBe(true);
    expect(texts('.count')).toEqual(['3 of 3 selected']);
    press(card(0));
    expect(card(3).disabled).toBe(false);
  });

  it('then asks who receives them, saying what the giver draws', () => {
    open();
    press(card(0));
    press(card(2));
    press(button('Next'));
    expect(el().textContent).toContain('Choose who receives them');
    expect(texts('.receiver .receiver-name')).toEqual(['Hing', 'Seat 2']);
    expect(texts('.receiver .draws')).toEqual(['You draw 2 cards', 'You draw nothing']);
    expect(button('Give').disabled).toBe(true);
    press(player(1));
    press(button('Give'));
    expect(closed).toEqual([{ cardInstanceIds: ['m1', 'm3'], toSeatId: 'seat-2' }]);
  });

  it('goes back with the cards still picked', () => {
    open(['m1'], 1);
    press(card(0));
    press(button('Next'));
    expect(texts('.receiver .draws')[0]).toBe('You draw 1 card');
    press(button('Back'));
    expect(card(0).getAttribute('aria-pressed')).toBe('true');
    expect(button('Next').disabled).toBe(false);
  });

  it('closes with nothing on Cancel', () => {
    open();
    press(card(0));
    press(button('Cancel'));
    expect(closed).toEqual([undefined]);
  });
});
