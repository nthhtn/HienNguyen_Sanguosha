import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Action, CardInstance } from 'engine';
import { ArrangeDescription } from './ability-description';
import { ArrangeDialog, ArrangeDialogData } from './arrange-dialog';

const cards: CardInstance[] = [
  { instanceId: 't1', definitionId: 'peach', suit: 'heart', rank: 3 },
  { instanceId: 't2', definitionId: 'duel', suit: 'spade', rank: 1 },
  { instanceId: 't3', definitionId: 'sha', suit: 'club', rank: 7 },
];
const template: Extract<Action, { kind: 'ArrangeCardsAction' }> = { kind: 'ArrangeCardsAction', seatId: 'seat-0', arrangementId: 'arr', top: [], bottom: [] };

function render(topOnly = false, taking?: ArrangeDescription) {
  const close = jest.fn();
  const arrangedChanged = jest.fn();
  const data: ArrangeDialogData = { description: taking ?? { title: 'Astrology', prompt: 'Put each card…', cards, template, ...(topOnly ? { topOnly: true } : {}) }, arrangedChanged };
  TestBed.configureTestingModule({ providers: [{ provide: MAT_DIALOG_DATA, useValue: data }, { provide: MatDialogRef, useValue: { close } }] });
  const fixture = TestBed.createComponent(ArrangeDialog);
  // In the page, so a button can have the focus.
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const click = (selector: string) => {
    (el.querySelector(selector) as HTMLButtonElement).click();
    fixture.detectChanges();
  };
  return { el, close, arrangedChanged, click };
}

describe('ArrangeDialog', () => {
  it('has a View Board button to minimize it', () => {
    const { el } = render();
    expect(el.querySelector('app-minimize-button')).not.toBeNull();
  });

  it('starts with every card on top, in order', () => {
    const { el, close, click, arrangedChanged } = render();
    expect([...el.querySelectorAll('.item')].map((i) => i.getAttribute('data-card-id'))).toEqual(['t1', 't2', 't3']);
    expect(arrangedChanged).toHaveBeenLastCalledWith({ ...template, top: ['t1', 't2', 't3'], bottom: [] });
    click('button.confirm');
    expect(close).toHaveBeenCalledWith({ ...template, top: ['t1', 't2', 't3'], bottom: [] });
  });

  it('sends a card to the bottom, and moves cards along the row', () => {
    const { close, click, arrangedChanged } = render();
    click('[data-card-id="t2"] button.bottom');
    click('[data-card-id="t3"] button.left');
    expect(arrangedChanged).toHaveBeenLastCalledWith({ ...template, top: ['t1', 't3'], bottom: ['t2'] });
    click('button.confirm');
    expect(close).toHaveBeenCalledWith({ ...template, top: ['t1', 't3'], bottom: ['t2'] });
  });

  it('offers no bottom for a top-only arrangement, only the order', () => {
    const { el, close, click } = render(true);
    expect(el.querySelector('button.bottom')).toBeNull();
    click('[data-card-id="t3"] button.left');
    click('[data-card-id="t3"] button.left');
    click('button.confirm');
    expect(close).toHaveBeenCalledWith({ ...template, top: ['t3', 't1', 't2'], bottom: [] });
  });
});

describe('ArrangeDialog for an arrangement that takes cards', () => {
  const four: CardInstance[] = [...cards, { instanceId: 't4', definitionId: 'shan', suit: 'diamond', rank: 2 }];
  const taking = { ...template, taken: [] };
  const open = (shown = four, take = 2) => render(false, { title: 'Quiet Respect', prompt: 'Take 2 cards…', cards: shown, template: taking, take });
  const rows = (el: HTMLElement) => [...el.querySelectorAll('section.group')].map((g) => [g.querySelector('h3')!.textContent!.trim(), [...g.querySelectorAll('.item')].map((i) => i.getAttribute('data-card-id'))]);

  it('has a Take row with the first cards and a Bottom row with the rest', () => {
    const { el, arrangedChanged } = open();
    expect(rows(el)).toEqual([['Take', ['t1', 't2']], ['Bottom', ['t3', 't4']]]);
    expect(arrangedChanged).toHaveBeenLastCalledWith({ ...taking, top: [], taken: ['t1', 't2'], bottom: ['t3', 't4'] });
    expect(el.querySelector('button.top')).toBeNull();
  });

  it('taking a card puts the one taken longest ago back, so 2 are always taken', () => {
    const { el, click, close } = open();
    click('[data-card-id="t3"] button.take');
    expect(rows(el)).toEqual([['Take', ['t2', 't3']], ['Bottom', ['t1', 't4']]]);
    click('[data-card-id="t4"] button.take');
    expect(rows(el)).toEqual([['Take', ['t3', 't4']], ['Bottom', ['t1', 't2']]]);
    click('button.confirm');
    expect(close).toHaveBeenCalledWith({ ...taking, top: [], taken: ['t3', 't4'], bottom: ['t1', 't2'] });
  });

  it('after Take, the focus goes to the Take button of the card now in that place', () => {
    const { el, click } = open();
    for (const [taken, now] of [['t4', 't1'], ['t3', 't2']]) {
      (el.querySelector(`[data-card-id="${taken}"] button.take`) as HTMLButtonElement).focus();
      click(`[data-card-id="${taken}"] button.take`);
      expect(document.activeElement).toBe(el.querySelector(`[data-card-id="${now}"] button.take`));
    }
  });

  it('orders only the cards for the bottom', () => {
    const { el, click, arrangedChanged } = open();
    expect(el.querySelector('[data-card-id="t1"] .move')).toBeNull();
    expect((el.querySelector('[data-card-id="t3"] button.left') as HTMLButtonElement).disabled).toBe(true);
    click('[data-card-id="t4"] button.left');
    expect(arrangedChanged).toHaveBeenLastCalledWith({ ...taking, top: [], taken: ['t1', 't2'], bottom: ['t4', 't3'] });
  });

  it('with no card left over there is only the Take row', () => {
    const { el } = open(four.slice(0, 2));
    expect(rows(el)).toEqual([['Take', ['t1', 't2']]]);
  });
});
