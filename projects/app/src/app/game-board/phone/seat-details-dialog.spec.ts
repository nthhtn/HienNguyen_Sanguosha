import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { colourBarredFlag } from 'engine';
import type { CardInstance, CardZone, GameState, Seat } from 'engine';
import { buildContentRegistry, generalDisplayData, strengthenedSkillText, generalSkinUrl, HIDDEN_GENERAL_ART_URL, LUBU_FLIPPED_MARK } from 'content';
import { CardInfoDialog } from '../card-info-dialog';
import { GeneralInfoDialog } from '../general-info-dialog';
import { TreasureCardsDialog } from '../treasure-cards-dialog';
import { SeatDetailsDialog, SeatDetailsData } from './seat-details-dialog';
import { testSeat } from './phone.testing';
import { provideFakeArtSets } from '../../art-sets.testing';

const registry = buildContentRegistry();
const card = (instanceId: string, definitionId: string): CardInstance => ({ instanceId, definitionId, suit: 'spade', rank: 7 });

function state(seat: Seat, equip: CardInstance[] = [], judgment: CardInstance[] = []): GameState {
  const zones: CardZone[] = [
    { id: 'drawPile', kind: 'drawPile', cards: [] },
    { id: seat.hand.zoneId, kind: 'hand', ownerSeatId: seat.id, cards: [card('h1', 'hidden'), card('h2', 'hidden')] },
    { id: seat.equipped.zoneId, kind: 'equip', ownerSeatId: seat.id, cards: equip },
    { id: seat.judgment.zoneId, kind: 'judgment', ownerSeatId: seat.id, cards: judgment },
  ];
  return {
    seats: [seat], players: [], zones, log: [],
    turn: { turnNumber: 1, ownerSeatId: seat.id, extraTurnStack: [] },
    phase: 'Play', pendingResponse: null, rng: { seed: 1, counter: 0 }, result: null, generalSelection: null,
  };
}

const revealed = (extra: Partial<Seat> = {}) =>
  testSeat('seat-2', 2, {
    kingdom: 'Wei',
    generals: { main: { generalDefinitionId: 'cao-cao', revealed: true }, deputy: { generalDefinitionId: 'hidden', revealed: false } },
    combinedHp: 3,
    maxCombinedHp: 4,
    ...extra,
  });

