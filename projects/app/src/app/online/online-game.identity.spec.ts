import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { buildContentRegistry, identityMode } from 'content';
import { createGame, getLegalActions, redactStateForSeat, resolve } from 'engine';
import type { Action, GameState } from 'engine';
import type { GameUpdate, LastGame, RoomSnapshot } from 'protocol';
import { OnlineGame } from './online-game';
import { OnlineResult } from './online-result';
import { RemoteDecisionClock, RemoteGameService } from './remote-game.service';
import { SocketService, WEB_SOCKET_FACTORY } from './socket.service';
import { generalDisplayName } from '../labels';
import { FakeSocket, GAME_ID, ROOM, welcome } from './testing';

const registry = buildContentRegistry();
const ctx = { registry, mode: identityMode };
const SEATS = ['seat-0', 'seat-1', 'seat-2', 'seat-3', 'seat-4'];
const ROLE_NAMES: Record<string, string> = { lord: 'Lord', loyalist: 'Loyalist', rebel: 'Rebel', traitor: 'Traitor' };

// A five-seat Identity room: a person on every seat, the Lord wherever the seed puts it.
const ROOM_FIVE: RoomSnapshot = {
  ...ROOM,
  status: 'playing',
  seatCount: 5,
  modeId: 'identity',
  contentPackIds: ['identity'],
  rules: {},
  members: SEATS.map((seatId, i) => ({ playerId: `p-${i}`, name: `P${i}`, kind: 'human' as const, side: null, seatId, isRegistered: true, connected: true, botControlled: false })),
  seatLimits: { min: 4, max: 8 },
};

const opening = (): GameState => {
  const created = createGame(identityMode, registry, SEATS, 7, { deck: 'identity' });
  return { ...created, players: created.players.map((p, i) => ({ ...p, kind: 'human' as const, name: `P${i}` })) };
};

const lordOf = (state: GameState) => state.seats.find((s) => s.role === 'lord')!.id;
const firstOther = (state: GameState, ...except: string[]) => state.seats.find((s) => !except.includes(s.id) && s.role !== 'lord')!.id;

// Everyone chooses their first offered General, the Lord first, to a running game.
function started(): GameState {
  let state = opening();
  while (state.phase === 'GeneralSelection') {
    const seatId = state.generalSelection!.firstSeatId ?? Object.keys(state.generalSelection!.candidates)[0];
    state = resolve(state, getLegalActions(state, seatId, registry)[0], ctx).state;
  }
  return state;
}

// What `seatId` is sent for `state`, as the server would.
function updateFor(state: GameState, seatId: string, seq = 0, logFrom = 0): GameUpdate {
  const { rng: _rng, log, ...view } = redactStateForSeat(state, seatId);
  return { gameId: GAME_ID, seq, view, legalActions: getLegalActions(state, seatId, registry), logFrom, events: log.slice(logFrom), clock: null, paused: false };
}

