import { TestBed, ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatTooltip } from '@angular/material/tooltip';
import { Action, CardInstance, ContentRegistry, GameState } from 'engine';
import { HandView, handStep, overlapWidth, rowStep } from './hand-view';

const hand: CardInstance[] = [
  { instanceId: 'c-sha', definitionId: 'sha', suit: 'spade', rank: 7 },
  { instanceId: 'c-bow', definitionId: 'crossbow', suit: 'diamond', rank: 1 },
  { instanceId: 'c-peach', definitionId: 'peach', suit: 'heart', rank: 12 },
];

function state(): GameState {
  return {
    seats: [], players: [], log: [], pendingResponse: null, result: null, generalSelection: null,
    turn: { turnNumber: 1, ownerSeatId: 'seat-0', extraTurnStack: [] }, phase: 'Play',
    zones: [{ id: 'seat-0:hand', kind: 'hand', ownerSeatId: 'seat-0', cards: hand }],
    rng: { seed: 1, counter: 0 },
  };
}

const registry: ContentRegistry = {
  generals: new Map(),
  cards: new Map(
    [['sha', 'Slash'], ['crossbow', 'Crossbow'], ['peach', 'Peach']].map(([id, name]) => [
      id,
      { id, name, category: 'basic' as const, play: () => [] },
    ])
  ),
};

const shaAtSeat1: Action = { kind: 'PlayCardAction', seatId: 'seat-0', cardInstanceId: 'c-sha', targets: [{ kind: 'seat', seatId: 'seat-1' }] };
const shaAtSeat2: Action = { kind: 'PlayCardAction', seatId: 'seat-0', cardInstanceId: 'c-sha', targets: [{ kind: 'seat', seatId: 'seat-2' }] };
const equipBow: Action = { kind: 'PlayCardAction', seatId: 'seat-0', cardInstanceId: 'c-bow', targets: [] };
const endPhase: Action = { kind: 'EndPhaseAction', seatId: 'seat-0' };