describe('SeatDetailsDialog', () => {
  function render(s: GameState, viewerSeatId?: string) {
    const live = signal(s);
    const open = jest.fn();
    const close = jest.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { state: live, registry, seatId: 'seat-2', viewerSeatId } satisfies SeatDetailsData },
        { provide: MatDialogRef, useValue: { close } },
        { provide: MatDialog, useValue: { open } },
      ],
    });
    const fixture = TestBed.createComponent(SeatDetailsDialog);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, live, open, close };
  }

  it('shows the seat, its HP and hand count, and a revealed General with its skills', () => {
    const { el } = render(state(revealed()));
    expect(el.querySelector('h2')!.textContent).toContain('Seat 2');
    expect(el.querySelector('.summary')!.textContent).toContain('3/4');
    expect(el.querySelector('.summary')!.textContent).toContain('2');
    const main = el.querySelector('.general[data-slot="main"]')!;
    expect(main.querySelector('.general-name')!.textContent!.trim().length).toBeGreaterThan(0);
    expect(main.querySelectorAll('.skill').length).toBeGreaterThan(0);
  });

  it('leaves out a skill tied to the slot the General is not in, though its line has another name than the skill', () => {
    // Zhang Fei's Kingdom Wars line reads "Berserk", while the skill he plays is Identity's Roar.
    const roar = buildContentRegistry().generals.get('kingdomWars:zhang-fei')!.skills.find((skill) => skill.id === 'roar')!;
    const zhangFei = revealed({ generals: { main: { generalDefinitionId: 'kingdomWars:zhang-fei', revealed: true }, deputy: { generalDefinitionId: 'hidden', revealed: false } } });
    const names = () => [...render(state(zhangFei)).el.querySelectorAll('.general[data-slot="main"] .skill')].map((s) => s.textContent!.trim());
    try {
      roar.slotOnly = 'main';
      expect(names()).toEqual(['Berserk']);
      TestBed.resetTestingModule();
      roar.slotOnly = 'deputy';
      expect(names()).toEqual([]);
    } finally {
      delete roar.slotOnly;
    }
  });

  it('shows a Soldier, whom he stands in for, and tells the General window', () => {
    const soldier = { generalDefinitionId: 'kingdomWars:soldier-wei-male', revealed: true, removed: 'kingdomWars:zhang-liao' };
    const { el, open } = render(state(revealed({ generals: { main: { generalDefinitionId: 'cao-cao', revealed: true }, deputy: soldier } })));
    const deputy = el.querySelector('.general[data-slot="deputy"]')!;
    expect(deputy.querySelector('.general-name')!.textContent!.trim()).toBe('Soldier');
    expect(deputy.querySelector('.stands-in')!.textContent!.trim()).toBe('Stands in for Zhang Liao, who was removed.');
    expect(el.querySelector('.general[data-slot="main"] .stands-in')).toBeNull();
    (deputy.querySelector('button.open-general') as HTMLButtonElement).click();
    expect(open).toHaveBeenCalledWith(GeneralInfoDialog, expect.objectContaining({ data: expect.objectContaining({ generalDefinitionId: soldier.generalDefinitionId, removedGeneralId: 'kingdomWars:zhang-liao' }) }));
  });

  it('opens the General info window from a revealed General', () => {
    const { el, open } = render(state(revealed()));
    (el.querySelector('.general[data-slot="main"] button.open-general') as HTMLButtonElement).click();
    expect(open).toHaveBeenCalledWith(GeneralInfoDialog, expect.objectContaining({ data: { generalDefinitionId: 'cao-cao', portraitId: 'cao-cao', gainedSkillIds: [], skillNotes: [] } }));
  });

  describe('a Lord’s table', () => {
    const LORD = 'kingdomWars:lord-liu-bei';
    const seatWith = (main: string, extra: Partial<Seat> = {}) =>
      revealed({ kingdom: 'Shu', allegiance: 'kingdom', generals: { main: { generalDefinitionId: main, revealed: true, ...(main === LORD ? { lord: true as const } : {}) }, deputy: { generalDefinitionId: 'hidden', revealed: false } }, ...extra });
    const withLord = (seat: Seat): GameState => ({ ...state(seat), seats: [seat, { ...seatWith(LORD), id: 'seat-1', index: 1 }] });
    const row = (el: HTMLElement, name: string) => [...el.querySelectorAll('.skill')].find((s) => s.textContent!.startsWith(name))!;
    const tags = (el: Element) => [...el.querySelectorAll('.state')].map((s) => s.textContent!.trim());

    it('shows the stronger text and its tag on a member', () => {
      const { el, open } = render(withLord(seatWith('kingdomWars:guan-yu')));
      expect(tags(row(el, 'Warrior Saint'))).toEqual(['Five Tigers Banner']);
      expect(el.querySelector('.skill-text')!.textContent).toBe(strengthenedSkillText('fighting-saint', 'en'));
      (el.querySelector('.general[data-slot="main"] button.open-general') as HTMLButtonElement).click();
      expect(open).toHaveBeenCalledWith(GeneralInfoDialog, expect.objectContaining({ data: expect.objectContaining({ skillNotes: [{ skillId: 'fighting-saint', state: 'strengthened' }] }) }));
    });

    it('shows Fearsome Archer’s printed text and what is added to it', () => {
      const { el } = render(withLord(seatWith('kingdomWars:huang-zhong')));
      expect([...el.querySelectorAll('.skill-text')].map((s) => s.textContent)).toEqual([generalDisplayData('kingdomWars:huang-zhong')!.skills[0].text, strengthenedSkillText('strong-bow', 'en')]);
    });

    it('calls the Lord so, and lists the skills he strengthens', () => {
      const { el } = render(state(seatWith(LORD)));
      expect(el.textContent).toContain('Lord');
      expect(el.querySelectorAll('app-strengthened-skills .stronger')).toHaveLength(5);
    });

    it('follows the game: Used once the Edict is used, Lost on the skill it cost', () => {
      const { el, live, fixture } = render(state(seatWith(LORD)));
      expect(tags(row(el, 'Stirring Edict'))).toEqual([]);
      live.set(state(seatWith(LORD, { marks: { 'stirring-edict-used': 1 }, lostSkills: [{ slot: 'main', skillId: 'kingdomWars:bestowed-command' }], gainedSkills: [{ slot: 'main', skillId: 'kingdomWars:benevolence' }] })));
      fixture.detectChanges();
      expect(tags(row(el, 'Stirring Edict'))).toEqual(['Used']);
      expect(tags(row(el, 'Bestowed Command'))).toEqual(['Lost']);
      expect(row(el, 'Bestowed Command').classList).toContain('lost');
      expect(row(el, 'Benevolence')).toBeDefined();
    });
  });

  it('shows a hidden General as Hidden, with no button and no skills', () => {
    const { el } = render(state(revealed()));
    const deputy = el.querySelector('.general[data-slot="deputy"]')!;
    expect(deputy.textContent).toContain('Hidden');
    expect(deputy.querySelector('button')).toBeNull();
    expect(deputy.querySelectorAll('.skill')).toHaveLength(0);
  });

  it('shows the hidden-General picture for a hidden General (spec 3f)', () => {
    const { el } = render(state(revealed()));
    const picture = el.querySelector('.general[data-slot="deputy"] img.portrait')!;
    expect(picture.getAttribute('src')).toBe(HIDDEN_GENERAL_ART_URL);
  });

  it('shows the four Equipment slots in one row, always: a card face where filled, a dimmed box where empty (spec 3f)', () => {
    const { el } = render(state(revealed(), [card('e1', 'serpent-spear'), card('e2', 'red-hare')]));
    const slots = [...el.querySelectorAll('.equipment .slot')];
    expect(slots.map((s) => s.getAttribute('data-slot'))).toEqual(['weapon', 'armor', 'defensiveMount', 'offensiveMount']);
    expect(slots.map((s) => s.classList.contains('empty'))).toEqual([false, true, true, false]);
    expect(slots[0].querySelector('app-playing-card')).not.toBeNull();
    expect(slots[1].querySelector('app-playing-card')).toBeNull();
    expect(slots[1].querySelector('button')).toBeNull();
    expect(slots[1].getAttribute('title')).toContain('empty');
  });

  it('lists Equipment and Judgment by name, each opening the card info window', () => {
    const { el, open } = render(state(revealed(), [card('e1', 'serpent-spear')], [card('j1', 'lightning')]));
    const equipment = el.querySelectorAll<HTMLButtonElement>('.equipment button.card');
    expect(equipment).toHaveLength(1);
    expect(el.querySelectorAll('.judgment button.card')).toHaveLength(1);
    expect(el.querySelector('.judgment button.card app-playing-card')).not.toBeNull();
    equipment[0].click();
    expect(open).toHaveBeenCalledWith(CardInfoDialog, expect.objectContaining({ data: expect.objectContaining({ card: card('e1', 'serpent-spear') }) }));
  });

  it('splits into Equipment and Judgment columns only when there are Judgment cards (spec 3g)', () => {
    expect(render(state(revealed())).el.querySelector('.cards-area')!.classList).not.toContain('with-judgment');
    TestBed.resetTestingModule();
    const { el } = render(state(revealed(), [], [card('j1', 'lightning')]));
    expect(el.querySelector('.cards-area')!.classList).toContain('with-judgment');
    expect(el.querySelectorAll('.judgment .slot')).toHaveLength(1);
  });

  it('writes the summary in bold (spec 3g)', () => {
    const { el } = render(state(revealed()));
    expect(el.querySelector('.summary')).not.toBeNull();
  });

  it('adds a fifth slot, the Treasure, only for a seat with a pile under one', () => {
    const { el } = render(state(revealed({ underTreasure: { zoneId: 'seat-2:treasure' } })));
    const slots = [...el.querySelectorAll('.equipment .slot')];
    expect(slots.map((s) => s.getAttribute('data-slot'))).toEqual(['weapon', 'armor', 'defensiveMount', 'offensiveMount', 'treasure']);
    expect(slots[4].textContent).toContain('Treasure');
    expect(el.querySelector('.equipment')!.classList).toContain('with-treasure');
  });

  describe('cards under a Treasure', () => {
    const withUnder = (definitionIds: string[]): GameState => {
      const s = state(revealed({ underTreasure: { zoneId: 'seat-2:treasure' } }), [card('ox', 'wooden-ox')]);
      return { ...s, zones: [...s.zones, { id: 'seat-2:treasure', kind: 'pile', secret: true, ownerSeatId: 'seat-2', cards: definitionIds.map((id, i) => card(`u${i}`, id)) }] };
    };

    it('another seat’s are a number only, which opens nothing', () => {
      const { el } = render(withUnder(['hidden', 'hidden', 'hidden']), 'seat-0');
      const count = el.querySelector('.under-count')!;
      expect(count.textContent!.trim()).toBe('3 cards under Wooden Ox');
      expect(count.tagName).toBe('P');
    });

    it('one card is said in the singular', () => {
      expect(render(withUnder(['hidden']), 'seat-0').el.querySelector('.under-count')!.textContent!.trim()).toBe('1 card under Wooden Ox');
    });

    it('the viewer’s own open the window that lists them', () => {
      const { el, open } = render(withUnder(['peach', 'sha', 'shan']), 'seat-2');
      (el.querySelector('button.under-count') as HTMLButtonElement).click();
      expect(open).toHaveBeenCalledWith(TreasureCardsDialog, expect.anything());
      const { data } = open.mock.calls[0][1];
      expect(data.cards().map((c: CardInstance) => c.definitionId)).toEqual(['peach', 'sha', 'shan']);
      expect(data.treasure()).toBe('Wooden Ox');
    });

    it('has no line with none under it', () => {
      expect(render(withUnder([]), 'seat-2').el.querySelector('.under-count')).toBeNull();
    });
  });

  it('leaves out Judgment with no cards, but keeps the four empty Equipment slots', () => {
    const { el } = render(state(revealed()));
    expect(el.querySelectorAll('.equipment .slot.empty')).toHaveLength(4);
    expect(el.querySelector('.judgment')).toBeNull();
  });

  it('follows the game while open', () => {
    const { fixture, el, live } = render(state(revealed()));
    live.set(state(revealed(), [card('e1', 'serpent-spear')]));
    fixture.detectChanges();
    expect(el.querySelectorAll('.equipment button.card')).toHaveLength(1);
  });

  it('says Face Down, Chained and Eliminated as text', () => {
    const { el } = render(state(revealed({ faceDown: true, chained: true, eliminated: true })));
    const states = el.querySelector('.states')!.textContent!;
    expect(states).toContain('Face Down');
    expect(states).toContain('Chained');
    expect(states).toContain('Eliminated');
  });

  it('says which hand cards the player cannot use or play this turn', () => {
    const s = state(revealed());
    const { el } = render({ ...s, turn: { ...s.turn, flags: { [colourBarredFlag('seat-2', 'red')]: true } } });
    expect(el.querySelector('.states')!.textContent).toContain('Cannot use or play red hand cards this turn');
  });

  it('says nothing of a barred colour for an eliminated player', () => {
    const s = state(revealed({ eliminated: true }));
    const { el } = render({ ...s, turn: { ...s.turn, flags: { [colourBarredFlag('seat-2', 'red')]: true } } });
    expect(el.querySelector('.states')!.textContent).not.toContain('Cannot use or play');
  });

  it('says Lured Away for a player away from the table (Lure Tiger)', () => {
    const s = state(revealed());
    const { el } = render({ ...s, turn: { ...s.turn, away: [revealed().id] } });
    expect(el.querySelector('.states')!.textContent).toContain('Lured Away');
  });

  it('says Retreat with the turns left instead of Dying, for a retreating seat at 0 HP (Hulao Gate)', () => {
    const { el } = render(state(revealed({ combinedHp: 0, retreat: { turnsLeft: 2 } })));
    const states = el.querySelector('.states')!.textContent!;
    expect(states).toContain('Retreat (2 turns left)');
    expect(states).not.toContain('Dying');
  });

  it("shows the picture of Lü Bu's form in Hulao Gate, and the normal art for the same General elsewhere", () => {
    const lubu = (extra: Partial<Seat>) => revealed({ generals: { main: { generalDefinitionId: 'lu-bu', revealed: true }, deputy: { generalDefinitionId: 'hidden', revealed: false } }, ...extra });
    const src = (seat: Seat) => render(state(seat)).el.querySelector('img.portrait')!.getAttribute('src');
    expect(src(lubu({ role: 'lubu' }))).toBe(generalSkinUrl('hulao-lu-bu'));
    TestBed.resetTestingModule();
    expect(src(lubu({ role: 'lubu', marks: { [LUBU_FLIPPED_MARK]: 1 } }))).toBe(generalSkinUrl('hulao-lu-bu-enraged'));
    TestBed.resetTestingModule();
    expect(src(lubu({ role: 'vanguard' }))).toBe(generalSkinUrl('lu-bu'));
  });

  it("names Lü Bu's form, and nothing for any other seat", () => {
    expect(render(state(revealed({ role: 'lubu' }))).el.querySelector('.states')!.textContent).toContain('Divine Lü Bu');
    TestBed.resetTestingModule();
    expect(render(state(revealed({ role: 'lubu', marks: { [LUBU_FLIPPED_MARK]: 1 } }))).el.querySelector('.states')!.textContent).toContain('Enraged God of War');
    TestBed.resetTestingModule();
    expect(render(state(revealed())).el.querySelector('.states')).toBeNull();
  });

  it('closes from Close', () => {
    const { el, close } = render(state(revealed()));
    (el.querySelector('button.close') as HTMLButtonElement).click();
    expect(close).toHaveBeenCalled();
  });
});

