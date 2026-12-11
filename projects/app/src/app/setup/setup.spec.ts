import { clearDisplayMode, setWindowSize, stubDisplayMode } from '../layout.testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Router } from '@angular/router';
import { Setup } from './setup';
import { GameService } from '../game.service';
import { identityMaxSeats } from 'content';
import { FEATURE_FLAGS, featureFlagsFor } from '../feature-flags';
import { isIdentityState } from '../identity-state';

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

    it('shows how many Generals each seat is dealt, which changes at 9 seats', async () => {
      const { fixture, el } = await create();
      const hint = () => el.querySelector('.generals-dealt')!.textContent!.trim();
      fixture.componentInstance.seatCount.set(8);
      fixture.detectChanges();
      expect(hint()).toBe('Each seat chooses from 7 Generals.');
      fixture.componentInstance.seatCount.set(9);
      fixture.detectChanges();
      expect(hint()).toBe('Each seat chooses from 5 Generals.');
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
        (radios.find((r) => r.textContent!.trim() === 'Identity')!.querySelector('input') as HTMLInputElement).click();
        fixture.detectChanges();
      };
      const pickSeats = (fixture: { detectChanges(): void }, el: HTMLElement, n: number) => {
        ([...el.querySelectorAll('.seats mat-button-toggle button')].find((b) => b.textContent!.trim() === String(n)) as HTMLButtonElement).click();
        fixture.detectChanges();
      };

      it('offers the deck at every seat count and in both modes', async () => {
        const { fixture, el } = await create();
        for (const n of [2, 4, 5]) {
          pickSeats(fixture, el, n);
          expect([...el.querySelectorAll('.deck mat-radio-button')].map((r) => r.textContent!.trim())).toEqual(['Kingdom Wars', 'Identity']);
        }
        fixture.componentInstance.mode.set('pass-and-play');
        fixture.detectChanges();
        expect(el.querySelectorAll('.deck mat-radio-button')).toHaveLength(2);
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

    it('defaults to playing against bots', async () => {
      const { el, gameService } = await create();
      (el.querySelector('button.start') as HTMLButtonElement).click();
      expect(gameService.mode()).toBe('vs-bots');
      expect(gameService.state()!.players[0].kind).toBe('human');
      expect(gameService.state()!.players.slice(1).every((p) => p.kind === 'bot')).toBe(true);
    });

    it('starts a pass-and-play game when that mode is picked (Review Focus 5)', async () => {
      const { fixture, el, gameService } = await create();
      const passAndPlay = [...el.querySelectorAll('.mode mat-button-toggle button')].find((b) =>
        b.textContent!.includes('Pass and Play')
      ) as HTMLButtonElement;
      passAndPlay.click();
      fixture.detectChanges();
      expect(el.querySelector('.mode-hint')!.textContent).toContain('Passing it between turns');
      (el.querySelector('button.start') as HTMLButtonElement).click();
      expect(gameService.mode()).toBe('pass-and-play');
      expect(gameService.state()!.players.every((p) => p.kind === 'human')).toBe(true);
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

    it('asks for every seat’s name in pass-and-play, and a blank name stays "Seat N"', async () => {
      const { fixture, el, gameService } = await create();
      const passAndPlay = [...el.querySelectorAll('.mode mat-button-toggle button')].find((b) =>
        b.textContent!.includes('Pass and Play')
      ) as HTMLButtonElement;
      passAndPlay.click();
      fixture.detectChanges();
      const fields = [...el.querySelectorAll('input.name')] as HTMLInputElement[];
      expect(fields).toHaveLength(4);
      expect(fields.map((f) => f.placeholder)).toEqual(['Seat 0', 'Seat 1', 'Seat 2', 'Seat 3']);
      fields[0].value = 'Ann';
      fields[0].dispatchEvent(new Event('input'));
      fields[2].value = 'Bo';
      fields[2].dispatchEvent(new Event('input'));
      fixture.detectChanges();
      (el.querySelector('button.start') as HTMLButtonElement).click();
      expect(gameService.state()!.players.map((p) => p.name)).toEqual(['Ann', 'Seat 1', 'Bo', 'Seat 3']);
    });

    it('describes the chosen mode in the card header and how-it-works lines', async () => {
      const { fixture, el } = await create();
      expect(el.querySelector('mat-card-subtitle')!.textContent).toContain('you against computer opponents');
      expect(el.querySelector('.how')!.textContent).not.toContain('Pass the device');
      const passAndPlay = [...el.querySelectorAll('.mode mat-button-toggle button')].find((b) =>
        b.textContent!.includes('Pass and Play')
      ) as HTMLButtonElement;
      passAndPlay.click();
      fixture.detectChanges();
      expect(el.querySelector('mat-card-subtitle')!.textContent).toContain('pass-and-play on one device');
      expect(el.querySelector('.how')!.textContent).toContain('Pass the device');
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
      [...el.querySelectorAll('.deck mat-radio-button')].find((r) => r.textContent!.trim() === label)!.querySelector('input') as HTMLInputElement;
    const choose = (fixture: { detectChanges(): void }, el: HTMLElement, label: string) => {
      radio(el, label).click();
      fixture.detectChanges();
    };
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
      expect(el.querySelector('.generals-dealt')).not.toBeNull();
      expect(el.querySelector('.first-reveal')).not.toBeNull();
      expect(el.querySelector('.identity-hint')).toBeNull();
      choose(fixture, el, 'Identity');
      expect(el.querySelector('.generals-dealt')).toBeNull();
      expect(el.querySelector('.first-reveal')).toBeNull();
      expect(el.querySelector('.rule-hint')).toBeNull();
      expect(el.querySelector('.identity-hint')!.textContent!.trim()).toBe("Only the Lord's role is public, and the Lord chooses a General first.");
      expect(el.querySelector('.how')!.textContent).not.toContain('kingdom');
    });

    it('never starts with an invalid seat count after the deck changes', async () => {
      const { fixture, gameService } = await create(true);
      fixture.componentInstance.seatCount.set(2);
      fixture.componentInstance.deck.set('identity');
      fixture.componentInstance.startGame();
      expect(gameService.state()!.seats).toHaveLength(4);
    });

    it('with the flag off the Identity option is disabled as today', async () => {
      const { fixture, el } = await create(false);
      expect(radio(el, 'Identity').disabled).toBe(true);
      expect(seatLabels(el)).toEqual(range(2, TestBed.inject(GameService).maxSeats));
      expect(el.querySelector('.identity-hint')).toBeNull();
      fixture.detectChanges();
    });
  });
});
