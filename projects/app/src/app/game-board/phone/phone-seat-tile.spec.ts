import { readFileSync } from 'fs';
import { join } from 'path';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { CardInstance, Seat } from 'engine';
import { generalFaceUrl, generalSkinUrl, HIDDEN_GENERAL_ART_URL, LUBU_FLIPPED_MARK } from 'content';
import { PhoneSeatTile, generalArtFitsFaceCrop } from './phone-seat-tile';
import { testSeat } from './phone.testing';
import { provideFakeArtSets } from '../../art-sets.testing';

const card = (instanceId: string, definitionId: string): CardInstance => ({ instanceId, definitionId, suit: 'spade', rank: 7 });

describe('PhoneSeatTile', () => {
  let fixture: ComponentFixture<PhoneSeatTile>;

  function render(seat: Seat, set: Record<string, unknown> = {}): HTMLElement {
    fixture = TestBed.createComponent(PhoneSeatTile);
    fixture.componentRef.setInput('seat', seat);
    fixture.componentRef.setInput('name', 'Seat 3');
    fixture.componentRef.setInput('handCount', 5);
    for (const [key, value] of Object.entries(set)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the name, HP, hand count, both Generals and only the Judgment and Equipment cards the seat has', () => {
    const el = render(testSeat('seat-3', 3, { combinedHp: 3, maxCombinedHp: 4 }), {
      judgment: [card('j1', 'lightning')],
      equipment: [card('e1', 'serpent-spear')],
    });
    expect(el.querySelector('.name')!.textContent).toContain('Seat 3');
    expect(el.querySelector('.hp')!.getAttribute('aria-label')).toBe('HP 3/4');
    expect(el.querySelector('.hand')!.textContent).toContain('5');
    expect(el.querySelectorAll('.general')).toHaveLength(2);
    expect(el.querySelectorAll('.judgment-box')).toHaveLength(1);
    expect(el.querySelectorAll('.equip-box')).toHaveLength(1);
    expect(el.querySelector('.equip-box[data-slot="weapon"]')!.classList).toContain('filled');
  });

  it('marks a Kingdom Wars Lord, and nobody else', () => {
    expect(render(testSeat('seat-3', 3)).querySelector('app-lord-badge')).toBeNull();
    const el = render(testSeat('seat-3', 3, { kingdom: 'Shu', generals: { main: { generalDefinitionId: 'kingdomWars:lord-liu-bei', revealed: true, lord: true }, deputy: { generalDefinitionId: 'hidden', revealed: false } } }));
    expect(el.querySelector('app-lord-badge')!.getAttribute('aria-label')).toBe('Lord');
    expect(el.querySelector('app-role-badge')).toBeNull();
  });

  it('draws no boxes for a seat with no Judgment or Equipment cards, but keeps the Equipment row', () => {
    const el = render(testSeat('seat-3', 3));
    expect(el.querySelectorAll('.judgment-box')).toHaveLength(0);
    expect(el.querySelectorAll('.equip-box')).toHaveLength(0);
    expect(el.querySelector('.equipment')).not.toBeNull();
  });

  it('has a column for a Treasure only for a seat with a pile under one', () => {
    const equipment = [card('t1', 'jade-seal')];
    const plain = render(testSeat('seat-3', 3));
    expect(plain.querySelector('.equipment')!.classList).not.toContain('with-treasure');
    const el = render(testSeat('seat-3', 3, { underTreasure: { zoneId: 'seat-3:treasure' } }), { equipment });
    expect(el.querySelector('.equipment')!.classList).toContain('with-treasure');
    const box = el.querySelector('.equip-box[data-slot="treasure"]') as HTMLElement;
    expect(box.style.gridColumn).toBe('5');
    expect(box.getAttribute('title')).toContain('Treasure');
  });

  it('shows how many cards lie under the Treasure, and nothing at 0', () => {
    const seat = testSeat('seat-3', 3, { underTreasure: { zoneId: 'seat-3:treasure' } });
    const equipment = [card('ox', 'wooden-ox')];
    const count = render(seat, { equipment, underCount: 3 }).querySelector('.equip-box[data-slot="treasure"] .under-count')!;
    expect(count.textContent!.trim()).toBe('3');
    expect(count.getAttribute('aria-label')).toBe('3 cards under Wooden Ox');
    expect(render(seat, { equipment, underCount: 1 }).querySelector('.under-count')!.getAttribute('aria-label')).toBe('1 card under Wooden Ox');
    expect(render(seat, { equipment }).querySelector('.under-count')).toBeNull();
  });

  it('shows the chained mark only for a chained seat, with an accessible name', () => {
    expect(render(testSeat('seat-3', 3)).querySelector('.chain-mark')).toBeNull();
    const mark = render(testSeat('seat-3', 3, { chained: true })).querySelector('.chain-mark')!;
    expect(mark.getAttribute('aria-label')).toBe('Chained');
  });

  it('marks a besieged seat in its name row, and no other', () => {
    const mark = render(testSeat('seat-3', 3), { besieged: true }).querySelector('.name-row .siege-mark')!;
    expect(mark.getAttribute('aria-label')).toBe('Besieged');
    expect(mark.getAttribute('role')).toBe('img');
    expect(mark.getAttribute('title')).toBe('Besieged');
    expect(mark.querySelectorAll('span')).toHaveLength(2); // the bracket's two sides
    expect(render(testSeat('seat-3', 3)).querySelector('.siege-mark')).toBeNull();
  });

  it('shows a barred colour in place of the hand icon, named, and the count still', () => {
    for (const [colour, label] of [['red', 'Cannot use or play red hand cards this turn'], ['black', 'Cannot use or play black hand cards this turn']]) {
      const hand = render(testSeat('seat-3', 3), { barredColours: [colour] }).querySelector('.hand')!;
      const mark = hand.querySelector('.barred-mark')!;
      expect([mark.getAttribute('role'), mark.getAttribute('aria-label'), mark.getAttribute('title'), hand.querySelector('mat-icon')]).toEqual(['img', label, label, null]);
      expect(hand.textContent).toMatch(/\d/);
    }
    // The tile is one button, which hides what is inside it from a screen reader.
    const tile = render(testSeat('seat-3', 3), { barredColours: ['red', 'black'] }).querySelector('button.tile')!;
    expect(tile.getAttribute('aria-description')).toBe('Cannot use or play red hand cards this turn. Cannot use or play black hand cards this turn');
    expect(render(testSeat('seat-3', 3)).querySelector('button.tile')!.hasAttribute('aria-description')).toBe(false);
    const plain = render(testSeat('seat-3', 3)).querySelector('.hand')!;
    expect([plain.querySelector('.barred-mark'), plain.querySelector('mat-icon')]).toEqual([null, expect.anything()]);
  });

  it('crowns a seat of a big Kingdom beside its name, and no other', () => {
    const crown = render(testSeat('seat-3', 3), { bigKingdom: true }).querySelector('.name-row .big-kingdom')!;
    expect(crown.getAttribute('aria-label')).toBe('Big Kingdom');
    expect(crown.getAttribute('role')).toBe('img');
    expect(crown.querySelector('svg')).not.toBeNull();
    expect(render(testSeat('seat-3', 3)).querySelector('.big-kingdom')).toBeNull();
  });

  it('marks an Ambitionist', () => {
    expect(render(testSeat('seat-3', 3, { allegiance: 'ambitionist' })).querySelector('.ambitionist-mark')).not.toBeNull();
  });

  it('stamps an eliminated seat', () => {
    const el = render(testSeat('seat-3', 3, { eliminated: true }));
    expect(el.querySelector('.tile')!.classList).toContain('eliminated');
    expect(el.querySelector('.stamp')!.textContent).toContain('Eliminated');
  });

  it('stamps a retreating seat Retreat with the turns left, greys it and shows no Dying badge (Hulao Gate)', () => {
    const el = render(testSeat('seat-3', 3, { combinedHp: 0, retreat: { turnsLeft: 1 } }));
    expect(el.querySelector('.tile')!.classList).toContain('retreating');
    expect(el.querySelector('.tile')!.classList).not.toContain('dying');
    const stamp = el.querySelector('.stamp.retreat-stamp')!;
    expect(stamp.textContent).toContain('Retreat');
    expect(stamp.querySelector('.retreat-turns')!.textContent).toBe('1 turn left');
    expect(el.querySelector('.badges-across')).toBeNull();
    expect(render(testSeat('seat-3', 3, { retreat: { turnsLeft: 3 } })).querySelector('.retreat-turns')!.textContent).toBe('3 turns left');
  });

  it('stamps a lured player Lured Away, but only Eliminated once they are out (Lure Tiger)', () => {
    const el = render(testSeat('seat-3', 3), { away: true });
    expect(el.querySelector('.tile')!.classList).toContain('lured');
    expect(el.querySelector('.stamp')!.textContent).toContain('Lured Away');
    const out = render(testSeat('seat-3', 3, { eliminated: true }), { away: true });
    expect(out.querySelector('.tile')!.classList).not.toContain('lured');
    expect([...out.querySelectorAll('.stamp')].map((s) => s.textContent!.trim())).toEqual(['Eliminated']);
  });

  it("shows no form title on Lü Bu's tile, in either form", () => {
    expect(render(testSeat('seat-3', 3, { role: 'lubu' })).querySelector('.lubu-form')).toBeNull();
    expect(render(testSeat('seat-3', 3, { role: 'lubu', marks: { [LUBU_FLIPPED_MARK]: 1 } })).textContent).not.toContain('Enraged God of War');
  });

  it('shows whose turn it is and who is responding', () => {
    const tile = render(testSeat('seat-3', 3), { isTurnOwner: true, isResponding: true }).querySelector('.tile')!;
    expect(tile.classList).toContain('turn-owner');
    expect(tile.classList).toContain('responding');
  });

  it('shows a bot without the prefix and with the robot icon, on a full tile', () => {
    const el = render(testSeat('seat-3', 3), { name: '[Bot] Zhou Cang', isBot: true });
    expect(el.querySelector('.name')!.textContent!.trim()).toBe('Zhou Cang');
    expect(el.querySelector('.bot')).not.toBeNull();
    expect(el.querySelector('button.tile')!.getAttribute('aria-label')).toBe('[Bot] Zhou Cang');
  });

  it('leaves an old bot name and a human name as they are', () => {
    const old = render(testSeat('seat-3', 3), { name: 'Bot 1', isBot: true });
    expect(old.querySelector('.name')!.textContent!.trim()).toBe('Bot 1');
    expect(old.querySelector('.bot')).not.toBeNull();
    const human = render(testSeat('seat-3', 3), { name: 'Bob [Bot] x', isBot: false });
    expect(human.querySelector('.name')!.textContent!.trim()).toBe('Bob [Bot] x');
    expect(human.querySelector('.bot')).toBeNull();
  });

  it('is slim when asked, giving the name row to the name: the robot icon, only filled Judgment boxes, HP as numbers', () => {
    const el = render(testSeat('seat-3', 3, { combinedHp: 3, maxCombinedHp: 4 }), { slim: true, isBot: true, judgment: [card('j1', 'lightning')] });
    expect(el.querySelector('.tile')!.classList).toContain('slim');
    expect(el.querySelector('.bot')).not.toBeNull();
    expect(el.querySelectorAll('.judgment-box')).toHaveLength(1);
    expect(el.querySelector('.hp')!.textContent!.trim()).toBe('favorite3/4');
    expect(el.querySelector('.hp')!.getAttribute('aria-label')).toBe('HP 3/4');
  });

  it("opens on a tap on any tile, the viewer's included", () => {
    let opened = 0;
    render(testSeat('seat-3', 3));
    fixture.componentInstance.opened.subscribe(() => opened++);
    (fixture.nativeElement.querySelector('button.tile') as HTMLButtonElement).click();
    expect(opened).toBe(1);
    render(testSeat('seat-0', 0), { isViewer: true });
    fixture.componentInstance.opened.subscribe(() => opened++);
    (fixture.nativeElement.querySelector('button.tile') as HTMLButtonElement).click();
    expect(opened).toBe(2);
  });

  it('sets no text under 12 px', () => {
    const source = readFileSync(join(__dirname, 'phone-seat-tile.ts'), 'utf8');
    const sizes = [...source.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(0);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
    expect(source).not.toMatch(/font-size:\s*[\d.]+em/);
  });

  describe('text badges', () => {
    const badgesOn = (el: HTMLElement, slot: 'main' | 'deputy') =>
      [...el.querySelectorAll(`.general[data-slot="${slot}"] .badge`)].map((b) => b.textContent!.trim());
    const across = (el: HTMLElement) => [...el.querySelectorAll('.badges-across .badge')].map((b) => b.textContent!.trim());

    it('puts No Skills for one General on that General', () => {
      const el = render(testSeat('seat-3', 3, { silencedSlots: ['deputy'] }));
      expect(badgesOn(el, 'deputy')).toEqual(['No Skills']);
      expect(badgesOn(el, 'main')).toEqual([]);
    });

    it('puts Form on the General that changed', () => {
      const el = render(testSeat('seat-3', 3, { forms: { slot: 'main', held: ['g1'], chosen: { generalId: 'g1', skillId: 's1' } } }));
      expect(badgesOn(el, 'main')).toEqual(['Form']);
    });

    it('stacks Face Down and whole-seat No Skills across both Generals', () => {
      const el = render(testSeat('seat-3', 3, { faceDown: true, silenced: true }));
      expect(across(el)).toEqual(['Face Down', 'No Skills']);
      expect(badgesOn(el, 'main')).toEqual([]);
    });

    it('shows Dying as a red badge across both Generals, not a strip', () => {
      const el = render(testSeat('seat-3', 3, { combinedHp: 0 }));
      const dying = el.querySelector('.badges-across .badge.red')!;
      expect(dying.textContent).toContain('Dying');
      expect(el.querySelector('.status')).toBeNull();
    });
  });

  describe('generalArtFitsFaceCrop', () => {
    it('uses face crops only when the General slot would not upscale past the crop size', () => {
      expect(generalArtFitsFaceCrop(100, 100, 1)).toBe(true);
      expect(generalArtFitsFaceCrop(150, 124, 1)).toBe(true);
      expect(generalArtFitsFaceCrop(150, 124, 2)).toBe(false);
      expect(generalArtFitsFaceCrop(150, 124, 3.5)).toBe(false);
    });

    it('a lone General fills the tile width, so it takes the portrait sooner', () => {
      expect(generalArtFitsFaceCrop(200, 100, 1)).toBe(true);
      expect(generalArtFitsFaceCrop(200, 100, 1, 1)).toBe(false);
    });
  });

  describe('face avatars', () => {
    const generalsOf = (main: string, deputy = 'hidden') => ({
      main: { generalDefinitionId: main, revealed: main !== 'hidden' },
      deputy: { generalDefinitionId: deputy, revealed: deputy !== 'hidden' },
    });
    const src = (el: HTMLElement, slot: 'main' | 'deputy') => (el.querySelector(`.general[data-slot="${slot}"] img`) as HTMLImageElement).getAttribute('src');

    it("shows a revealed General's face crop and the hidden art for a hidden one", () => {
      const el = render(testSeat('seat-3', 3, { generals: generalsOf('cao-cao') }), { tileWidth: 100, tileHeight: 100 });
      expect(src(el, 'main')).toBe(generalFaceUrl('cao-cao'));
      expect(src(el, 'deputy')).toBe(HIDDEN_GENERAL_ART_URL);
    });

    it("shows the face and portrait of Lü Bu's form in Hulao Gate, and the normal art for the same General elsewhere", () => {
      const lubu = (extra: Partial<Seat>) => testSeat('seat-3', 3, { generals: generalsOf('lu-bu'), ...extra });
      expect(src(render(lubu({ role: 'lubu' }), { tileWidth: 100, tileHeight: 100 }), 'main')).toBe(generalFaceUrl('hulao-lu-bu'));
      expect(src(render(lubu({ role: 'lubu', marks: { [LUBU_FLIPPED_MARK]: 1 } }), { tileWidth: 100, tileHeight: 100 }), 'main')).toBe(generalFaceUrl('hulao-lu-bu-enraged'));
      expect(src(render(lubu({}), { tileWidth: 100, tileHeight: 100 }), 'main')).toBe(generalFaceUrl('lu-bu'));
    });

    it('shows the portrait for a General with no face crop', () => {
      const el = render(testSeat('seat-3', 3, { generals: generalsOf('kingdomWars:nobody') }));
      expect(generalFaceUrl('kingdomWars:nobody')).toBeNull();
      expect(src(el, 'main')).toBe(generalSkinUrl('kingdomWars:nobody'));
    });

    it('falls back to the portrait when the face crop does not load', () => {
      const el = render(testSeat('seat-3', 3, { generals: generalsOf('cao-cao') }), { tileWidth: 100, tileHeight: 100 });
      el.querySelector('.general[data-slot="main"] img')!.dispatchEvent(new Event('error'));
      fixture.detectChanges();
      expect(src(el, 'main')).toBe(generalSkinUrl('cao-cao'));
    });

    describe('art sets', () => {
      beforeEach(() => {
        localStorage.clear();
        TestBed.configureTestingModule({ providers: provideFakeArtSets() });
        localStorage.setItem('art-set', 'ink');
      });
      afterEach(() => localStorage.clear());

      it("shows the chosen set's face crop for a General that has one", () => {
        const el = render(testSeat('seat-3', 3, { generals: generalsOf('cao-cao') }), { tileWidth: 100, tileHeight: 100 });
        expect(src(el, 'main')).toBe('/images/generals/faces/ink/wei/caocao.webp');
      });

      it("shows the chosen set's portrait, never another set's face, when the set has no face crop", () => {
        const el = render(testSeat('seat-3', 3, { generals: generalsOf('guan-yu') }), { tileWidth: 100, tileHeight: 100 });
        expect(src(el, 'main')).toBe('/images/generals/skins/ink/shu/guanyu.webp');
      });

      it('keeps the shared card back for a face-down General', () => {
        const el = render(testSeat('seat-3', 3, { generals: generalsOf('hidden') }), { tileWidth: 100, tileHeight: 100 });
        expect(src(el, 'main')).toBe(HIDDEN_GENERAL_ART_URL);
      });
    });

    it("keeps the face crop on the viewer's tile even when the tile is large", () => {
      const el = render(testSeat('seat-0', 0, { generals: generalsOf('cao-cao') }), { isViewer: true, tileWidth: 150, tileHeight: 124 });
      expect(src(el, 'main')).toBe(generalFaceUrl('cao-cao'));
      expect(el.querySelector('.general[data-slot="main"]')!.classList).not.toContain('portrait');
    });
  });

  describe('HP', () => {
    it('shows 7 max HP (Dong Zhuo after Brutality) as 7 icons on a full tile and as numbers on a slim one', () => {
      const deputy = { generalDefinitionId: 'kingdomWars:soldier-qun-male', revealed: true, removed: 'kingdomWars:lu-bu' };
      const seat = testSeat('seat-3', 3, { kingdom: 'Qun', combinedHp: 5, maxCombinedHp: 7, generals: { main: { generalDefinitionId: 'kingdomWars:dong-zhuo', revealed: true }, deputy } });
      const el = render(seat);
      expect([el.querySelectorAll('.hp .hp-icon').length, el.querySelectorAll('.hp .hp-icon.lost').length]).toEqual([7, 2]);
      expect(el.querySelector('.hp-numbers')).toBeNull();
      expect(el.querySelector('.hp')!.getAttribute('aria-label')).toBe('HP 5/7');
      expect(render(seat, { slim: true }).querySelector('.hp')!.textContent!.trim()).toBe('favorite5/7');
    });

    it('shows one HP icon per max HP on a full tile, lost ones dark, with the numbers as its label', () => {
      const el = render(testSeat('seat-3', 3, { combinedHp: 3, maxCombinedHp: 4 }));
      const icons = [...el.querySelectorAll('.hp .hp-icon')];
      expect(icons).toHaveLength(4);
      expect(icons.map((i) => i.classList.contains('lost'))).toEqual([false, false, false, true]);
      expect(el.querySelector('.hp')!.getAttribute('aria-label')).toBe('HP 3/4');
      expect(el.querySelector('.hp')!.textContent).not.toContain('HP');
    });

    it('caps at 8 icons and then shows the numbers too', () => {
      const el = render(testSeat('seat-3', 3, { combinedHp: 9, maxCombinedHp: 10 }));
      expect(el.querySelectorAll('.hp .hp-icon')).toHaveLength(8);
      expect(el.querySelector('.hp')!.textContent).toContain('9/10');
    });

    it("shows the icons on the viewer's tile too", () => {
      expect(render(testSeat('seat-0', 0), { isViewer: true }).querySelectorAll('.hp .hp-icon')).toHaveLength(4);
    });

    it('shows a heart and 4/4 on a slim tile, no icons', () => {
      const el = render(testSeat('seat-3', 3), { slim: true });
      expect(el.querySelectorAll('.hp .hp-icon')).toHaveLength(0);
      expect(el.querySelector('.hp')!.textContent!.trim()).toBe('favorite4/4');
    });
  });

  describe('Identity', () => {
    const one = { main: { generalDefinitionId: 'cao-cao', revealed: true } };

    it('a one-General seat shows one portrait and no Deputy slot', () => {
      const el = render(testSeat('seat-3', 3, { generals: one }));
      expect(el.querySelectorAll('.general')).toHaveLength(1);
      expect(el.querySelector('[data-slot="deputy"]')).toBeNull();
    });

    it('a masked one-General seat shows the hidden General art', () => {
      const el = render(testSeat('seat-3', 3, { generals: { main: { generalDefinitionId: 'hidden', revealed: false } } }));
      expect(el.querySelectorAll('.general')).toHaveLength(1);
      expect(el.querySelector('.general img')!.getAttribute('src')).toBe(HIDDEN_GENERAL_ART_URL);
    });

    it('your own seat and the Lord show a badge, another living seat shows none', () => {
      expect(render(testSeat('seat-0', 0, { generals: one, role: 'loyalist' }), { isViewer: true }).querySelector('.name-row app-role-badge .role-name')!.textContent!.trim()).toBe('Loyalist');
      const lord = render(testSeat('seat-3', 3, { generals: one, role: 'lord', roleRevealed: true }));
      expect(lord.querySelector('app-role-badge .lord-mark')).not.toBeNull();
      expect(render(testSeat('seat-3', 3, { generals: one })).querySelector('.role-badge')).toBeNull();
    });

    it('a dead seat shows its role', () => {
      const el = render(testSeat('seat-3', 3, { generals: one, role: 'rebel', roleRevealed: true, eliminated: true }));
      expect(el.querySelector('app-role-badge .role-name')!.textContent!.trim()).toBe('Rebel');
    });
  });
});

