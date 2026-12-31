import { clearDisplayMode, setWindowSize, stubDisplayMode } from '../layout.testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Router } from '@angular/router';
import { Setup } from './setup';
import { GameService } from '../game.service';
import { identityMaxSeats } from 'content';
import { FEATURE_FLAGS, featureFlagsFor } from '../feature-flags';
import { isIdentityState } from '../identity-state';

// The words of an element without its icons (an icon's name is its text).
const words = (el: Element): string => {
  const copy = el.cloneNode(true) as Element;
  copy.querySelectorAll('mat-icon').forEach((icon) => icon.remove());
  return copy.textContent!.replace(/\s+/g, ' ').trim();
};

describe('Setup', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });
  it('starts a game with the chosen seat count and navigates to /game', async () => {
    await TestBed.configureTestingModule({
      imports: [Setup],
      providers: [provideRouter([{ path: 'game', children: [] }])],
    }).compileComponents();

    const fixture = TestBed.createComponent(Setup);
    const component = fixture.componentInstance;
    const gameService = TestBed.inject(GameService);
    const router = TestBed.inject(Router);
    const navigateSpy = jest.spyOn(router, 'navigateByUrl');

    component.seatCount.set(5);
    component.startGame();

    expect(gameService.state()!.seats).toHaveLength(5);
    expect(navigateSpy).toHaveBeenCalledWith(expect.stringContaining('/game'));
  });

  it('disables Start Game on a screen too small to play, and says why', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 915 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 412 });
    await TestBed.configureTestingModule({
      imports: [Setup],
      providers: [provideRouter([{ path: 'game', children: [] }])],
    }).compileComponents();
    const fixture = TestBed.createComponent(Setup);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect((el.querySelector('button.start') as HTMLButtonElement).disabled).toBe(true);
    expect(el.querySelector('app-small-screen-notice')!.textContent).toContain('Playing needs a tablet or computer screen.');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 768 });
  });

  it('enables Start Game in the installed app on a phone', async () => {
    stubDisplayMode('fullscreen');
    setWindowSize(915, 412);
    try {
      await TestBed.configureTestingModule({
        imports: [Setup],
        providers: [provideRouter([{ path: 'game', children: [] }])],
      }).compileComponents();
      const fixture = TestBed.createComponent(Setup);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      expect((el.querySelector('button.start') as HTMLButtonElement).disabled).toBe(false);
      expect(el.querySelector('app-small-screen-notice')!.textContent!.trim()).toBe('');
    } finally {
      clearDisplayMode();
      setWindowSize(1024, 768);
    }
  });

  it('clamps a zeroed/cleared seat count into [2, maxSeats] instead of sending 0', async () => {
    await TestBed.configureTestingModule({
      imports: [Setup],
      providers: [provideRouter([{ path: 'game', children: [] }])],
    }).compileComponents();

    const fixture = TestBed.createComponent(Setup);
    const component = fixture.componentInstance;
    const gameService = TestBed.inject(GameService);

    // Simulates clearing the seat-count input: `+'' === 0`.
    component.seatCount.set(0);
    component.startGame();

    const seatCount = gameService.state()!.seats.length;
    expect(seatCount).toBeGreaterThanOrEqual(2);
    expect(seatCount).toBeLessThanOrEqual(gameService.maxSeats);
  });

  it('clamps a seat count above the mode’s cap down to maxSeats', async () => {
    await TestBed.configureTestingModule({
      imports: [Setup],
      providers: [provideRouter([{ path: 'game', children: [] }])],
    }).compileComponents();
    const fixture = TestBed.createComponent(Setup);
    const gameService = TestBed.inject(GameService);
    fixture.componentInstance.seatCount.set(gameService.maxSeats + 1);
    fixture.componentInstance.startGame();
    expect(gameService.state()!.seats).toHaveLength(gameService.maxSeats);
  });

  describe('home screen controls', () => {
    async function create() {
      await TestBed.configureTestingModule({
        imports: [Setup],
        // The Guozhan screen as it ships in production: Identity off.
        // The Identity flag off, as in production before 2026-12-11: these tests check the Kingdom Wars-only screen.
        providers: [provideRouter([{ path: 'game', children: [] }]), { provide: FEATURE_FLAGS, useValue: { ...featureFlagsFor(false), identity: false } }],
      }).compileComponents();
      const fixture = TestBed.createComponent(Setup);
      fixture.detectChanges();
      return { fixture, el: fixture.nativeElement as HTMLElement, gameService: TestBed.inject(GameService) };
    }

    it('offers one seat toggle per legal table size, from 2 up to maxSeats', async () => {
      const { el, gameService } = await create();
      const labels = [...el.querySelectorAll('.seats mat-button-toggle')].map((t) => t.textContent!.trim());
      expect(labels).toEqual(Array.from({ length: gameService.maxSeats - 1 }, (_, i) => String(i + 2)));
    });

    it('starts a game with the seat count picked on the toggles', async () => {
      const { fixture, el, gameService } = await create();
      const three = [...el.querySelectorAll('mat-button-toggle button')].find((b) => b.textContent!.trim() === '3') as HTMLButtonElement;
      three.click();
      fixture.detectChanges();
      (el.querySelector('button.start') as HTMLButtonElement).click();
      expect(gameService.state()!.seats).toHaveLength(3);
    });

    describe('deck', () => {
      const clickIdentity = (fixture: { detectChanges(): void }, el: HTMLElement) => {
        const radios = [...el.querySelectorAll('.deck mat-radio-button')];
        (radios.find((r) => words(r).startsWith('Identity'))!.querySelector('input') as HTMLInputElement).click();
        fixture.detectChanges();
      };
      const pickSeats = (fixture: { detectChanges(): void }, el: HTMLElement, n: number) => {
        ([...el.querySelectorAll('.seats mat-button-toggle button')].find((b) => b.textContent!.trim() === String(n)) as HTMLButtonElement).click();
        fixture.detectChanges();
      };

      it('offers the deck at every seat count', async () => {
        const { fixture, el } = await create();
        for (const n of [2, 4, 5]) {
          pickSeats(fixture, el, n);
          expect([...el.querySelectorAll('.deck mat-radio-button')].map(words)).toEqual(['Kingdom Wars Dual General', 'Identity Single General', 'Landlord Single General', 'Hulao Gate Single General']);
        }
      });

      it('deals from Kingdom Wars by default, which needs no deck rule', async () => {
        const { fixture, el, gameService } = await create();
        pickSeats(fixture, el, 4);
        (el.querySelector('button.start') as HTMLButtonElement).click();
        expect(gameService.state()!.rules).toEqual({ judgmentNotice: true, logPasses: true, partnerReward: true });
      });

      it('keeps the Kingdom Wars deck when Identity is clicked with the Identity flag off', async () => {
        const { fixture, el, gameService } = await create();
        pickSeats(fixture, el, 4);
        clickIdentity(fixture, el);
        (el.querySelector('button.start') as HTMLButtonElement).click();
        expect(gameService.state()!.rules).toEqual({ judgmentNotice: true, logPasses: true, partnerReward: true });
      });

      it('sends First Reveal Bonus at 5 seats, and no deck rule for Kingdom Wars', async () => {
        const { fixture, el, gameService } = await create();
        pickSeats(fixture, el, 5);
        clickIdentity(fixture, el);
        (el.querySelector('button.start') as HTMLButtonElement).click();
        expect(gameService.state()!.rules).toEqual({ firstRevealDraw: true, judgmentNotice: true, logPasses: true, partnerReward: true });
      });
    });

    describe('first reveal bonus', () => {
      const pick = (fixture: { detectChanges(): void }, el: HTMLElement, n: number) => {
        ([...el.querySelectorAll('.seats mat-button-toggle button')].find((b) => b.textContent!.trim() === String(n)) as HTMLButtonElement).click();
        fixture.detectChanges();
      };

      it('always shows the checkbox, disabled: unchecked below 5 seats, checked from 5', async () => {
        const { fixture, el } = await create();
        pick(fixture, el, 4);
        expect(el.querySelector('.first-reveal')!.textContent).toContain('First Reveal Bonus');
        expect(el.querySelector('.first-reveal input')).toHaveProperty('checked', false);
        expect(el.querySelector('.first-reveal input')).toHaveProperty('disabled', true);
        pick(fixture, el, 5);
        expect(el.querySelector('.first-reveal input')).toHaveProperty('checked', true);
        expect(el.querySelector('.first-reveal input')).toHaveProperty('disabled', true);
      });

      it('starts a game with the rule on by default at 5 seats', async () => {
        const { fixture, el, gameService } = await create();
        pick(fixture, el, 5);
        (el.querySelector('button.start') as HTMLButtonElement).click();
        expect(gameService.state()!.rules).toEqual({ firstRevealDraw: true, judgmentNotice: true, logPasses: true, partnerReward: true });
      });

      it('cannot be switched off by clicking it', async () => {
        const { fixture, el, gameService } = await create();
        pick(fixture, el, 5);
        (el.querySelector('.first-reveal input') as HTMLInputElement).click();
        fixture.detectChanges();
        expect(el.querySelector('.first-reveal input')).toHaveProperty('checked', true);
        (el.querySelector('button.start') as HTMLButtonElement).click();
        expect(gameService.state()!.rules).toEqual({ firstRevealDraw: true, judgmentNotice: true, logPasses: true, partnerReward: true });
      });

      it('sets no rule below 5 seats', async () => {
        const { fixture, el, gameService } = await create();
        pick(fixture, el, 4);
        (el.querySelector('button.start') as HTMLButtonElement).click();
        expect(gameService.state()!.rules).not.toHaveProperty('firstRevealDraw');
      });
    });

    it('has no mode toggle and starts a game against bots', async () => {
      const { fixture, el, gameService } = await create();
      expect(el.querySelector('.mode')).toBeNull();
      expect(el.querySelector('mat-card-subtitle')).toBeNull();
      const fields = el.querySelectorAll('input.name');
      expect(fields).toHaveLength(1);
      const field = fields[0] as HTMLInputElement;
      field.value = 'Hing';
      field.dispatchEvent(new Event('input'));
      fixture.componentInstance.seatCount.set(5);
      fixture.detectChanges();
      const start = jest.spyOn(gameService, 'startGame');
      (el.querySelector('button.start') as HTMLButtonElement).click();
      expect(start).toHaveBeenCalledWith(5, undefined, ['Hing'], { firstRevealDraw: true }, 'guozhan');
    });

    it('defaults to playing against bots', async () => {
      const { el, gameService } = await create();
      (el.querySelector('button.start') as HTMLButtonElement).click();
      expect(gameService.state()!.players[0].kind).toBe('human');
      expect(gameService.state()!.players.slice(1).every((p) => p.kind === 'bot')).toBe(true);
    });

    it('asks for your name against bots, and names the bots from the pool', async () => {
      const { fixture, el, gameService } = await create();
      const fields = el.querySelectorAll('input.name');
      expect(fields).toHaveLength(1);
      expect(el.querySelector('.names mat-label')!.textContent).toContain('Your Name');
      const yours = fields[0] as HTMLInputElement;
      yours.value = '  Hing ';
      yours.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      (el.querySelector('button.start') as HTMLButtonElement).click();
      expect(gameService.state()!.players.map((p) => p.name)).toEqual(['Hing', expect.stringMatching(/^\[Bot\] /), expect.stringMatching(/^\[Bot\] /), expect.stringMatching(/^\[Bot\] /)]);
    });

    it('has no subtitle and no explanatory lines', async () => {
      const { el } = await create();
      for (const selector of ['mat-card-subtitle', '.how', '.mode-hint', '.generals-dealt', '.rule-hint', '.identity-hint']) expect(el.querySelector(selector)).toBeNull();
      expect(el.textContent).not.toContain('Each seat');
      expect(el.textContent).not.toContain('The first seat');
      expect(el.textContent).not.toContain('You take the first seat');
    });
  });
  describe('Identity', () => {
    async function create(identity: boolean) {
      await TestBed.configureTestingModule({
        imports: [Setup],
        providers: [provideRouter([{ path: 'game', children: [] }]), { provide: FEATURE_FLAGS, useValue: { ...featureFlagsFor(true), identity } }],
      }).compileComponents();
      const fixture = TestBed.createComponent(Setup);
      fixture.detectChanges();
      return { fixture, el: fixture.nativeElement as HTMLElement, gameService: TestBed.inject(GameService) };
    }
    const radio = (el: HTMLElement, label: string) =>
      [...el.querySelectorAll('.deck mat-radio-button')].find((r) => words(r).startsWith(label))!.querySelector('input') as HTMLInputElement;
    const choose = (fixture: { detectChanges(): void }, el: HTMLElement, label: string) => {
      radio(el, label).click();
      fixture.detectChanges();
    };
    const addOns = (el: HTMLElement) => [...el.querySelectorAll('mat-checkbox.add-on')].map((b) => b.textContent!.trim());
    const seatLabels = (el: HTMLElement) => [...el.querySelectorAll('.seats mat-button-toggle')].map((t) => t.textContent!.trim());
    const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i));

    it('with the flag on, Identity is selectable and Start creates an Identity game', async () => {
      const { fixture, el, gameService } = await create(true);
      expect(radio(el, 'Identity').disabled).toBe(false);
      choose(fixture, el, 'Identity');
      (el.querySelector('button.start') as HTMLButtonElement).click();
      const state = gameService.state()!;
      expect(isIdentityState(state)).toBe(true);
      expect(state.seats.every((s) => s.role !== undefined)).toBe(true);
      expect(state.rules).not.toHaveProperty('firstRevealDraw');
    });

    it('choosing Identity moves the seats to 4 to the maximum and clamps a seat count of 2 to 4', async () => {
      const { fixture, el, gameService } = await create(true);
      fixture.componentInstance.seatCount.set(2);
      fixture.detectChanges();
      choose(fixture, el, 'Identity');
      expect(seatLabels(el)).toEqual(range(4, identityMaxSeats(gameService.registry)));
      expect(fixture.componentInstance.seatCount()).toBe(4);
      expect(el.querySelector('.seats mat-button-toggle-checked, .seats .mat-button-toggle-checked')!.textContent!.trim()).toBe('4');
    });

    it('keeps a seat count that is still in range, and clamps one above the Identity maximum', async () => {
      const { fixture, el, gameService } = await create(true);
      fixture.componentInstance.seatCount.set(6);
      fixture.detectChanges();
      choose(fixture, el, 'Identity');
      expect(fixture.componentInstance.seatCount()).toBe(Math.min(6, identityMaxSeats(gameService.registry)));
      fixture.componentInstance.seatCount.set(gameService.maxSeats);
      fixture.detectChanges();
      choose(fixture, el, 'Kingdom Wars');
      fixture.componentInstance.seatCount.set(gameService.maxSeats);
      fixture.detectChanges();
      choose(fixture, el, 'Identity');
      expect(fixture.componentInstance.seatCount()).toBe(identityMaxSeats(gameService.registry));
    });

    it('choosing Guozhan again restores 2 to the maximum', async () => {
      const { fixture, el, gameService } = await create(true);
      choose(fixture, el, 'Identity');
      choose(fixture, el, 'Kingdom Wars');
      expect(seatLabels(el)).toEqual(range(2, gameService.maxSeats));
      expect(fixture.componentInstance.seatCount()).toBe(4);
    });

    it('the Guozhan-only rows are hidden for Identity', async () => {
      const { fixture, el } = await create(true);
      expect(el.querySelector('.first-reveal')).not.toBeNull();
      choose(fixture, el, 'Identity');
      expect(el.querySelector('.first-reveal')).toBeNull();
    });

    it('never starts with an invalid seat count after the deck changes', async () => {
      const { fixture, gameService } = await create(true);
      fixture.componentInstance.seatCount.set(2);
      fixture.componentInstance.modeId.set('identity');
      fixture.componentInstance.startGame();
      expect(gameService.state()!.seats).toHaveLength(4);
    });

    it('offers an OKF checkbox under Identity only, and a ticked one is stored in the game rules', async () => {
      const { fixture, el, gameService } = await create(true);
      expect(addOns(el)).toEqual(['Strategic Advantage', 'Formation', 'Momentum']);
      choose(fixture, el, 'Identity');
      const box = el.querySelector('mat-checkbox.add-on')!;
      expect([...el.querySelectorAll('mat-checkbox.add-on')].map((b) => b.textContent!.trim())).toEqual(['OKF', 'God Generals']);
      (box.querySelector('input') as HTMLInputElement).click();
      fixture.detectChanges();
      (el.querySelector('button.start') as HTMLButtonElement).click();
      expect(gameService.state()!.rules).toMatchObject({ addOnPackIds: ['okf'] });
      expect(isIdentityState(gameService.state()!)).toBe(true);
    });

    it('a ticked God Generals box is stored in the game rules, and a deck change drops it', async () => {
      const { fixture, el, gameService } = await create(true);
      choose(fixture, el, 'Identity');
      const god = [...el.querySelectorAll('mat-checkbox.add-on')].find((b) => b.textContent!.trim() === 'God Generals')!;
      (god.querySelector('input') as HTMLInputElement).click();
      fixture.detectChanges();
      choose(fixture, el, 'Kingdom Wars');
      expect(addOns(el)).toEqual(['Strategic Advantage', 'Formation', 'Momentum']);
      choose(fixture, el, 'Identity');
      (el.querySelector('button.start') as HTMLButtonElement).click();
      expect(gameService.state()!.rules).toMatchObject({ addOnPackIds: ['god'] });
    });

    it('a ticked Strategic Advantage box is stored in the Guozhan game rules', async () => {
      const { fixture, el, gameService } = await create(true);
      expect(addOns(el)).toEqual(['Strategic Advantage', 'Formation', 'Momentum']);
      (el.querySelector('mat-checkbox.add-on input') as HTMLInputElement).click();
      fixture.detectChanges();
      (el.querySelector('button.start') as HTMLButtonElement).click();
      expect(gameService.state()!.rules).toMatchObject({ addOnPackIds: ['strategicAdvantage'] });
      expect(isIdentityState(gameService.state()!)).toBe(false);
    });

    it('a ticked Formation box starts a game with that pack in its rules', async () => {
      const { fixture, el, gameService } = await create(true);
      const formation = [...el.querySelectorAll('mat-checkbox.add-on')].find((b) => b.textContent!.trim() === 'Formation')!;
      (formation.querySelector('input') as HTMLInputElement).click();
      fixture.detectChanges();
      (el.querySelector('button.start') as HTMLButtonElement).click();
      expect(gameService.state()!.rules!.addOnPackIds).toEqual(['formation']);
    });

    it('a ticked Momentum box starts a game with that pack in its rules', async () => {
      const { fixture, el, gameService } = await create(true);
      const momentum = [...el.querySelectorAll('mat-checkbox.add-on')].find((b) => b.textContent!.trim() === 'Momentum')!;
      (momentum.querySelector('input') as HTMLInputElement).click();
      fixture.detectChanges();
      (el.querySelector('button.start') as HTMLButtonElement).click();
      expect(gameService.state()!.rules!.addOnPackIds).toEqual(['momentum']);
    });

    it('lists Mode and Expansion above Seats', async () => {
      const { fixture, el } = await create(true);
      choose(fixture, el, 'Identity');
      const top = (selector: string) => [...el.querySelectorAll('.label, app-deck-picker .label')].findIndex((e) => e.matches(selector));
      const order = [...el.querySelectorAll('app-deck-picker, .expansion, .seats-field')].map((e) => e.className.split(' ')[0] || e.tagName.toLowerCase());
      expect(order).toEqual(['app-deck-picker', 'expansion', 'field']);
      expect(top('#seat-label')).toBeGreaterThan(top('#expansion-label'));
    });

    it('groups the add-on checkboxes of the chosen mode under Expansion', async () => {
      const { fixture, el } = await create(true);
      expect(el.querySelectorAll('.expansion mat-checkbox.add-on')).toHaveLength(3);
      choose(fixture, el, 'Identity');
      expect(el.querySelector('.expansion .label')!.textContent!.trim()).toBe('Expansion');
      expect(el.querySelectorAll('.expansion mat-checkbox.add-on')).toHaveLength(2);
    });

    describe('Landlord', () => {
      it('lists Landlord as a third mode, and choosing it fixes the seats at 3 and shows the Landlord field', async () => {
        const { fixture, el } = await create(true);
        expect([...el.querySelectorAll('.deck mat-radio-button')]).toHaveLength(4);
        expect(el.querySelector('.landlord-field')).toBeNull();
        choose(fixture, el, 'Landlord');
        expect(seatLabels(el)).toEqual(['3']);
        expect(fixture.componentInstance.seatCount()).toBe(3);
        const choices = [...el.querySelectorAll('.landlord-field mat-radio-button')];
        expect(choices.map(words)).toEqual(['You', 'Random']);
        expect(choices.map((r) => (r.querySelector('input') as HTMLInputElement).checked)).toEqual([true, false]);
        expect(el.querySelector('.first-reveal')).toBeNull();
      });

      it('offers the OKF add-on but not God Generals', async () => {
        const { fixture, el } = await create(true);
        choose(fixture, el, 'Landlord');
        expect([...el.querySelectorAll('mat-checkbox.add-on')].map((b) => b.textContent!.trim())).toEqual(['OKF']);
      });

      it('Start Game with You makes seat-0 the Landlord from the Identity deck', async () => {
        const { fixture, el, gameService } = await create(true);
        choose(fixture, el, 'Landlord');
        const start = jest.spyOn(gameService, 'startGame');
        (el.querySelector('button.start') as HTMLButtonElement).click();
        expect(start).toHaveBeenCalledWith(3, undefined, [''], { deck: 'identity', landlordSeatId: 'seat-0' }, 'landlord');
        expect(gameService.state()!.seats.find((s) => s.id === 'seat-0')!.role).toBe('landlord');
      });

      it('Start Game with Random sends no landlordSeatId', async () => {
        const { fixture, el, gameService } = await create(true);
        choose(fixture, el, 'Landlord');
        (el.querySelectorAll('.landlord-field mat-radio-button input')[1] as HTMLInputElement).click();
        fixture.detectChanges();
        const start = jest.spyOn(gameService, 'startGame');
        (el.querySelector('button.start') as HTMLButtonElement).click();
        expect(start).toHaveBeenCalledWith(3, undefined, [''], { deck: 'identity' }, 'landlord');
      });
    });

    describe('Hulao Gate', () => {
      it('lists Hulao Gate, and choosing it fixes the seats at 4 and shows the Lü Bu field with You chosen', async () => {
        const { fixture, el } = await create(true);
        expect(el.querySelector('.lubu-field')).toBeNull();
        choose(fixture, el, 'Hulao Gate');
        expect(seatLabels(el)).toEqual(['4']);
        expect(fixture.componentInstance.seatCount()).toBe(4);
        expect(words(el.querySelector('.lubu-field .label')!)).toBe('Lü Bu');
        const choices = [...el.querySelectorAll('.lubu-field mat-radio-button')];
        expect(choices.map(words)).toEqual(['You', 'Random']);
        expect(choices.map((r) => (r.querySelector('input') as HTMLInputElement).checked)).toEqual([true, false]);
        expect(el.querySelector('.landlord-field')).toBeNull();
      });

      it('Start Game with You makes seat-0 Lü Bu, from the Identity deck', async () => {
        const { fixture, el, gameService } = await create(true);
        choose(fixture, el, 'Hulao Gate');
        const start = jest.spyOn(gameService, 'startGame');
        (el.querySelector('button.start') as HTMLButtonElement).click();
        expect(start).toHaveBeenCalledWith(4, undefined, [''], { deck: 'identity', lubuSeatId: 'seat-0' }, 'hulao-gate');
        expect(gameService.state()!.seats.find((s) => s.id === 'seat-0')!.role).toBe('lubu');
      });

      it('Start Game with Random sends no lubuSeatId', async () => {
        const { fixture, el, gameService } = await create(true);
        choose(fixture, el, 'Hulao Gate');
        (el.querySelectorAll('.lubu-field mat-radio-button input')[1] as HTMLInputElement).click();
        fixture.detectChanges();
        const start = jest.spyOn(gameService, 'startGame');
        (el.querySelector('button.start') as HTMLButtonElement).click();
        expect(start).toHaveBeenCalledWith(4, undefined, [''], { deck: 'identity' }, 'hulao-gate');
        expect(gameService.state()!.seats.some((s) => s.role === 'lubu')).toBe(true);
      });
    });

    it('badges each deck with its style, with no legend or hint under the radios', async () => {
      const { el } = await create(true);
      const radios = [...el.querySelectorAll('.deck mat-radio-button')].map(words);
      expect(radios).toEqual(['Kingdom Wars Dual General', 'Identity Single General', 'Landlord Single General', 'Hulao Gate Single General']);
      expect(el.querySelector('app-mode-style-legend')).toBeNull();
      expect(el.querySelector('.deck .hint')).toBeNull();
    });

    it('an unticked OKF leaves the game rules without add-on packs, and Kingdom Wars hides it', async () => {
      const { fixture, el, gameService } = await create(true);
      choose(fixture, el, 'Identity');
      (el.querySelector('button.start') as HTMLButtonElement).click();
      expect(gameService.state()!.rules).not.toHaveProperty('addOnPackIds');
      choose(fixture, el, 'Kingdom Wars');
      expect(addOns(el)).toEqual(['Strategic Advantage', 'Formation', 'Momentum']);
    });

    it('maxSeatsFor follows the add-on packs', async () => {
      const { gameService } = await create(true);
      expect(gameService.maxSeatsFor('identity', ['okf'])).toBeGreaterThanOrEqual(gameService.maxSeatsFor('identity'));
    });

    it('with the flag off the Identity option is disabled as today', async () => {
      const { fixture, el } = await create(false);
      expect(radio(el, 'Identity').disabled).toBe(true);
      expect(seatLabels(el)).toEqual(range(2, TestBed.inject(GameService).maxSeats));
      fixture.detectChanges();
    });
  });
});