describe('OnlineGame for Identity', () => {
  let socket: FakeSocket;

  function open(state: GameState, viewer: string, game: GameUpdate = updateFor(state, viewer)) {
    TestBed.configureTestingModule({
      imports: [OnlineGame],
      providers: [
        SocketService,
        RemoteGameService,
        RemoteDecisionClock,
        { provide: WEB_SOCKET_FACTORY, useValue: (url: string) => (socket = new FakeSocket(url)) },
        provideRouter([]),
      ],
    });
    TestBed.inject(RemoteGameService);
    TestBed.inject(SocketService).connect(ROOM.id);
    socket.serverOpens();
    socket.serverSends(welcome(ROOM_FIVE, `p-${SEATS.indexOf(viewer)}`, game));
    const fixture = TestBed.createComponent(OnlineGame);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }
  const badgeRoles = (el: HTMLElement) => [...el.querySelectorAll('.role-badge')].map((b) => b.getAttribute('data-role')).sort();

  it('the online board shows your own role badge and the Lord\'s, and no other living seat\'s role in the DOM', async () => {
    const state = started();
    const viewer = firstOther(state);
    const mine = state.seats.find((s) => s.id === viewer)!.role!;
    const { fixture, el } = open(state, viewer);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('app-game-board')).not.toBeNull();
    // Two badges: yours and the Lord's, and the hidden roles' names appear nowhere.
    expect(badgeRoles(el)).toEqual(['lord', mine].sort());
    const others = state.seats.filter((s) => s.id !== viewer && s.role !== 'lord' && s.role !== mine).map((s) => ROLE_NAMES[s.role!]);
    expect(others.length).toBeGreaterThan(0);
    for (const name of others) expect(el.textContent).not.toContain(name);
    // Nor in an attribute (a badge's aria-label and title carry the role name too).
    for (const role of state.seats.filter((s) => s.id !== viewer && s.role !== 'lord' && s.role !== mine).map((s) => s.role!)) expect(el.innerHTML).not.toContain(`data-role="${role}"`);
  });

  it('a non-Lord human sees the waiting line naming the Lord while the Lord chooses', async () => {
    const state = opening();
    const lord = lordOf(state);
    const viewer = firstOther(state);
    const { fixture, el } = open(state, viewer);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(updateFor(state, viewer).legalActions).toEqual([]);
    expect(el.querySelector('.waiting-line')?.textContent?.trim()).toBe(`Waiting for P${SEATS.indexOf(lord)} to choose a General…`);
    expect(el.querySelector('app-general-selection .confirm')).toBeNull();
    expect(el.querySelector('.waiting-choice app-role-badge')).not.toBeNull();
  });

  it('once the Lord has chosen and this human chose too, the board waits for the other players', async () => {
    const state = opening();
    const lord = lordOf(state);
    const viewer = firstOther(state);
    let chosen = resolve(state, getLegalActions(state, lord, registry)[0], ctx).state;
    chosen = resolve(chosen, getLegalActions(chosen, viewer, registry)[0], ctx).state;
    const { fixture, el } = open(chosen, viewer);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('.waiting-others')).not.toBeNull();
    expect(el.querySelector('.waiting-line')).toBeNull();
  });

  it('a Lord human chooses one General, and the move goes to the server without a Deputy', async () => {
    const state = opening();
    const lord = lordOf(state);
    const { fixture, el } = open(state, lord);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelectorAll('app-general-selection .candidate')).toHaveLength(state.generalSelection!.candidates[lord].length);
    expect(el.querySelector('app-general-selection .slot.deputy')).toBeNull();
    expect(el.querySelector('app-general-selection .slot.one')).not.toBeNull();
    (el.querySelector('app-general-selection .candidate') as HTMLElement).click();
    fixture.detectChanges();
    (el.querySelector('app-general-selection .confirm') as HTMLButtonElement).click();
    const submit = socket.sent.find((m) => m['type'] === 'game.submit')!;
    const action = (submit['actions'] as Action[])[0];
    expect(action.kind).toBe('ChooseGeneralsAction');
    expect(action).not.toHaveProperty('deputyId');
  });

  it('the Lord, once chosen, waits for the others while the board shows the roster', async () => {
    const state = opening();
    const lord = lordOf(state);
    const chosen = resolve(state, getLegalActions(state, lord, registry)[0], ctx).state;
    const { fixture, el } = open(chosen, lord);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('app-general-selection')).toBeNull();
    expect(el.querySelector('.waiting-others')).not.toBeNull();
    expect(el.querySelector('app-selection-roster')).not.toBeNull();
  });

  it('the other seats are not shown the Lord\'s pick on their own screen', async () => {
    const state = opening();
    const lord = lordOf(state);
    const viewer = firstOther(state);
    const chosen = resolve(state, getLegalActions(state, lord, registry)[0], ctx).state;
    const pick = generalDisplayName(chosen.seats.find((s) => s.id === lord)!.generals!.main.generalDefinitionId);
    const { fixture, el } = open(chosen, viewer);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('app-general-selection .lord-pick')).toBeNull();
    expect(el.textContent).not.toContain(pick);
    expect(el.querySelector('app-general-selection .confirm')).not.toBeNull();
  });

  it('a dead seat shows its role badge', async () => {
    const state = started();
    const viewer = firstOther(state);
    const dead = firstOther(state, viewer);
    const fallen: GameState = { ...state, seats: state.seats.map((s) => (s.id === dead ? { ...s, eliminated: true, roleRevealed: true as const, combinedHp: 0 } : s)) };
    const { fixture, el } = open(fallen, viewer);
    await fixture.whenStable();
    fixture.detectChanges();
    const roles = fallen.seats.filter((s) => s.id === viewer || s.role === 'lord' || s.id === dead).map((s) => s.role!);
    expect(badgeRoles(el)).toEqual([...roles].sort());
    expect(badgeRoles(el)).toHaveLength(3);
  });
});

