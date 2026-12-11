import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Action, GameState, getLegalActions } from 'engine';
import { GameBoard } from './game-board';
import { GameService } from '../game.service';
import { PlaybackSpeed } from '../playback-speed.service';
import { generalDisplayName, roleDisplayName } from '../labels';
import { setWindowSize } from '../layout.testing';

// Pass and Play of an Identity game: every seat a human, one device. A seat's own role shows on its board once the
// hand-off gate is cleared, with the Lord's (public); no other living seat's role is ever in the DOM.
const ROLES = ['lord', 'loyalist', 'rebel', 'traitor'] as const;
const NAMES = ['Anh', 'Bao', 'Cuong', 'Duy', 'Giang'];

describe('GameBoard: Identity in Pass and Play', () => {
  let gameService: GameService;

  beforeEach(async () => {
    // The large layout: the Action History tile sits beside the table.
    setWindowSize(1400, 900);
    await TestBed.configureTestingModule({
      imports: [GameBoard],
      providers: [provideRouter([{ path: 'setup', children: [] }])],
    }).compileComponents();
    gameService = TestBed.inject(GameService);
    TestBed.inject(PlaybackSpeed).speed.set('instant');
  });
  afterEach(() => setWindowSize(1024, 768));

  // Five seats deal a Lord, a Loyalist, two Rebels and a Traitor.
  const start = (seed = 7) => gameService.startGame(5, seed, 'pass-and-play', NAMES, { deck: 'identity' });
  const full = (): GameState => gameService.state()!;
  const roleOfSeat = (seatId: string) => full().seats.find((s) => s.id === seatId)!.role!;
  const lordSeat = () => full().seats.find((s) => s.role === 'lord')!.id;
  const roleName = (seatId: string) => roleDisplayName(roleOfSeat(seatId));
  const render = () => {
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    return fixture;
  };
  // The whole page, overlays (dialogs) included.
  const pageText = () => document.body.textContent ?? '';
  const badges = () => [...document.querySelectorAll('app-role-badge .role-badge')].map((b) => b.getAttribute('data-role'));
  const gateUp = () => document.querySelector('app-reveal-gate-overlay') !== null;
  // Every attribute a screen reader or a tooltip may read, so a role cannot hide there either.
  const attributeText = () =>
    [...document.querySelectorAll('[title], [aria-label], [aria-description], [alt]')]
      .map((el) => ['title', 'aria-label', 'aria-description', 'alt'].map((a) => el.getAttribute(a) ?? '').join(' '))
      .join(' ');

  // Each seat in turn chooses its first offered General.
  const finishSelection = () => {
    while (full().phase === 'GeneralSelection') gameService.submit(gameService.legalActions()[0]);
  };
  // The active seat ends its turn: End Phase where offered, else the discards owed, else the first legal action.
  const endTurnOf = (seatId: string, fixture?: { detectChanges(): void }) => {
    for (let i = 0; i < 40 && gameService.activeSeatId() === seatId; i++) {
      const legal = gameService.legalActions();
      const pick = (kind: Action['kind']) => legal.find((a) => a.kind === kind);
      const discards = legal.filter((a) => a.kind === 'DiscardCardAction');
      if (pick('EndPhaseAction')) gameService.submit(pick('EndPhaseAction')!);
      else if (pick('ConfirmRevealsAction')) gameService.submit(pick('ConfirmRevealsAction')!);
      else if (discards.length) gameService.submit(discards[0]);
      else if (pick('PassAction')) gameService.submit(pick('PassAction')!);
      else gameService.submit(legal[0]);
      fixture?.detectChanges();
    }
    expect(gameService.activeSeatId()).not.toBe(seatId);
  };
  // The first seed whose seat A (the one after the Lord's turn) holds a role no other seat holds (the Loyalist or the
  // Traitor), so its name on the page can only be A's. Leaves the game on A's turn, behind the gate.
  const startOnUniqueSeatA = () => {
    for (let seed = 1; seed < 200; seed++) {
      start(seed);
      finishSelection();
      endTurnOf(lordSeat());
      const a = gameService.activeSeatId()!;
      if (full().seats.filter((s) => s.role === roleOfSeat(a)).length === 1) return a;
    }
    throw new Error('no seed found');
  };
  // The full Action History, opened from its tile.
  const historyText = async (fixture: { detectChanges(): void; whenStable(): Promise<unknown> }) => {
    (document.querySelector('app-action-history button.latest') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const dialog = document.querySelector('app-action-history-dialog');
    expect(dialog).not.toBeNull();
    const entries = [...dialog!.querySelectorAll('app-action-history-list li')];
    expect(entries.length).toBeGreaterThan(0);
    return dialog!.textContent!;
  };

  it('behind the gate nothing shows a role', () => {
    start();
    finishSelection();
    expect(gameService.revealedSeatId()).toBeNull();
    render();
    expect(gateUp()).toBe(true);
    expect(document.querySelector('app-reveal-gate-overlay')!.textContent).toContain(`Pass the device to ${NAMES[Number(lordSeat().slice(5))]}`);
    expect(badges()).toEqual([]);
    for (const role of ROLES) {
      expect(pageText()).not.toContain(roleDisplayName(role));
      expect(attributeText()).not.toContain(roleDisplayName(role));
    }
    expect(document.title).not.toMatch(/Lord|Loyalist|Rebel|Traitor/);
  });

  it("after the gate seat A sees its own role and the Lord's, never seat B's", async () => {
    const a = startOnUniqueSeatA();
    expect(a).not.toBe(lordSeat());
    gameService.reveal(a);
    const fixture = render();
    await fixture.whenStable();
    expect(gateUp()).toBe(false);

    expect(badges().sort()).toEqual([roleOfSeat(a), 'lord'].sort());
    const others = full().seats.filter((s) => s.id !== a && s.role !== 'lord' && !s.eliminated);
    expect(others).toHaveLength(3);
    const history = await historyText(fixture);
    for (const other of others) {
      const name = roleName(other.id);
      expect(name).not.toBe(roleName(a));
      expect(pageText()).not.toContain(name);
      expect(attributeText()).not.toContain(name);
      expect(history).not.toContain(name);
    }
  });

  it("when the turn passes to seat B the gate returns and A's role is gone from the DOM", async () => {
    const a = startOnUniqueSeatA();
    gameService.reveal(a);
    const fixture = render();
    await fixture.whenStable();
    expect(document.querySelector(`app-role-badge .role-badge[data-role="${roleOfSeat(a)}"]`)).not.toBeNull();
    expect(pageText()).toContain(roleName(a));

    endTurnOf(a, fixture);
    fixture.detectChanges();
    await fixture.whenStable();
    const b = gameService.activeSeatId()!;
    expect(b).not.toBe(lordSeat());
    expect(gateUp()).toBe(true);
    expect(document.querySelector('app-reveal-gate-overlay')!.textContent).toContain(`Pass the device to ${NAMES[Number(b.slice(5))]}`);
    expect(pageText()).not.toContain(roleName(a));
    expect(attributeText()).not.toContain(roleName(a));
    expect(badges()).toEqual([]);

    gameService.reveal(b);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(gateUp()).toBe(false);
    expect(badges().sort()).toEqual([roleOfSeat(b), 'lord'].sort());
    expect(pageText()).toContain(roleName(b));
    expect(pageText()).not.toContain(roleName(a));
  });

  it('in Pass and Play after the gate the selection screen shows only that seat\'s role and no other role name appears in the DOM', () => {
    start();
    const fixture = render();
    let checked = 0;
    while (full().phase === 'GeneralSelection') {
      const seatId = gameService.activeSeatId()!;
      fixture.detectChanges();
      // Behind the gate: no role at all.
      expect(gateUp()).toBe(true);
      expect(badges()).toEqual([]);
      for (const role of ROLES) {
        expect(pageText()).not.toContain(roleDisplayName(role));
        expect(attributeText()).not.toContain(roleDisplayName(role));
      }
      gameService.reveal(seatId);
      fixture.detectChanges();
      expect(gateUp()).toBe(false);
      // After the gate: this seat's own role, once, on the selection screen.
      expect(badges()).toEqual([roleOfSeat(seatId)]);
      const own = document.querySelector('app-general-selection app-role-badge .role-name.role-you')!;
      expect(own.textContent!.trim()).toBe(`Your Role: ${roleName(seatId)}`);
      // Every other role name is absent (the Lord is public: "The Lord chose …" names it on purpose).
      for (const role of ROLES.filter((r) => r !== roleOfSeat(seatId) && r !== 'lord')) {
        expect(pageText()).not.toContain(roleDisplayName(role));
        expect(attributeText()).not.toContain(roleDisplayName(role));
      }
      checked++;
      gameService.submit(gameService.legalActions()[0]);
    }
    expect(checked).toBe(5);
  });

  it('selection in Pass and Play shows each human their own candidates only, Lord first', () => {
    start();
    const lord = lordSeat();
    // The Lord chooses first: the gate names the Lord, and nobody else has a choice yet.
    expect(gameService.activeSeatId()).toBe(lord);
    const fixture = render();
    expect(gateUp()).toBe(true);
    expect(document.querySelector('app-reveal-gate-overlay')!.textContent).toContain(`Pass the device to ${NAMES[Number(lord.slice(5))]}`);
    for (const seat of full().seats.filter((s) => s.id !== lord)) expect(getLegalActions(full(), seat.id, gameService.registry)).toEqual([]);

    const shownCandidates = () => [...document.querySelectorAll('app-general-selection [data-general-id]')].map((c) => c.getAttribute('data-general-id')!);
    const seen = new Map<string, string[]>();
    const picks = new Map<string, string>();
    const order: string[] = [];
    while (full().phase === 'GeneralSelection') {
      const seatId = gameService.activeSeatId()!;
      order.push(seatId);
      fixture.detectChanges();
      expect(gateUp()).toBe(true);
      expect(document.querySelector('app-general-selection')).toBeNull();
      gameService.reveal(seatId);
      fixture.detectChanges();
      expect(gateUp()).toBe(false);
      const candidates = shownCandidates();
      expect(candidates.sort()).toEqual([...full().generalSelection!.candidates[seatId]].sort());
      seen.set(seatId, candidates);

      const lordPickLine = document.querySelector('app-general-selection .lord-pick');
      if (seatId === lord) {
        expect(lordPickLine).toBeNull();
      } else {
        // The Lord's pick is public; the picks of the seats before this one are not.
        expect(lordPickLine!.textContent!.trim()).toBe(`The Lord chose ${generalDisplayName(picks.get(lord)!)}.`);
        for (const [picker, general] of picks) {
          if (picker !== lord) expect(pageText()).not.toContain(generalDisplayName(general));
        }
      }
      const choice = gameService.legalActions()[0] as Extract<Action, { kind: 'ChooseGeneralsAction' }>;
      picks.set(seatId, choice.mainId);
      gameService.submit(choice);
    }

    expect(order[0]).toBe(lord);
    expect(new Set(order).size).toBe(5);
    // The others were dealt from the same shuffled pool, so no id was shown to two of them. (The Lord's unchosen
    // candidates go back into that pool, so the Lord's set may overlap theirs.)
    const all = [...seen.entries()].filter(([seatId]) => seatId !== lord).flatMap(([, ids]) => ids);
    expect(new Set(all).size).toBe(all.length);
  });
});
