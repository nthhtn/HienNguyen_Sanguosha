import { TestBed } from '@angular/core/testing';
import { CardInstance, Seat } from 'engine';
import { LUBU_FLIPPED_MARK } from 'content';
import { I18n } from '../i18n/i18n.service';
import { SeatTile } from './seat-tile';

// Both of a seat's Generals face up, as a seat whose Kingdom the table knows has at least one.
const shownGenerals = (): Seat['generals'] => ({
  main: { generalDefinitionId: 'kingdomWars:zhang-fei', revealed: true },
  deputy: { generalDefinitionId: 'hidden', revealed: false },
});

function makeSeat(overrides: Partial<Seat> = {}): Seat {
  return {
    id: 'seat-1',
    index: 1,
    kingdom: 'hidden',
    generals: {
      main: { generalDefinitionId: 'hidden', revealed: false },
      deputy: { generalDefinitionId: 'hidden', revealed: false },
    },
    combinedHp: 6,
    maxCombinedHp: 8,
    hand: { zoneId: 'hand-1' },
    equipped: { zoneId: 'equip-1' },
    judgment: { zoneId: 'judgment-1' },
    eliminated: false,
    ...overrides,
  };
}

function render(seat: Seat, opts: { away?: boolean; bigKingdom?: boolean; name?: string; handCount?: number; isTurnOwner?: boolean; isResponding?: boolean; isViewer?: boolean; isBot?: boolean; equipment?: CardInstance[]; judgment?: CardInstance[]; judgmentCountsAs?: Record<string, string>; pile?: CardInstance[]; stash?: CardInstance[]; dying?: boolean } = {}) {
  const fixture = TestBed.createComponent(SeatTile);
  fixture.componentRef.setInput('seat', seat);
  fixture.componentRef.setInput('name', opts.name ?? 'Seat 1');
  fixture.componentRef.setInput('handCount', opts.handCount ?? 4);
  fixture.componentRef.setInput('isTurnOwner', opts.isTurnOwner ?? false);
  fixture.componentRef.setInput('isResponding', opts.isResponding ?? false);
  fixture.componentRef.setInput('isViewer', opts.isViewer ?? false);
  fixture.componentRef.setInput('isBot', opts.isBot ?? false);
  fixture.componentRef.setInput('equipment', opts.equipment ?? []);
  fixture.componentRef.setInput('judgment', opts.judgment ?? []);
  if (opts.judgmentCountsAs) fixture.componentRef.setInput('judgmentCountsAs', opts.judgmentCountsAs);
  if (opts.pile) fixture.componentRef.setInput('pile', opts.pile);
  if (opts.stash) fixture.componentRef.setInput('stash', opts.stash);
  if (opts.dying !== undefined) fixture.componentRef.setInput('dying', opts.dying);
  if (opts.bigKingdom !== undefined) fixture.componentRef.setInput('bigKingdom', opts.bigKingdom);
  if (opts.away !== undefined) fixture.componentRef.setInput('away', opts.away);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('SeatTile', () => {
  it('crowns a seat of a big Kingdom beside its Kingdom name, and no other', () => {
    const crown = render(makeSeat({ kingdom: 'Wei', generals: shownGenerals() }), { bigKingdom: true }).querySelector('.kingdom-box + .big-kingdom')!;
    expect(crown.getAttribute('aria-label')).toBe('Big Kingdom');
    expect(crown.getAttribute('role')).toBe('img');
    expect(crown.getAttribute('title')).toBe('Big Kingdom');
    expect(crown.tagName.toLowerCase()).toBe('app-big-kingdom-crown');
    expect(crown.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    // One box with the Kingdom name, so a wrapping line never parts them.
    expect(crown.parentElement!.classList).toContain('kingdom-name');
    expect(render(makeSeat()).querySelector('.big-kingdom')).toBeNull();
  });

  it('names the crown in Vietnamese', async () => {
    await TestBed.inject(I18n).setLocale('vi');
    expect(render(makeSeat(), { bigKingdom: true }).querySelector('.big-kingdom')!.getAttribute('aria-label')).toBe('Đại Thế Lực');
    await TestBed.inject(I18n).setLocale('en');
  });

  it('a masked Identity pick (0 of 0 HP) is not shown as dying', () => {
    expect(render({ ...makeSeat(), combinedHp: 0, maxCombinedHp: 0, kingdom: 'hidden' }).querySelector('.status.dying')).toBeNull();
    expect(render({ ...makeSeat(), combinedHp: 0, maxCombinedHp: 4 }).querySelector('.status.dying')).not.toBeNull();
  });

  it('a seat kept alive below 1 HP (Refusing Death) is not shown as dying when its parent says so', () => {
    expect(render({ ...makeSeat(), combinedHp: -1 }, { dying: false }).querySelector('.status.dying')).toBeNull();
    expect(render({ ...makeSeat(), combinedHp: -1 }, { dying: true }).querySelector('.status.dying')).not.toBeNull();
  });

  it('shows a face-down seat with a badge and dimmed portraits', () => {
    const el = render(makeSeat({ faceDown: true }));
    expect(el.querySelector('.face-down-badge')?.textContent?.trim()).toBe('Face Down');
    expect(el.querySelector('.generals')?.classList).toContain('face-down');
    expect(render(makeSeat()).querySelector('.face-down-badge')).toBeNull();
  });

  it('shows the cards under the General face up', () => {
    const el = render(makeSeat(), { pile: [{ instanceId: 'p1', definitionId: 'sha', suit: 'spade', rank: 7 }, { instanceId: 'p2', definitionId: 'shan', suit: 'heart', rank: 2 }] });
    expect(el.querySelectorAll('[aria-label="Under General"] app-playing-card')).toHaveLength(2);
  });

  it('shows the Farms under the General, face up', () => {
    const el = render(makeSeat(), { stash: [{ instanceId: 'f1', definitionId: 'shan', suit: 'spade', rank: 3 }] });
    expect(el.querySelectorAll('[aria-label="Set Aside Cards"] app-playing-card')).toHaveLength(1);
  });

  it('hangs a chain from each top corner of the General holder (Generals and status), and none on an unchained seat', () => {
    const el = render(makeSeat({ chained: true }));
    const left = el.querySelector('.panel.general > img.chain-left') as HTMLImageElement;
    const right = el.querySelector('.panel.general > img.chain-right') as HTMLImageElement;
    expect(left.getAttribute('src')).toBe('/images/ui/chain/chain-left.png');
    expect(right.getAttribute('src')).toBe('/images/ui/chain/chain-right.png');
    const plain = render(makeSeat());
    expect(plain.querySelector('.chain-left')).toBeNull();
    expect(plain.querySelector('.chain-right')).toBeNull();
  });

  it('says Chained in text too, in the holder’s status line', () => {
    const el = render(makeSeat({ chained: true }));
    expect(el.querySelector('.panel.general .chain-badge')!.textContent).toContain('Chained');
    expect(render(makeSeat()).querySelector('.chain-badge')).toBeNull();
  });

  it('shows the chosen Form and a silenced seat', () => {
    const forms = { slot: 'main' as const, held: ['hidden'], chosen: { generalId: 'zhou-yu', skillId: 'brave-gesture' } };
    expect(render(makeSeat({ forms }), {}).querySelector('.form-badge')?.textContent?.trim()).toBe('Form: Zhou Yu (Brave Gesture)');
    expect(render(makeSeat({ silenced: true }), {}).querySelector('.silenced-badge')?.textContent?.trim()).toBe('No Skills');
    expect(render(makeSeat(), {}).querySelector('.silenced-badge')).toBeNull();
  });

  it('shows which General lost its skills (Kingdom Wars Sorrow); the whole-seat badge stays as it was', () => {
    const badges = (el: HTMLElement) => [...el.querySelectorAll('.silenced-badge')].map((b) => b.textContent?.trim());
    expect(badges(render(makeSeat({ silencedSlots: ['deputy'] }), {}))).toEqual(['Deputy General: No Skills']);
    expect(badges(render(makeSeat({ silencedSlots: ['main'] }), {}))).toEqual(['Main General: No Skills']);
    expect(badges(render(makeSeat({ silenced: true }), {}))).toEqual(['No Skills']);
  });


  it('names a Judgment slot card placed as another card', () => {
    const el = render(makeSeat(), { judgment: [{ instanceId: 'dm', definitionId: 'shan', suit: 'diamond', rank: 3 }], judgmentCountsAs: { dm: 'capture' } });
    const slot = el.querySelector('.judgment .slot') as HTMLElement;
    expect(slot.textContent).toContain('As Capture');
    expect(slot.getAttribute('title')).toBe('Judgment Area: Dodge as Capture');
  });

  it('shows the seat name, hidden kingdom and generals, HP and hand count', () => {
    const el = render(makeSeat(), { handCount: 3, name: 'Hing' });
    const text = el.textContent!;
    expect(el.querySelector('.header strong')!.textContent).toBe('Hing');
    expect(text).not.toContain('seat-1');
    expect(text).toContain('Hidden');
    expect(el.querySelectorAll('app-seat-avatar .half')).toHaveLength(2);
    expect(el.querySelector('app-seat-avatar .half[data-slot="main"] .caption')!.textContent!.trim()).toBe('Hidden');
    expect(text).toContain('HP 6/8');
    expect(el.querySelector('.hand-count')!.textContent).toContain('3');
  });

  it('renders portraits for revealed generals', () => {
    const el = render(
      makeSeat({ kingdom: 'Shu', generals: { main: { generalDefinitionId: 'zhao-yun', revealed: true }, deputy: { generalDefinitionId: 'hidden', revealed: false } } })
    );
    expect(el.textContent).toContain('Shu');
    const portrait = el.querySelector('app-seat-avatar .half[data-slot="main"] img') as HTMLImageElement;
    expect(portrait.getAttribute('src')).toBe('/images/generals/skins/classic/shu/zhaoyun.webp');
  });

  it('shows a placeholder for a seat still choosing generals', () => {
    const el = render(makeSeat({ generals: null }));
    expect(el.textContent).toContain('Choosing Generals');
    expect(el.querySelector('app-seat-avatar')).toBeNull();
  });

  it('labels the viewer’s own tile', () => {
    expect(render(makeSeat(), { isViewer: true }).textContent).toContain('(You)');
    expect(render(makeSeat()).textContent).not.toContain('(You)');
  });

  it('highlights the turn owner and tags a responding seat', () => {
    expect(render(makeSeat(), { isTurnOwner: true }).querySelector('.tile')!.classList).toContain('turn-owner');
    const responding = render(makeSeat(), { isResponding: true });
    expect(responding.querySelector('.tile')!.classList).toContain('responding');
    expect(responding.textContent).toContain('Responding');
  });

  it('greys out an eliminated seat', () => {
    const el = render(makeSeat({ eliminated: true }));
    expect(el.querySelector('.tile')!.classList).toContain('eliminated');
    expect(el.textContent).toContain('Eliminated');
  });
  it('marks a bot seat with a robot icon', () => {
    expect(render(makeSeat(), { isBot: true }).querySelector('.bot-icon')).not.toBeNull();
    expect(render(makeSeat()).querySelector('.bot-icon')).toBeNull();
  });
  const eq = (instanceId: string, definitionId: string): CardInstance => ({ instanceId, definitionId, suit: 'spade', rank: 1 });

  it('renders four equipment slots in order, filled or empty', () => {
    const el = render(makeSeat(), { equipment: [eq('e1', 'silver-lion'), eq('e2', 'green-dragon-blade')] });
    const slots = [...el.querySelectorAll('.equip .slot')] as HTMLElement[];
    expect(slots.map((s) => s.dataset['slot'])).toEqual(['weapon', 'armor', 'defensiveMount', 'offensiveMount']);
    expect(slots[0].querySelector('app-card-art img')!.classList).toContain('small');
    expect(slots[1].querySelector('app-card-art')).not.toBeNull();
    expect(slots[2].classList).toContain('empty');
    expect(slots[3].getAttribute('title')).toBe('Offensive Mount (empty)');
  });

  it('adds a fifth slot, the Treasure, only for a seat with a pile under one', () => {
    expect(render(makeSeat()).querySelectorAll('.equip .slot')).toHaveLength(4);
    const el = render(makeSeat({ underTreasure: { zoneId: 'treasure-1' } }));
    const slots = [...el.querySelectorAll('.equip .slot')] as HTMLElement[];
    expect(slots.map((s) => s.dataset['slot'])).toEqual(['weapon', 'armor', 'defensiveMount', 'offensiveMount', 'treasure']);
    expect(slots[4].getAttribute('title')).toBe('Treasure (empty)');
    expect(el.querySelector('.equip')!.classList).toContain('with-treasure');
  });

  describe('the number of cards under a Treasure', () => {
    const show = (underCount: number, isViewer: boolean) => {
      const fixture = TestBed.createComponent(SeatTile);
      const inputs = { seat: makeSeat({ underTreasure: { zoneId: 'treasure-1' } }), name: 'Seat 1', handCount: 2, isViewer, underCount, equipment: [{ instanceId: 'ox', definitionId: 'wooden-ox', suit: 'diamond', rank: 5 }] };
      for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
      const opened = jest.fn();
      fixture.componentInstance.openUnder.subscribe(opened);
      fixture.detectChanges();
      return { count: (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.slot[data-slot="treasure"] .under-count'), opened };
    };

    it('is on the worn Treasure for every viewer, with its label, and absent at 0', () => {
      for (const isViewer of [true, false]) {
        const { count } = show(3, isViewer);
        expect(count!.textContent!.trim()).toBe('3');
        expect(count!.getAttribute('aria-label')).toBe('3 cards under Wooden Ox');
        expect(show(1, isViewer).count!.getAttribute('aria-label')).toBe('1 card under Wooden Ox');
        expect(show(0, isViewer).count).toBeNull();
      }
    });

    it('opens the cards on the viewer’s own seat only', () => {
      const own = show(3, true);
      own.count!.click();
      expect(own.opened).toHaveBeenCalledTimes(1);
      const other = show(3, false);
      expect(other.count!.tagName).toBe('SPAN');
      other.count!.click();
      expect(other.opened).not.toHaveBeenCalled();
    });
  });

  it('always has a Judgment slot, with a placeholder while it is empty', () => {
    const area = render(makeSeat()).querySelector('.judgment')!;
    expect(area.getAttribute('aria-label')).toBe('Judgment Area');
    expect(area.querySelectorAll('.slot')).toHaveLength(1);
    expect(area.querySelector('.slot')!.classList).toContain('empty');
    expect(area.querySelector('.slot')!.getAttribute('title')).toBe('Judgment Area (empty)');
  });

  it('shows each card in the Judgment slot, small and face up, oldest first, with its Info', () => {
    const el = render(makeSeat(), {
      judgment: [
        { instanceId: 'j1', definitionId: 'capture', suit: 'spade', rank: 6 },
        { instanceId: 'j2', definitionId: 'lightning', suit: 'spade', rank: 1 },
      ],
    });
    const slots = [...el.querySelectorAll('.judgment .slot')] as HTMLElement[];
    expect(slots).toHaveLength(2);
    expect(slots.some((x) => x.classList.contains('empty'))).toBe(false);
    expect(slots[0].querySelector('app-card-art img')!.classList).toContain('small');
    expect(slots.map((x) => x.querySelector('button.slot-card')!.getAttribute('aria-label'))).toEqual(['Info: Capture', 'Info: Lightning']);
  });

  it('still shows the Judgment slot for an eliminated seat', () => {
    expect(render(makeSeat({ eliminated: true })).querySelector('.judgment .slot')).not.toBeNull();
  });

  it('shows one HP icon per HP, icon 1 up to the seat’s current HP, next to its HP text', () => {
    const imgs = Array.from(render(makeSeat({ combinedHp: 3 })).querySelectorAll('.stats img.hp-icon')) as HTMLImageElement[];
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual(['/images/ui/hp-ramp/1.png', '/images/ui/hp-ramp/2.png', '/images/ui/hp-ramp/3.png']);
    expect(imgs.every((i) => i.getAttribute('alt') === '')).toBe(true);
  });

  it('shows all 7 HP of a Dong Zhuo after Brutality, beside his Soldier', () => {
    const deputy = { generalDefinitionId: 'kingdomWars:soldier-qun-male', revealed: true, removed: 'kingdomWars:lu-bu' };
    const el = render(makeSeat({ kingdom: 'Qun', combinedHp: 7, maxCombinedHp: 7, generals: { main: { generalDefinitionId: 'kingdomWars:dong-zhuo', revealed: true }, deputy }, gainedSkills: [{ slot: 'main', skillId: 'kingdomWars:collapse' }] }));
    const imgs = Array.from(el.querySelectorAll('.stats img.hp-icon')) as HTMLImageElement[];
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual([1, 2, 3, 4, 5, 6, 7].map((n) => `/images/ui/hp-ramp/${n}.png`));
    expect(el.textContent).toContain('HP 7/7');
    expect(el.textContent).toContain('Soldier');
  });

  it('shows no HP icon for a dying seat', () => {
    expect(render(makeSeat({ combinedHp: 0 })).querySelector('img.hp-icon')).toBeNull();
  });

  it('ignores an equipped card with no known slot (Review Focus 5)', () => {
    const el = render(makeSeat(), { equipment: [eq('e1', 'mystery-thing')] });
    expect(el.querySelectorAll('.equip .slot.empty')).toHaveLength(4);
  });

  it('still renders slots for an eliminated seat (Review Focus 2)', () => {
    const el = render(makeSeat({ eliminated: true }), { equipment: [eq('e1', 'green-dragon-blade')] });
    expect(el.querySelectorAll('.equip .slot')).toHaveLength(4);
  });
  it('draws general portraits at normal size and equipment slots at small size', () => {
    const el = render(
      makeSeat({ generals: { main: { generalDefinitionId: 'cao-cao', revealed: true }, deputy: { generalDefinitionId: 'hidden', revealed: false } } }),
      { equipment: [eq('e1', 'green-dragon-blade')] }
    );
    expect(el.querySelector('app-seat-avatar .frame')).not.toBeNull();
    expect(el.querySelector('.equip .slot app-card-art img')!.classList).toContain('small');
  });

  it('shows each equipped card’s name and suit and number, and opens its Info on click', async () => {
    const el = render(makeSeat(), { equipment: [{ instanceId: 'e1', definitionId: 'green-dragon-blade', suit: 'spade', rank: 5 }] });
    const weapon = el.querySelector('.slot[data-slot="weapon"]')!;
    expect(weapon.querySelector('.name')!.textContent).toBe('Green Dragon Blade');
    expect(weapon.querySelector('.face')!.textContent).toBe('5 ♠');
    (weapon.querySelector('button.slot-card') as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r));
    const info = document.querySelector('.cdk-overlay-container app-card-info-dialog')!;
    expect(info.textContent).toContain('Green Dragon Blade');
    // The Info popup shows the card as in the hand, at large size.
    expect(info.querySelector('app-playing-card .card.large .face')!.textContent).toBe('5 ♠');
    expect(info.querySelector('app-playing-card .card.large .name')).toBeNull();
    expect(info.textContent).toContain('Range 3');
    document.querySelector('.cdk-overlay-container')!.replaceChildren();
  });

  it('colours the border after the seat’s force, and yellow while it is hidden', () => {
    for (const kingdom of ['Wei', 'Shu', 'Wu', 'Qun'] as const) {
      expect(render({ ...makeSeat(), kingdom, generals: shownGenerals() }).querySelector('.tile')!.getAttribute('data-force')).toBe(kingdom);
    }
    expect(render({ ...makeSeat(), kingdom: 'hidden' }).querySelector('.tile')!.getAttribute('data-force')).toBe('none');
  });

  it('colours the viewer’s own seat yellow until one of its Generals is revealed, though it knows its Kingdom (it may become an Ambitionist)', () => {
    const own = { ...makeSeat(), kingdom: 'Shu' as const };
    expect(render(own, { isViewer: true }).querySelector('.tile')!.getAttribute('data-force')).toBe('none');
    expect(render({ ...own, generals: shownGenerals() }, { isViewer: true }).querySelector('.tile')!.getAttribute('data-force')).toBe('Shu');
  });

  it('shows an Ambitionist as such, in its own (purple) force', () => {
    const el = render({ ...makeSeat(), kingdom: 'Wei', allegiance: 'ambitionist', generals: shownGenerals() });
    expect(el.querySelector('.tile')!.getAttribute('data-force')).toBe('Ambitionist');
    expect(el.querySelector('.kingdom')!.textContent!.trim()).toBe('Ambitionist');
  });

  it('overlays the Ambitionist icon on an Ambitionist seat only', () => {
    const icon = render({ ...makeSeat(), kingdom: 'Wei', allegiance: 'ambitionist' }).querySelector('img.ambitionist-icon') as HTMLImageElement;
    expect(icon.getAttribute('src')).toBe('/images/generals/special/ambitionist-icon.png');
    expect(icon.getAttribute('alt')).toBe('Ambitionist');
    expect(render({ ...makeSeat(), kingdom: 'Wei', allegiance: 'kingdom' }).querySelector('.ambitionist-icon')).toBeNull();
    expect(render({ ...makeSeat(), kingdom: 'Wei' }).querySelector('.ambitionist-icon')).toBeNull();
  });

  it('gives the viewer’s own seat no banner until one of its Generals is revealed, though it knows its Kingdom', () => {
    const hidden = { ...makeSeat(), kingdom: 'Shu' as const };
    expect(render(hidden, { isViewer: true }).querySelector('.kingdom-banner')).toBeNull();
    const revealed = { ...hidden, generals: { main: { generalDefinitionId: 'kingdomWars:zhang-fei', revealed: true }, deputy: hidden.generals!.deputy } };
    expect(render(revealed, { isViewer: true }).querySelector('img.kingdom-banner')).not.toBeNull();
  });

  it('hangs the kingdom banner on the left of a revealed seat, and none while hidden or for an Ambitionist', () => {
    const banner = render({ ...makeSeat(), kingdom: 'Shu' }).querySelector('img.kingdom-banner') as HTMLImageElement;
    expect(banner.getAttribute('src')).toBe('/images/ui/banners/shu.png');
    expect(render({ ...makeSeat(), kingdom: 'hidden' }).querySelector('.kingdom-banner')).toBeNull();
    expect(render({ ...makeSeat(), kingdom: 'Wei', allegiance: 'ambitionist' }).querySelector('.kingdom-banner')).toBeNull();
  });

  it('keeps the force colour on the turn owner and on a responding seat', () => {
    const owner = render({ ...makeSeat(), generals: shownGenerals(), kingdom: 'Shu' }, { isTurnOwner: true }).querySelector('.tile')!;
    expect(owner.getAttribute('data-force')).toBe('Shu');
    expect(owner.classList).toContain('turn-owner');
    const responding = render({ ...makeSeat(), generals: shownGenerals(), kingdom: 'Wu' }, { isResponding: true }).querySelector('.tile')!;
    expect(responding.getAttribute('data-force')).toBe('Wu');
  });

  it('says a seat at 0 HP or below is dying, and shows its HP as it is', () => {
    const el = render({ ...makeSeat(), combinedHp: -1 });
    expect(el.querySelector('.status.dying')!.textContent).toContain('Dying');
    expect(el.textContent).toContain('HP -1/');
    expect(render({ ...makeSeat(), combinedHp: -1, eliminated: true }).querySelector('.status')!.textContent).toContain('Eliminated');
  });

  it('shows status lines in the seat’s force colour, even once eliminated', () => {
    const dying = render({ ...makeSeat(), generals: shownGenerals(), kingdom: 'Wu', combinedHp: 0 }).querySelector('.status')!;
    expect(dying.classList).toContain('force-status');
    expect(dying.getAttribute('data-force')).toBe('Wu');
    const out = render({ ...makeSeat(), generals: shownGenerals(), kingdom: 'Shu', eliminated: true }).querySelector('.status')!;
    expect(out.textContent).toContain('Eliminated');
    expect(out.getAttribute('data-force')).toBe('Shu');
    expect(render({ ...makeSeat(), kingdom: 'hidden' }, { isResponding: true }).querySelector('.status')!.getAttribute('data-force')).toBe('none');
  });

  const renderWith = (inputs: Record<string, unknown>) => {
    const fixture = TestBed.createComponent(SeatTile);
    fixture.componentRef.setInput('seat', makeSeat());
    fixture.componentRef.setInput('name', 'Seat 1');
    fixture.componentRef.setInput('handCount', 4);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('renders the callout text', () => {
    const el = renderWith({ cue: { involved: true, callout: { text: { text: 'Help!' }, tone: 'red' } } });
    expect(el.querySelector('.callout')?.textContent).toContain('Help!');
    expect(el.querySelector('.callout')?.classList).toContain('red');
  });

  it('plays the animation of the last hit, and nothing when there is none', () => {
    expect(renderWith({}).querySelector('.damage-fx')).toBeNull();
    const fx = renderWith({ damageEffect: { id: 1, image: 'slash-fire' } }).querySelector('.damage-fx');
    expect(fx?.tagName).toBe('APP-SPRITE-EFFECT');
    expect((fx?.querySelector('.sprite') as HTMLElement).style.backgroundImage).toContain('/images/effects/sheets/slash-fire.webp');
    expect(fx?.parentElement?.classList).toContain('generals');
  });

  it('adds the hit class for a hit cue and floats its text', () => {
    const el = renderWith({ cue: { involved: true, impact: 'hit', floatText: '−1' } });
    expect(el.querySelector('.tile')!.classList).toContain('hit');
    expect(el.querySelector('.float')?.textContent).toContain('−1');
  });

  it('adds the heal and flip classes and dims a seat that is not involved', () => {
    expect(renderWith({ cue: { involved: true, impact: 'heal', floatText: '+1' } }).querySelector('.tile')!.classList).toContain('heal');
    expect(renderWith({ cue: { involved: true, reveal: true } }).querySelector('.generals')!.classList).toContain('flip');
    expect(renderWith({ dimmed: true }).querySelector('.tile')!.classList).toContain('dimmed');
    expect(renderWith({}).querySelector('.tile')!.classList).not.toContain('dimmed');
  });

  it('shows the viewer seat its callout and float', () => {
    const el = renderWith({ isViewer: true, cue: { involved: true, impact: 'hit', floatText: '−1', callout: { text: { text: 'No Dodge' }, tone: 'pass' } } });
    expect(el.querySelector('.tile.viewer .callout')?.textContent).toContain('No Dodge');
    expect(el.querySelector('.tile.viewer .float')?.textContent).toContain('−1');
  });

  it('shows the role badge only for a seat whose role the view carries', () => {
    const own = render(makeSeat({ role: 'rebel', generals: { main: { generalDefinitionId: 'kingdomWars:zhang-fei', revealed: true } } }), { isViewer: true });
    expect(own.querySelector('app-role-badge .role-name')!.textContent!.trim()).toBe('Rebel');
    const hidden = render(makeSeat({ generals: { main: { generalDefinitionId: 'kingdomWars:zhang-fei', revealed: true } } }));
    expect(hidden.querySelector('app-role-badge .role-badge')).toBeNull();
  });

  it('a dead seat shows its role', () => {
    const el = render(makeSeat({ eliminated: true, role: 'traitor', roleRevealed: true, generals: { main: { generalDefinitionId: 'kingdomWars:zhang-fei', revealed: true } } }));
    expect(el.querySelector('app-role-badge .role-name')!.textContent!.trim()).toBe('Traitor');
  });

  it('a role turning public flips the role badge, and flips the portrait never', () => {
    const seat = makeSeat({ eliminated: true, role: 'traitor', roleRevealed: true, generals: { main: { generalDefinitionId: 'kingdomWars:zhang-fei', revealed: true } } });
    const fixture = TestBed.createComponent(SeatTile);
    fixture.componentRef.setInput('seat', seat);
    fixture.componentRef.setInput('name', 'Seat 1');
    fixture.componentRef.setInput('handCount', 0);
    fixture.componentRef.setInput('cue', { involved: true, roleReveal: true });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-role-badge')!.classList).toContain('flip');
    expect(el.querySelector('.generals')!.classList).not.toContain('flip');
  });

  it('a one-General seat shows one portrait and no Deputy slot', () => {
    const el = render(makeSeat({ role: 'lord', generals: { main: { generalDefinitionId: 'kingdomWars:zhang-fei', revealed: true } } }));
    expect(el.querySelectorAll('app-seat-avatar .half')).toHaveLength(1);
    expect(el.querySelector('app-seat-avatar [data-slot="deputy"]')).toBeNull();
    expect(el.querySelector('app-role-badge .lord-mark')).not.toBeNull();
  });

  describe("Lü Bu's picture (Hulao Gate)", () => {
    const lubu = (over: Partial<Seat> = {}) => makeSeat({ kingdom: 'Qun', generals: { main: { generalDefinitionId: 'lu-bu', revealed: true } }, ...over });
    const src = (seat: Seat) => render(seat).querySelector('app-seat-avatar img')?.getAttribute('src') ?? '';

    it('shows picture 1 before the flip and picture 2 after', () => {
      expect(src(lubu({ role: 'lubu' }))).toContain('hulao-lu-bu.webp');
      expect(src(lubu({ role: 'lubu', marks: { [LUBU_FLIPPED_MARK]: 1 } }))).toContain('hulao-lu-bu-enraged.webp');
    });

    it('leaves the same General in another seat or mode on its normal art', () => {
      expect(src(lubu({ role: 'vanguard', marks: { [LUBU_FLIPPED_MARK]: 1 } }))).toContain('/lubu.webp');
      expect(src(lubu())).toContain('/lubu.webp');
    });
  });
});

describe('SeatTile: a lured player (Lure Tiger)', () => {
  it('stamps the tile Lured Away and dims it', () => {
    const el = render(makeSeat(), { away: true });
    expect(el.querySelector('.tile')!.classList).toContain('lured');
    expect(el.querySelector('.status')!.textContent).toContain('Lured Away');
    expect(render(makeSeat()).querySelector('.tile')!.classList).not.toContain('lured');
  });

  it('says only Eliminated once the player is out, and Dying while they are dying', () => {
    const out = render(makeSeat({ eliminated: true }), { away: true });
    expect(out.querySelector('.tile')!.classList).not.toContain('lured');
    expect([...out.querySelectorAll('.status')].map((s) => s.textContent!.trim())).toEqual(['Eliminated']);
    expect(render(makeSeat({ combinedHp: 0 }), { away: true }).querySelector('.status')!.textContent).toContain('Dying');
  });
});

it('names a skill the player holds, with its text, whatever their Generals are', () => {
  const held = { gainedSkills: [{ slot: 'main' as const, skillId: 'kingdomWars:bold-resolve', ofPlayer: true as const }] };
  const badge = render(makeSeat(held)).querySelector('button.player-skill')!;
  expect([badge.textContent?.trim(), badge.getAttribute('aria-label'), badge.getAttribute('title')]).toEqual(['Bold Resolve', 'Info: Bold Resolve', expect.stringContaining('Skills of the Player: When a Sha that a player of your Kingdom used')]);
  expect(render(makeSeat({ gainedSkills: [{ slot: 'main', skillId: 'kingdomWars:collapse' }] })).querySelector('.player-skill')).toBeNull();
});