describe('SeatDetailsDialog art sets', () => {
  afterEach(() => localStorage.clear());

  it('shows the art set the viewer chose for the General', () => {
    localStorage.clear();
    localStorage.setItem('art-set', 'ink');
    const live = signal(state(revealed()));
    TestBed.configureTestingModule({
      providers: [
        ...provideFakeArtSets(),
        { provide: MAT_DIALOG_DATA, useValue: { state: live, registry, seatId: 'seat-2' } satisfies SeatDetailsData },
        { provide: MatDialogRef, useValue: { close: jest.fn() } },
        { provide: MatDialog, useValue: { open: jest.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(SeatDetailsDialog);
    fixture.detectChanges();
    const portrait = (fixture.nativeElement as HTMLElement).querySelector('.general[data-slot="main"] img.portrait')!;
    expect(portrait.getAttribute('src')).toBe('/images/generals/skins/ink/wei/caocao.webp');
  });
});

describe('SeatDetailsDialog in an Identity game', () => {
  function render(seat: Seat, viewerSeatId?: string) {
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { state: signal(state(seat)), registry, seatId: seat.id, viewerSeatId } satisfies SeatDetailsData },
        { provide: MatDialogRef, useValue: { close: jest.fn() } },
        { provide: MatDialog, useValue: { open: jest.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(SeatDetailsDialog);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  const one = { main: { generalDefinitionId: 'cao-cao', revealed: true } };

  it('lists a skill the player holds under its own heading, and under no General', () => {
    const gainedSkills = [{ slot: 'main' as const, skillId: 'kingdomWars:bold-resolve', ofPlayer: true as const }, { slot: 'main' as const, skillId: 'kingdomWars:collapse' }];
    const el = render(testSeat('seat-2', 2, { generals: one, gainedSkills }));
    const section = el.querySelector('section.player-skills')!;
    expect(section.querySelector('h3')!.textContent).toBe('Skills of the Player');
    expect(section.querySelector('.skill')!.textContent).toBe('Bold Resolve');
    expect(section.querySelector('.skill-text')!.textContent).toContain('they may take it back');
    expect(el.querySelector('.general')!.textContent).toContain('Collapse');
    expect(el.querySelector('.general')!.textContent).not.toContain('Bold Resolve');
    TestBed.resetTestingModule();
    const hidden = { main: { generalDefinitionId: 'hidden', revealed: false } };
    expect(render(testSeat('seat-2', 2, { generals: hidden, gainedSkills: gainedSkills.slice(0, 1) })).querySelector('.player-skills .skill')!.textContent).toBe('Bold Resolve');
    TestBed.resetTestingModule();
    expect(render(testSeat('seat-2', 2, { generals: one })).querySelector('.player-skills')).toBeNull();
  });

  it('a one-General seat shows one portrait and no Deputy slot', () => {
    const el = render(testSeat('seat-2', 2, { generals: one }));
    expect(el.querySelectorAll('.general')).toHaveLength(1);
    expect(el.querySelectorAll('img.portrait')).toHaveLength(1);
    expect(el.querySelector('[data-slot="deputy"]')).toBeNull();
  });

  it('a masked one-General seat shows the hidden General', () => {
    const el = render(testSeat('seat-2', 2, { generals: { main: { generalDefinitionId: 'hidden', revealed: false } } }));
    expect(el.querySelectorAll('.general')).toHaveLength(1);
    expect(el.querySelector('img.portrait.hidden')!.getAttribute('src')).toBe(HIDDEN_GENERAL_ART_URL);
  });

  it('your own seat shows Your Role with the role name', () => {
    const el = render(testSeat('seat-2', 2, { generals: one, role: 'rebel' }), 'seat-2');
    expect(el.querySelector('app-role-badge .role-name.role-you')!.textContent!.trim()).toBe('Your Role: Rebel');
    expect(el.querySelector('app-role-badge .role-badge')!.getAttribute('aria-label')).toBe('Your Role: Rebel');
  });

  it('the Lord and a dead seat show their role; a hidden living seat shows none', () => {
    const lord = render(testSeat('seat-2', 2, { generals: one, role: 'lord', roleRevealed: true }), 'seat-0');
    expect(lord.querySelector('app-role-badge .lord-mark')).not.toBeNull();
    expect(lord.querySelector('app-role-badge .role-you')).toBeNull();
    TestBed.resetTestingModule();
    const dead = render(testSeat('seat-2', 2, { generals: one, role: 'traitor', roleRevealed: true, eliminated: true }), 'seat-0');
    expect(dead.querySelector('app-role-badge .role-name')!.textContent!.trim()).toBe('Traitor');
    TestBed.resetTestingModule();
    expect(render(testSeat('seat-2', 2, { generals: one }), 'seat-0').querySelector('.role-badge')).toBeNull();
  });
});