describe('OnlineResult for Identity', () => {
  function render(ending: LastGame, youPlayerId: string | null = null) {
    TestBed.configureTestingModule({ imports: [OnlineResult] });
    const fixture = TestBed.createComponent(OnlineResult);
    fixture.componentRef.setInput('ending', ending);
    fixture.componentRef.setInput('solo', false);
    fixture.componentRef.setInput('youPlayerId', youPlayerId);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  const text = (el: Element | null | undefined) => el?.textContent?.trim();
  const seat = (n: number, role: string, main: string, eliminated: boolean) => ({
    seatId: `seat-${n}`, kingdom: 'Wei' as const, allegiance: null, mainGeneralId: main, deputyGeneralId: null, eliminated, role,
  });
  const IDENTITY_GAME: LastGame = {
    gameId: GAME_ID,
    outcome: 'finished',
    result: { endedAt: 90, winningSide: 'lord', winningSeatIds: ['seat-0', 'seat-1'], losingSeatIds: ['seat-2', 'seat-3'], seatRoles: { 'seat-0': 'lord', 'seat-1': 'loyalist', 'seat-2': 'rebel', 'seat-3': 'traitor' } },
    seats: [0, 1, 2, 3].map((n) => ({ seatId: `seat-${n}`, playerId: `p-${n}`, name: `P${n}` })),
    finalSeats: [seat(0, 'lord', 'cao-cao', false), seat(1, 'loyalist', 'xiahou-dun', true), seat(2, 'rebel', 'liu-bei', true), seat(3, 'traitor', 'guan-yu', true)],
  };

  it('the online result page lists every role in three columns with the winning side marked', () => {
    const el = render(IDENTITY_GAME, 'p-2');
    expect(text(el.querySelector('app-victory-board .headline'))).toBe('The Lord Side Wins');
    expect([...el.querySelectorAll('app-victory-board section.col .title')].map(text)).toEqual(['Lord Side', 'Rebels', 'Traitor']);
    expect([...el.querySelectorAll('app-victory-board section.col[data-winning] .title')].map(text)).toEqual(['Lord Side']);
    expect([...el.querySelectorAll('app-victory-board li.m')].map((m) => [text(m.querySelector('.name')), text(m.querySelector('.role-name'))])).toEqual([
      ['P0', 'Lord'], ['P1', 'Loyalist'], ['P2', 'Rebel'], ['P3', 'Traitor'],
    ]);
    expect([...el.querySelectorAll('app-victory-board li.m')].filter((m) => m.querySelector('.you')).map((m) => text(m.querySelector('.name')))).toEqual(['P2']);
  });

  it('the online result page for a Guozhan game is unchanged: columns by Kingdom, no role badge', () => {
    const guozhan: LastGame = {
      ...IDENTITY_GAME,
      result: { endedAt: 40, winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1'] },
      seats: IDENTITY_GAME.seats.slice(0, 2),
      finalSeats: [
        { seatId: 'seat-0', kingdom: 'Wei', allegiance: 'kingdom', mainGeneralId: 'cao-cao', deputyGeneralId: 'xiahou-dun', eliminated: false, role: null },
        { seatId: 'seat-1', kingdom: 'Shu', allegiance: 'kingdom', mainGeneralId: 'liu-bei', deputyGeneralId: 'guan-yu', eliminated: true, role: null },
      ],
    };
    const el = render(guozhan);
    expect(text(el.querySelector('app-victory-board .headline'))).toBe('Wei wins!');
    expect(el.querySelectorAll('app-role-badge')).toHaveLength(0);
  });
});
