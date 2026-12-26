import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Action, CardInstance, ContentRegistry, GameState } from 'engine';
import { buildContentRegistry } from 'content';
import { englishTranslator } from '../i18n/translator';
import { CardInfoDialog } from './card-info-dialog';
import { HandCardActions, handCardViewModels } from './hand-card-actions';

const registry: ContentRegistry = { generals: new Map(), cards: new Map([['peach', { id: 'peach', name: 'Peach', category: 'basic' as const, play: () => [] }]]) };
const peach: CardInstance = { instanceId: 'p1', definitionId: 'peach', suit: 'heart', rank: 3 };
const state = { seats: [], players: [], zones: [] } as unknown as GameState;
const eat: Action = { kind: 'PlayCardAction', seatId: 'seat-0', cardInstanceId: 'p1', targets: [] } as Action;

describe('HandCardActions', () => {
  function render(legal: Action[]) {
    const open = jest.fn();
    TestBed.configureTestingModule({ providers: [{ provide: MatDialog, useValue: { open } }] });
    const fixture = TestBed.createComponent(HandCardActions);
    fixture.componentRef.setInput('vm', handCardViewModels([peach], legal, state, registry, englishTranslator)[0]);
    fixture.componentRef.setInput('state', state);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, open };
  }

  it('plays a card with one legal action at once', () => {
    const { fixture, el } = render([eat]);
    const played: Action[] = [];
    fixture.componentInstance.played.subscribe((a) => played.push(a));
    (el.querySelector('button.play') as HTMLButtonElement).click();
    expect(played).toEqual([eat]);
  });

  it('shows only Info for a card that cannot be played, and Info opens the card window', () => {
    const { el, open } = render([]);
    expect(el.querySelector('button.play')).toBeNull();
    (el.querySelector('button.info') as HTMLButtonElement).click();
    expect(open).toHaveBeenCalledWith(CardInfoDialog, expect.objectContaining({ data: expect.objectContaining({ card: peach }) }));
  });
});

describe('HandCardActions tutorial anchors', () => {
  const state2 = { seats: [], players: [], zones: [] } as unknown as GameState;
  const at = (seatId: string): Action => ({ kind: 'PlayCardAction', seatId: 'seat-0', cardInstanceId: 'p1', targets: [{ kind: 'seat', seatId }] }) as Action;

  afterEach(() => document.querySelector('.cdk-overlay-container')?.replaceChildren());

  it('marks each target of the Play menu by its seat, so a step can spotlight the item to press', async () => {
    const fixture = TestBed.createComponent(HandCardActions);
    fixture.componentRef.setInput('vm', handCardViewModels([peach], [at('seat-1'), at('seat-3')], state2, registry, englishTranslator)[0]);
    fixture.componentRef.setInput('state', state2);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button.play') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const items = [...document.querySelectorAll('.cdk-overlay-container button[mat-menu-item]')].map((b) => b.getAttribute('data-tutorial'));
    expect(items).toEqual(['target-seat:seat-1', 'target-seat:seat-3']);
  });

  it('marks the Choose Targets item of a card played through that window, beside its other plays (Chains and its Recast)', async () => {
    const template = { kind: 'PlayCardAction', seatId: 'seat-0', cardInstanceId: 'p1', targets: [], pickTargets: { eligibleIds: ['seat-1', 'seat-3'], min: 1, max: 2 } } as unknown as Action;
    const recast = { kind: 'PlayCardAction', seatId: 'seat-0', cardInstanceId: 'p1', targets: [] } as Action;
    const fixture = TestBed.createComponent(HandCardActions);
    fixture.componentRef.setInput('vm', handCardViewModels([peach], [template, recast], state2, registry, englishTranslator)[0]);
    fixture.componentRef.setInput('state', state2);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button.play') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const items = [...document.querySelectorAll('.cdk-overlay-container button[mat-menu-item]')].map((b) => b.getAttribute('data-tutorial'));
    expect(items).toEqual(['pick-targets', null]);
  });
});

describe('HandCardActions plays of two targets', () => {
  const state2 = { seats: [], players: [], zones: [] } as unknown as GameState;
  const at = (...seatIds: string[]): Action => ({ kind: 'PlayCardAction', seatId: 'seat-0', cardInstanceId: 'p1', targets: seatIds.map((seatId) => ({ kind: 'seat', seatId })) }) as Action;
  // The real cards: a play of two targets is a pair only for a card whose targets play different parts.
  const cards = buildContentRegistry();
  const vm = (legal: Action[], definitionId = 'coerce') => handCardViewModels([{ ...peach, definitionId }], legal, state2, cards, englishTranslator)[0];

  it('are grouped by the first seat, as pairs (Coerce)', () => {
    const pairs = vm([at('seat-1', 'seat-2'), at('seat-1', 'seat-0'), at('seat-3', 'seat-2')]).pairs!;
    expect(pairs.map((g) => [g.seatId, g.seconds.length])).toEqual([
      ['seat-1', 2],
      ['seat-3', 1],
    ]);
  });

  it('are ordinary choices when the first target is the player making them', () => {
    const plays = [at('seat-0', 'seat-1'), at('seat-0', 'seat-2')];
    const view = vm(plays, 'alliance-feast');
    expect(view.pairs).toBeNull();
    expect(view.confirmTargets).toBe(true);
    expect(view.actions.map((a) => a.action)).toEqual(plays);
    expect(view.actions[0].targeting?.targets).toHaveLength(2);
  });

  it('are one choice that names both when they are fixed together (Burning Camps)', () => {
    const view = vm([at('seat-1', 'seat-2')], 'burning-camps');
    expect(view.pairs).toBeNull();
    expect(view.confirmTargets).toBe(true);
    expect(view.actions[0].targeting?.targets).toHaveLength(2);
  });
});