describe('HandView', () => {
  let fixture: ComponentFixture<HandView>;
  let el: HTMLElement;
  let played: Action[];

  const card = (instanceId: string) => el.querySelector(`[data-card-id="${instanceId}"]`) as HTMLElement;
  const playButton = (instanceId: string) => card(instanceId).querySelector('button.play') as HTMLButtonElement;
  const infoButton = (instanceId: string) => card(instanceId).querySelector('button.info') as HTMLButtonElement;
  const overlay = () => document.querySelector('.cdk-overlay-container') as HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(HandView);
    fixture.componentRef.setInput('cards', hand);
    fixture.componentRef.setInput('actions', [shaAtSeat1, shaAtSeat2, equipBow, endPhase]);
    fixture.componentRef.setInput('state', state());
    fixture.componentRef.setInput('registry', registry);
    played = [];
    fixture.componentInstance.played.subscribe((a) => played.push(a));
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => overlay()?.replaceChildren());


  describe('on the phone board (overlap)', () => {
    let picks: (string | null)[];
    beforeEach(() => {
      fixture.componentRef.setInput('fit', 'overlap');
      picks = [];
      fixture.componentInstance.picked.subscribe((id) => picks.push(id));
      fixture.detectChanges();
    });

    it('shows no buttons on the cards', () => {
      expect(el.querySelector('.overlay')).toBeNull();
      expect(el.querySelector('button.play')).toBeNull();
    });

    it('picks a card on a tap, and puts the picked card back on another tap', () => {
      card(hand[0].instanceId).click();
      expect(picks).toEqual([hand[0].instanceId]);
      fixture.componentRef.setInput('pickedId', hand[0].instanceId);
      fixture.detectChanges();
      expect(card(hand[0].instanceId).classList).toContain('picked');
      card(hand[0].instanceId).click();
      expect(picks).toEqual([hand[0].instanceId, null]);
      expect(played).toEqual([]);
    });

    it('picks another card instead of the picked one', () => {
      fixture.componentRef.setInput('pickedId', hand[0].instanceId);
      fixture.detectChanges();
      card(hand[1].instanceId).click();
      expect(picks).toEqual([hand[1].instanceId]);
    });
  });

  describe('with cards under a Treasure', () => {
    const under: CardInstance[] = [{ instanceId: 'u-duel', definitionId: 'duel', suit: 'spade', rank: 1 }];
    const playUnder: Action = { kind: 'PlayCardAction', seatId: 'seat-0', cardInstanceId: 'u-duel', targets: [] };
    const showUnder = () => {
      fixture.componentRef.setInput('cards', hand.slice(0, 2));
      fixture.componentRef.setInput('underCards', under);
      fixture.componentRef.setInput('underLabel', 'Under Wooden Ox (1)');
      fixture.detectChanges();
    };
    // The row's children in order: a card by its id, the divider by its text.
    const row = () => [...el.querySelector('.hand-row')!.children].map((c) => c.getAttribute('data-card-id') ?? c.textContent!.trim());

    it('puts them after the hand, behind a divider that names the Treasure', () => {
      expect(el.querySelector('.under-divider')).toBeNull();
      showUnder();
      expect(row()).toEqual(['c-sha', 'c-bow', 'Under Wooden Ox (1)', 'u-duel']);
    });

    it('offers Play on one only when the engine does', () => {
      showUnder();
      expect(playButton('u-duel')).toBeNull();
      fixture.componentRef.setInput('actions', [playUnder]);
      fixture.detectChanges();
      playButton('u-duel').click();
      expect(played).toEqual([playUnder]);
    });

    it('shows them with an empty hand, without saying there are no cards', () => {
      showUnder();
      fixture.componentRef.setInput('cards', []);
      fixture.detectChanges();
      expect(row()).toEqual(['Under Wooden Ox (1)', 'u-duel']);
      expect(el.querySelector('.empty')).toBeNull();
    });

    it('overlaps every card but the first of each group, so none covers the divider', () => {
      fixture.componentRef.setInput('fit', 'overlap');
      showUnder();
      expect(['c-sha', 'c-bow', 'u-duel'].map((id) => card(id).style.marginLeft !== '')).toEqual([false, true, false]);
    });

    it('counts all cards of the row, and the divider, in how far they overlap', () => {
      expect(rowStep(500, 4, 0, 70, 8)).toEqual(handStep(500, 4, 70, 8));
      // 6 hand cards, the divider (36), 3 more: two groups of whole first cards and 7 steps fill 500 px exactly.
      const { step } = rowStep(500, 6, 3, 70, 8);
      expect(70 + 5 * step + 36 + 70 + 2 * step).toBeCloseTo(500);
      const alone = rowStep(300, 0, 5, 70, 8);
      expect(36 + 70 + 4 * alone.step).toBeCloseTo(300);
    });
  });

  it("leaves Space to the Play and Info buttons on tablets and computers", () => {
    card(hand[0].instanceId).focus();
    const event = new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true });
    playButton(hand[0].instanceId).dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('emits no pick on a tap on tablets and computers', () => {
    const picks: (string | null)[] = [];
    fixture.componentInstance.picked.subscribe((id) => picks.push(id));
    card(hand[0].instanceId).click();
    expect(picks).toEqual([]);
    expect(el.querySelector('.overlay')).not.toBeNull();
  });

  it('renders every hand card in one row, each with Play and Info buttons', () => {
    const row = el.querySelector('.hand-row')!;
    expect(row.querySelectorAll('.hand-card')).toHaveLength(3);
    for (const c of hand) {
      if (playButton(c.instanceId)) expect(playButton(c.instanceId).textContent).toContain('Play');
      expect(infoButton(c.instanceId).textContent).toContain('Info');
    }
  });

  it('keeps the row as it was unless asked to overlap: no card offsets', () => {
    const row = el.querySelector('.hand-row')!;
    expect(row.classList).not.toContain('overlap');
    for (const card of row.querySelectorAll<HTMLElement>('.hand-card')) expect(card.style.marginLeft).toBe('');
  });

  it('shows each hand card’s name and suit and number on the card itself', () => {
    const bow = el.querySelector('[data-card-id="c-bow"]')!;
    expect(bow.querySelector('.name')!.textContent).toBe('Crossbow');
    expect(bow.querySelector('.face')!.textContent).toBe('A ♦');
    expect(bow.textContent).not.toContain('attack as much as desired');
  });

  it('plays a card with a single legal action immediately', () => {
    playButton('c-bow').click();
    expect(played).toEqual([equipBow]);
  });

  it('offers a menu when a card has several legal actions, and plays the one picked', async () => {
    playButton('c-sha').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const items = [...overlay().querySelectorAll('button[mat-menu-item]')] as HTMLButtonElement[];
    expect(items.map((i) => i.textContent!.trim())).toEqual(['Play Slash Targeting Seat 1', 'Play Slash Targeting Seat 2']);
    expect(played).toEqual([]);
    items[1].click();
    expect(played).toEqual([shaAtSeat2]);
  });

  it('offers Chains as a menu: Play Chains opens the Choose Targets window, Recast Chains plays at once', async () => {
    const chains: CardInstance = { instanceId: 'c-chains', definitionId: 'chains', suit: 'club', rank: 12 };
    const withChains = { ...state(), zones: [{ id: 'seat-0:hand', kind: 'hand' as const, ownerSeatId: 'seat-0', cards: [chains] }] };
    const chainsRegistry: ContentRegistry = { generals: new Map(), cards: new Map([['chains', { id: 'chains', name: 'Chains', category: 'tool' as const, play: () => [] }]]) };
    const template: Action = { kind: 'PlayCardAction', seatId: 'seat-0', cardInstanceId: 'c-chains', targets: [], pickTargets: { eligibleIds: ['seat-0', 'seat-1'], min: 1, max: 2 } };
    const recast: Action = { kind: 'PlayCardAction', seatId: 'seat-0', cardInstanceId: 'c-chains', targets: [] };
    fixture.componentRef.setInput('cards', [chains]);
    fixture.componentRef.setInput('actions', [template, recast]);
    fixture.componentRef.setInput('state', withChains);
    fixture.componentRef.setInput('registry', chainsRegistry);
    fixture.detectChanges();
    playButton('c-chains').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const items = [...overlay().querySelectorAll('button[mat-menu-item]')] as HTMLButtonElement[];
    expect(items.map((i) => i.textContent!.trim())).toEqual(['Play Chains', 'Recast Chains']);
    items[1].click();
    expect(played).toEqual([recast]);
    fixture.detectChanges();
    await fixture.whenStable();
    playButton('c-chains').click();
    fixture.detectChanges();
    await fixture.whenStable();
    ([...overlay().querySelectorAll('button[mat-menu-item]')] as HTMLButtonElement[])[0].click();
    fixture.detectChanges();
    await fixture.whenStable();
    const dialog = overlay().querySelector('app-targets-dialog') as HTMLElement;
    expect(dialog.textContent).toContain('Choose up to 2 targets for Chains');
  });

  it('still offers a menu when a targeted card has only one possible target, so the viewer confirms it', async () => {
    fixture.componentRef.setInput('actions', [shaAtSeat1, equipBow, endPhase]);
    fixture.detectChanges();
    playButton('c-sha').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const items = [...overlay().querySelectorAll('button[mat-menu-item]')] as HTMLButtonElement[];
    expect(items.map((i) => i.textContent!.trim())).toEqual(['Play Slash Targeting Seat 1']);
    expect(played).toEqual([]);
    items[0].click();
    expect(played).toEqual([shaAtSeat1]);
  });

  it('picks a two-seat play (Coerce) in two steps: the first seat, then the second', async () => {
    const pair = (first: string, second: string): Action => ({
      kind: 'PlayCardAction', seatId: 'seat-0', cardInstanceId: 'c-peach', targets: [{ kind: 'seat', seatId: first }, { kind: 'seat', seatId: second }],
    });
    fixture.componentRef.setInput('registry', { ...registry, cards: new Map([...registry.cards, ['peach', { ...registry.cards.get('peach')!, pairedTargets: true as const }]]) });
    fixture.componentRef.setInput('actions', [pair('seat-1', 'seat-0'), pair('seat-1', 'seat-2'), pair('seat-2', 'seat-1')]);
    fixture.detectChanges();
    playButton('c-peach').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const firsts = [...overlay().querySelectorAll('button[mat-menu-item]')] as HTMLButtonElement[];
    expect(firsts.map((i) => i.textContent!.trim())).toEqual(['Play Peach Targeting Seat 1', 'Play Peach Targeting Seat 2']);
    firsts[0].click();
    fixture.detectChanges();
    await fixture.whenStable();
    const seconds = ([...overlay().querySelectorAll('button[mat-menu-item]')] as HTMLButtonElement[]).filter((i) => i.textContent!.trim().startsWith('At '));
    expect(seconds.map((i) => i.textContent!.trim())).toEqual(['At Seat 0', 'At Seat 2']);
    seconds[1].click();
    expect(played).toEqual([pair('seat-1', 'seat-2')]);
  });

  it('shows no Play button for a card with no legal action', () => {
    expect(playButton('c-peach')).toBeNull();
  });

  it('opens an info dialog with the card’s name, suit/rank and rules text', async () => {
    infoButton('c-bow').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const dialog = overlay().querySelector('app-card-info-dialog')!;
    expect(dialog.textContent).toContain('Crossbow');
    expect(dialog.textContent).toContain('A ♦');
    expect(dialog.textContent).toContain('Weapon');
    expect(dialog.textContent).toContain('Range 1');
    expect(dialog.textContent).toContain('attack as much as desired');
    // The name is the title and the suit/rank is on the card: neither is repeated.
    expect(dialog.querySelector('.name')).toBeNull();
    expect(dialog.querySelector('.stat')).toBeNull();
    expect(dialog.querySelectorAll('.face')).toHaveLength(1);
  });

  it('shows the rules text of a card', async () => {
    infoButton('c-peach').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const dialog = overlay().querySelector('app-card-info-dialog')!;
    expect(dialog.textContent).toContain('Peach');
    expect(dialog.textContent).toContain('Q ♥');
    expect(dialog.textContent).toContain('Restores 1 HP, never above maximum HP');
  });

  it('leaves discards to the Discard dialog: no Discard button on the cards', () => {
    const discardSha: Action = { kind: 'DiscardCardAction', seatId: 'seat-0', cardInstanceId: 'c-sha' };
    fixture.componentRef.setInput('actions', [discardSha]);
    fixture.componentRef.setInput('state', { ...state(), phase: 'Discard' });
    fixture.detectChanges();
    expect(el.textContent).not.toContain('Discard');
    expect(playButton('c-sha')).toBeNull();
  });

  it('adds no tooltip to a card that cannot be played', () => {
    expect(playButton('c-peach')).toBeNull();
    expect(fixture.debugElement.queryAll(By.directive(MatTooltip))).toHaveLength(0);
  });

  it('a play with several targets opens the Choose Targets window, then plays at the seats picked', async () => {
    const template: Action = { kind: 'PlayCardAction', seatId: 'seat-0', cardInstanceId: 'c-sha', targets: [], pickTargets: { eligibleIds: ['seat-1', 'seat-2'], min: 1, max: 2 } };
    fixture.componentRef.setInput('actions', [template, endPhase]);
    fixture.detectChanges();
    playButton('c-sha').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const dialog = overlay().querySelector('app-targets-dialog') as HTMLElement;
    expect(dialog.textContent).toContain('Choose up to 2 targets for Slash');
    const seatButton = (text: string) => [...dialog.querySelectorAll('button')].find((b) => (b.querySelector('.pk-name') ?? b).textContent!.trim() === text) as HTMLButtonElement;
    seatButton('Seat 2').click();
    seatButton('Seat 1').click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(seatButton('Confirm').disabled).toBe(false);
    seatButton('Confirm').click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(played).toEqual([{ kind: 'PlayCardAction', seatId: 'seat-0', cardInstanceId: 'c-sha', targets: [{ kind: 'seat', seatId: 'seat-1' }, { kind: 'seat', seatId: 'seat-2' }] }]);
  });
});


describe('handStep', () => {
  it('leaves the gap between cards when they fit', () => {
    expect(handStep(800, 8, 70, 8)).toEqual({ step: 78, scrolls: false });
  });

  it('overlaps the cards when they do not fit', () => {
    const { step, scrolls } = handStep(600, 8, 70, 8);
    expect(step).toBeCloseTo(75.71, 1);
    expect(scrolls).toBe(false);
    expect(handStep(400, 8, 70, 8).step).toBeCloseTo(47.14, 1);
  });

  it('scrolls instead of showing less than 44 px of a card', () => {
    expect(handStep(300, 8, 70, 8)).toEqual({ step: 44, scrolls: true });
  });

  it('gives one card its own width and the gap', () => {
    expect(handStep(300, 1, 70, 8)).toEqual({ step: 78, scrolls: false });
  });
});

describe('HandView overlap width', () => {
  it("leaves out the row's side padding, so an overlapping hand fits without scrolling a few pixels", () => {
    // A 500 px host has a 492 px row inside its 4 px side padding.
    expect(overlapWidth(500)).toBe(492);
    const { step } = handStep(overlapWidth(500), 8, 70, 8);
    expect(70 + 7 * step).toBeLessThanOrEqual(492);
  });
});
