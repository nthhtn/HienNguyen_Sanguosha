import { clearDisplayMode, setWindowSize, stubDisplayMode } from '../layout.testing';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FEATURE_FLAGS, featureFlagsFor } from '../feature-flags';
import { I18n } from '../i18n/i18n.service';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { MatButtonToggle } from '@angular/material/button-toggle';
import { MatCheckbox } from '@angular/material/checkbox';
import { RouterTestingHarness } from '@angular/router/testing';
import { sidesBalanced, sidesOf } from 'content';
import type { ChatMessage, LastGame, RoomMemberView, RoomSnapshot } from 'protocol';
import { BoardChatState } from './board-chat-state.service';
import { ChatService } from './chat.service';
import { LobbyPage } from './lobby-page';
import { LobbyService } from './lobby.service';
import { OnlineGame } from './online-game';
import { RemoteGameService } from './remote-game.service';
import { RoomsService } from './rooms.service';
import { SocketStatus } from './socket.service';
import { LANDLORD_LOBBY, LANDLORD_OFFER, LAST_GAME, MODE_OFFERS, ROOM, modeLabelOf } from './testing';
import { msg, type Msg } from '../i18n/msg';

const MIXED: RoomSnapshot = {
  ...ROOM,
  seatCount: 5,
  members: [
    { playerId: 'p-ann', name: 'Ann', kind: 'human', side: null, seatId: null, isRegistered: true, connected: true, botControlled: false },
    { playerId: 'p-bo', name: 'Bo', kind: 'human', side: null, seatId: null, isRegistered: true, connected: false, botControlled: false },
    { playerId: 'p-gus', name: 'Gus', kind: 'human', side: null, seatId: null, isRegistered: false, connected: true, botControlled: false },
    { playerId: 'p-bot', name: 'Bot 1', kind: 'bot', side: null, seatId: null, isRegistered: false, connected: true, botControlled: false },
  ],
};

function fakeLobby() {
  const room = signal<RoomSnapshot | null>(MIXED);
  const you = signal<string | null>('p-ann');
  const status = signal<SocketStatus>('open');
  const ended = signal<Msg | null>(null);
  const isSolo = signal(false);
  const isHost = computed(() => room()?.hostPlayerId === you());
  const sides = computed(() => sidesOf(room()?.modeId ?? '')?.list ?? null);
  const canArrangeSides = computed(() => isHost() || isSolo());
  return {
    room,
    you,
    status,
    ended,
    isSolo,
    notice: signal<Msg | null>(null),
    error: signal<Msg | null>(null),
    waitingForHost: signal<Msg | null>(null),
    isHost,
    sides,
    sidesReady: computed(() => {
      const list = sides();
      return !list || sidesBalanced(list, room()?.members.map((m) => m.side) ?? []);
    }),
    canArrangeSides,
    canMove: (member: RoomMemberView) => member.playerId === you() || (member.kind === 'bot' && canArrangeSides()),
    setSide: jest.fn(async () => true),
    shuffleSides: jest.fn(async () => true),
    canAct: computed(() => status() === 'open' && ended() === null),
    canStart: computed(() => room()?.status === 'lobby' && (room()?.hostPlayerId === you() || isSolo())),
    start: jest.fn(async () => true),
    open: jest.fn(),
    addBot: jest.fn(async () => true),
    removePlayer: jest.fn(async () => true),
    makeHost: jest.fn(async () => true),
    setRules: jest.fn(async () => true),
    leave: jest.fn(async () => undefined),
  };
}

function fakeGame() {
  return { ending: signal<LastGame | null>(null), playing: signal(false), dismiss: jest.fn() };
}

function fakeChat() {
  return { messages: signal<ChatMessage[]>([]), error: signal<string | null>(null), send: jest.fn(async () => true) };
}

describe('LobbyPage', () => {
  let lobby: ReturnType<typeof fakeLobby>;
  let game: ReturnType<typeof fakeGame>;
  let offers = MODE_OFFERS;

  async function render(identity = true) {
    const rooms = { list: () => ({ rooms: [], seatLimits: { min: 2, max: 8 }, modes: offers }), modes: () => offers, refresh: jest.fn() };
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'rooms/:id', component: LobbyPage }, { path: 'rooms', children: [] }]), { provide: RoomsService, useValue: rooms }, { provide: FEATURE_FLAGS, useValue: { ...featureFlagsFor(identity), identity } }],
    });
    TestBed.overrideComponent(OnlineGame, { set: { imports: [], providers: [], template: '' } });
    TestBed.overrideComponent(LobbyPage, { set: { providers: [{ provide: LobbyService, useValue: lobby }, { provide: RemoteGameService, useValue: game }, { provide: ChatService, useValue: fakeChat() }, BoardChatState] } });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/rooms/${ROOM.id}`, LobbyPage);
    const el = harness.routeNativeElement as HTMLElement;
    const member = (name: string) => [...el.querySelectorAll('li.member')].find((li) => li.querySelector('.name')?.textContent?.trim() === name) as HTMLElement;
    const badges = (name: string) => [...member(name).querySelectorAll('.badge')].map((b) => b.textContent?.trim());
    return { harness, el, member, badges };
  }

  beforeEach(() => {
    lobby = fakeLobby();
    offers = MODE_OFFERS;
    game = fakeGame();
  });

  it('connects to the room in the URL', async () => {
    await render();
    expect(lobby.open).toHaveBeenCalledWith(ROOM.id);
  });

  it('shows the players with Host, You, Guest, Bot and Away badges, and the count', async () => {
    const { el, badges } = await render();
    expect(el.querySelector('mat-card-title')?.textContent).toContain('Lobby');
    expect(el.querySelector('.player-count')?.textContent?.trim()).toBe('4 / 5 Players');
    expect(badges('Ann')).toEqual(['Host', 'You']);
    expect(badges('Bo')).toEqual(['Away']);
    expect(badges('Gus')).toEqual(['Guest']);
    expect(badges('Bot 1')).toEqual(['Bot']);
  });

  it('shows a bot with a name id as [Bot] plus its name in the viewer’s language, with no Bot badge', async () => {
    lobby.room.set({ ...MIXED, members: [...MIXED.members, { playerId: 'p-zc', name: '[Bot] Zhou Cang', botNameId: 'zhou-cang', kind: 'bot', side: null, seatId: null, isRegistered: false, connected: true, botControlled: false }] });
    const { member, badges } = await render();
    expect(badges('[Bot] Zhou Cang')).toEqual([]);
    expect(member('[Bot] Zhou Cang').querySelector('mat-icon')?.textContent?.trim()).toBe('smart_toy');
    const i18n = TestBed.inject(I18n);
    await i18n.setLocale('vi');
    try {
      TestBed.tick();
      expect([...document.querySelectorAll('li.member .name')].map((n) => n.textContent?.trim())).toContain('[Bot] Chu Thương');
    } finally {
      await i18n.setLocale('en');
    }
  });

  it('gives the host Add Bot, Remove for others, and Make Host for registered players only', async () => {
    const { el, member } = await render();
    expect(el.querySelector('button.add-bot')?.textContent).toContain('Add Bot');
    expect(member('Ann').querySelector('button.remove')).toBeNull();
    expect(member('Bo').querySelector('button.make-host')?.textContent).toContain('Make Host');
    expect(member('Gus').querySelector('button.make-host')).toBeNull();
    expect(member('Bot 1').querySelector('button.make-host')).toBeNull();
    expect(member('Bot 1').querySelector('button.remove')?.textContent).toContain('Remove');
  });

  it('sends what the host clicks', async () => {
    const { el, member, harness } = await render();
    (el.querySelector('button.add-bot') as HTMLButtonElement).click();
    (member('Bo').querySelector('button.make-host') as HTMLButtonElement).click();
    (member('Gus').querySelector('button.remove') as HTMLButtonElement).click();
    const six = [...el.querySelectorAll('.seats mat-button-toggle')].find((t) => t.textContent?.trim() === '6')!;
    (six.querySelector('button') as HTMLButtonElement).click();
    harness.detectChanges();
    (el.querySelector('button.leave') as HTMLButtonElement).click();
    expect(lobby.addBot).toHaveBeenCalled();
    expect(lobby.makeHost).toHaveBeenCalledWith('p-bo');
    expect(lobby.removePlayer).toHaveBeenCalledWith('p-gus');
    expect(lobby.setRules).toHaveBeenCalledWith(6, { firstRevealDraw: true }, { modeId: 'guozhan', contentPackIds: ['kingdomWars'] });
    expect(lobby.leave).toHaveBeenCalled();
  });

  it.each([
    ['a Guozhan room with the Identity pack', 'guozhan', 'identity'],
    ['an Identity room', 'identity', 'identity'],
  ])('keeps the mode and pack when the seat count changes in %s', async (_name, modeId, pack) => {
    lobby.room.set({ ...MIXED, modeId, contentPackIds: [pack] });
    const { el, harness } = await render();
    const six = [...el.querySelectorAll('.seats mat-button-toggle')].find((t) => t.textContent?.trim() === '6')!;
    (six.querySelector('button') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(lobby.setRules).toHaveBeenCalledWith(6, { firstRevealDraw: true }, { modeId, contentPackIds: [pack] });
  });

  it('puts the seat toggle back when the server refuses the change', async () => {
    lobby.setRules.mockResolvedValue(false);
    lobby.room.set({ ...MIXED, rules: {}, contentPackIds: ['identity'] });
    const { el, harness } = await render();
    const checked = () => harness.routeDebugElement!.queryAll(By.directive(MatButtonToggle)).filter((t) => (t.componentInstance as MatButtonToggle).checked).map((t) => (t.componentInstance as MatButtonToggle).value);
    harness.detectChanges();
    expect(checked()).toEqual([5]);
    const six = [...el.querySelectorAll('.seats mat-button-toggle')].find((t) => t.textContent?.trim() === '6')!;
    (six.querySelector('button') as HTMLButtonElement).click();
    expect(checked()).toEqual([6]);
    await harness.fixture.whenStable();
    expect(checked()).toEqual([5]);
  });

  it('shows First Reveal Bonus as a disabled checkbox that follows the seat count', async () => {
    const { el, harness } = await render();
    const box = harness.routeDebugElement!.query(By.directive(MatCheckbox)).componentInstance as MatCheckbox;
    expect([box.checked, box.disabled]).toEqual([true, true]);
    (el.querySelector('.first-reveal input') as HTMLInputElement).click();
    expect(box.checked).toBe(true);
    expect(lobby.setRules).not.toHaveBeenCalled();
  });

  const modeRadio = (el: HTMLElement, label: string) => [...el.querySelectorAll('.modes mat-radio-button')].find((r) => modeLabelOf(r) === label)!;

  it('gives the host a mode choice and no pack choice', async () => {
    lobby.room.set({ ...MIXED, rules: { firstRevealDraw: true } });
    const { el } = await render();
    expect(el.querySelector('.modes')).not.toBeNull();
    expect(el.querySelector('.packs')).toBeNull();
  });

  it('the host switches the mode and the lobby sends setRules with the new mode and a seat count inside its limits', async () => {
    lobby.room.set({ ...ROOM, seatCount: 3, rules: {} });
    const { el, harness } = await render();
    (modeRadio(el, 'Identity').querySelector('input') as HTMLInputElement).click();
    harness.detectChanges();
    expect(lobby.setRules).toHaveBeenCalledTimes(1);
    expect(lobby.setRules).toHaveBeenCalledWith(4, {}, { modeId: 'identity', contentPackIds: ['identity'] });
  });

  it('the host ticks OKF in an Identity room and the lobby sends the base pack first, then the add-on', async () => {
    lobby.room.set({ ...MIXED, modeId: 'identity', contentPackIds: ['identity'], rules: {} });
    const { el, harness } = await render();
    (el.querySelector('mat-checkbox.add-on input') as HTMLInputElement).click();
    harness.detectChanges();
    expect(lobby.setRules).toHaveBeenCalledTimes(1);
    expect(lobby.setRules).toHaveBeenCalledWith(MIXED.seatCount, {}, { modeId: 'identity', contentPackIds: ['identity', 'okf'] });
  });

  it('puts the mode choice back when the server refuses the change', async () => {
    lobby.setRules.mockResolvedValue(false);
    lobby.room.set({ ...MIXED, rules: {} });
    const { el, harness } = await render();
    const checked = () => [...el.querySelectorAll('.modes mat-radio-button input')].map((i) => (i as HTMLInputElement).checked);
    (modeRadio(el, 'Identity').querySelector('input') as HTMLInputElement).click();
    harness.detectChanges();
    expect(checked()).toEqual([false, true]);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(checked()).toEqual([true, false]);
  });

  it('shows a non-host the mode and pack the room uses, with no picker', async () => {
    lobby.you.set('p-bo');
    lobby.room.set({ ...MIXED, rules: {}, contentPackIds: ['identity'] });
    const { el } = await render();
    expect(el.querySelector('.rules-summary')?.textContent?.trim()).toBe('5 Seats · Mode: Guozhan · First Reveal Bonus: Off');
    expect(el.querySelector('.picker')).toBeNull();
  });

  it('tells a non-host the add-on packs, and follows the host ticking one', async () => {
    lobby.you.set('p-bo');
    lobby.room.set({ ...MIXED, rules: {}, contentPackIds: ['kingdomWars'] });
    const { el, harness } = await render();
    const summary = () => el.querySelector('.rules-summary')?.textContent?.trim();
    expect(summary()).toBe('5 Seats · Mode: Guozhan · First Reveal Bonus: Off');
    lobby.room.set({ ...MIXED, rules: {}, contentPackIds: ['kingdomWars', 'strategicAdvantage'] });
    harness.detectChanges();
    expect(summary()).toBe('5 Seats · Mode: Guozhan + Strategic Advantage · First Reveal Bonus: Off');
  });

  it('disables the mode choice while the socket is down', async () => {
    lobby.status.set('reconnecting');
    const { el } = await render();
    expect([...el.querySelectorAll('.picker mat-radio-button input')].map((i) => (i as HTMLInputElement).disabled)).toEqual([true, true]);
  });

  it('shows an Identity room without the Guozhan-only rows', async () => {
    lobby.room.set({ ...MIXED, modeId: 'identity', contentPackIds: ['identity'], rules: {} });
    const { el } = await render();
    expect(el.querySelector('.generals-dealt')).toBeNull();
    expect(el.querySelector('.first-reveal')).toBeNull();
    expect([...el.querySelectorAll('.modes mat-radio-button input')].map((i) => (i as HTMLInputElement).checked)).toEqual([false, true]);
  });

  it('a lobby after an Identity game shows the result and the room\'s mode', async () => {
    const identityGame: LastGame = {
      ...LAST_GAME,
      result: { endedAt: 90, winningSide: 'rebel', winningSeatIds: ['seat-1'], losingSeatIds: ['seat-0'], seatRoles: { 'seat-0': 'lord', 'seat-1': 'rebel' } },
      finalSeats: [
        { seatId: 'seat-0', kingdom: 'Wei', allegiance: null, mainGeneralId: 'cao-cao', deputyGeneralId: null, eliminated: true, role: 'lord' },
        { seatId: 'seat-1', kingdom: 'Shu', allegiance: null, mainGeneralId: 'liu-bei', deputyGeneralId: null, eliminated: false, role: 'rebel' },
      ],
    };
    lobby.room.set({ ...MIXED, modeId: 'identity', contentPackIds: ['identity'], rules: {}, lastGame: identityGame });
    game.ending.set(identityGame);
    lobby.you.set('p-bo');
    const { el, harness } = await render();
    expect(el.querySelector('app-online-result')).not.toBeNull();
    expect(el.querySelector('app-online-result .headline')?.textContent?.trim()).toBe('The Rebels Win');
    // Back to the lobby: the room still says what it is.
    game.ending.set(null);
    harness.detectChanges();
    expect(el.querySelector('app-online-result')).toBeNull();
    expect(el.querySelector('.rules-summary')?.textContent?.trim()).toBe('5 Seats · Mode: Identity');
  });

  it('shows the host the room\u2019s own mode, though this build does not offer it, as a radio that cannot be chosen', async () => {
    lobby.room.set({ ...MIXED, modeId: 'identity', contentPackIds: ['identity'], rules: {} });
    const { el } = await render(false);
    const radios = [...el.querySelectorAll('.modes mat-radio-button')];
    expect(radios.map(modeLabelOf)).toEqual(['Guozhan', 'Identity']);
    expect(radios.map((r) => (r.querySelector('input') as HTMLInputElement).checked)).toEqual([false, true]);
    expect(radios.map((r) => (r.querySelector('input') as HTMLInputElement).disabled)).toEqual([false, true]);
  });

  it('offers only Guozhan with the flag off', async () => {
    const { el } = await render(false);
    expect([...el.querySelectorAll('.modes mat-radio-button')].map(modeLabelOf)).toEqual(['Guozhan']);
  });

  it('offers seat counts from the member count up to the limit', async () => {
    const { el } = await render();
    expect([...el.querySelectorAll('.seats mat-button-toggle')].map((t) => t.textContent?.trim())).toEqual(['4', '5', '6', '7', '8']);
    expect(el.querySelector('.first-reveal')?.textContent).toContain('First Reveal Bonus');
  });

  it('disables Add Bot when every seat is taken', async () => {
    lobby.room.set({ ...MIXED, seatCount: 4 });
    const { el } = await render();
    expect((el.querySelector('button.add-bot') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows a non-host the rules, with no host controls', async () => {
    lobby.you.set('p-bo');
    const { el } = await render();
    expect(el.querySelector('.rules-summary')?.textContent?.trim()).toBe('5 Seats · Mode: Guozhan · First Reveal Bonus: On');
    expect(el.querySelector('.picker')).toBeNull();
    expect(el.querySelector('button.add-bot')).toBeNull();
    expect(el.querySelector('button.remove')).toBeNull();
    expect(el.querySelector('.seats')).toBeNull();
    expect(el.querySelector('button.leave')?.textContent).toContain('Leave Room');
  });

  it('shows Reconnecting… and disables actions while the socket is down', async () => {
    lobby.status.set('reconnecting');
    const { el } = await render();
    expect(el.querySelector('.banner.reconnecting')?.textContent?.trim()).toBe('Reconnecting…');
    expect((el.querySelector('button.add-bot') as HTMLButtonElement).disabled).toBe(true);
    expect((el.querySelector('button.leave') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows that the room is waiting for its host', async () => {
    lobby.waitingForHost.set(msg('lobby.waitingForHost', { name: 'Ann' }));
    const { el } = await render();
    expect(el.querySelector('.banner.waiting')?.textContent?.trim()).toBe('Waiting for Ann to return…');
  });

  it('shows why the connection ended, and offers Back to Rooms', async () => {
    lobby.ended.set(msg('room.replaced'));
    const { el } = await render();
    expect(el.querySelector('.banner.ended')?.textContent?.trim()).toBe('This room is open in another tab');
    expect(el.querySelector('a.back')?.getAttribute('href')).toBe('/rooms');
    expect(el.querySelector('button.leave')).toBeNull();
  });

  it('shows the host-change notice and request errors', async () => {
    lobby.notice.set(msg('lobby.nowHost', { name: 'Bo' }));
    lobby.error.set(msg('error.not_host'));
    const { el } = await render();
    expect(el.querySelector('.notice')?.textContent?.trim()).toBe('Bo is now the host');
    expect(el.querySelector('.error')?.textContent?.trim()).toBe('Only the host can do that');
  });
  it('gives the host Start Game, held back with a hint until every seat is filled', async () => {
    const { el, harness } = await render();
    const start = () => el.querySelector('button.start') as HTMLButtonElement;
    expect(start().textContent).toContain('Start Game');
    expect(start().disabled).toBe(true);
    expect(el.querySelector('.start-hint')?.textContent?.trim()).toBe('Fill every seat to start');
    lobby.room.set({ ...MIXED, seatCount: 4 });
    harness.detectChanges();
    expect(start().disabled).toBe(false);
    expect(el.querySelector('.start-hint')).toBeNull();
    start().click();
    expect(lobby.start).toHaveBeenCalled();
  });

  it('enables Start Game in the installed app on a phone once every seat is filled', async () => {
    stubDisplayMode('fullscreen');
    setWindowSize(915, 412);
    try {
      lobby.room.set({ ...MIXED, seatCount: 4 });
      const { el } = await render();
      expect((el.querySelector('button.start') as HTMLButtonElement).disabled).toBe(false);
    } finally {
      clearDisplayMode();
      setWindowSize(1024, 768);
    }
  });

  it("shows Start Game to a solo room's player, and to no other member", async () => {
    lobby.you.set('p-bo');
    const { el, harness } = await render();
    expect(el.querySelector('button.start')).toBeNull();
    lobby.isSolo.set(true);
    harness.detectChanges();
    expect(el.querySelector('button.start')).not.toBeNull();
  });

  it('shows the board instead of the lobby while the game runs', async () => {
    game.playing.set(true);
    const { el } = await render();
    expect(el.querySelector('app-online-game')).not.toBeNull();
    expect(el.querySelector('.member-list')).toBeNull();
  });

  it('says it is waiting for the game, with no lobby controls, while the room plays without a game to show', async () => {
    lobby.room.set({ ...MIXED, status: 'playing' });
    const { el } = await render();
    expect(el.querySelector('.waiting-for-game')?.textContent?.trim()).toBe('Waiting for the game…');
    expect(el.querySelector('.rules')).toBeNull();
    expect(el.querySelector('.member-list')).toBeNull();
    expect(el.querySelector('button.add-bot')).toBeNull();
    expect(el.querySelector('button.start')).toBeNull();
    expect(el.querySelector('button.leave')?.textContent).toContain('Leave Room');
  });

  it('shows how the last game ended, and Back to Lobby returns to the lobby', async () => {
    game.ending.set(LAST_GAME);
    const { el } = await render();
    expect(el.querySelector('app-online-result mat-card-title')).toBeNull();
    expect(el.querySelector('app-online-result .eyebrow')?.textContent?.trim()).toBe('Game Over');
    expect(el.querySelector('app-online-result .headline')?.textContent?.trim()).toBe('Wei wins!');
    // Ann (p-ann) is the viewer.
    expect(el.querySelector('app-online-result .you')?.closest('.m')?.querySelector('.name')?.textContent?.trim()).toBe('Ann');
    expect(el.querySelector('.member-list')).toBeNull();
    (el.querySelector('button.back-to-lobby') as HTMLButtonElement).click();
    expect(game.dismiss).toHaveBeenCalled();
  });

  it('offers Play Again and Back to Rooms after a solo game', async () => {
    lobby.isSolo.set(true);
    game.ending.set(LAST_GAME);
    const { el } = await render();
    (el.querySelector('button.play-again') as HTMLButtonElement).click();
    expect(lobby.start).toHaveBeenCalled();
    (el.querySelector('button.back-to-rooms') as HTMLButtonElement).click();
    expect(lobby.leave).toHaveBeenCalled();
  });

  it('shows the chat in the lobby of an open room', async () => {
    const { el } = await render();
    expect(el.querySelector('section.chat h3')?.textContent?.trim()).toBe('Chat');
    expect(el.querySelector('section.chat app-chat-panel')).not.toBeNull();
  });

  it('has no chat in a solo room', async () => {
    lobby.isSolo.set(true);
    const { el } = await render();
    expect(el.querySelector('app-chat-panel')).toBeNull();
  });

  it("shows the board's chat button while a game runs, instead of the Lobby's chat", async () => {
    game.playing.set(true);
    const first = await render();
    expect(first.el.querySelector('app-board-chat button.chat-toggle')).not.toBeNull();
    expect(first.el.querySelector('section.chat')).toBeNull();
  });

  it('has no board chat in a solo room', async () => {
    game.playing.set(true);
    lobby.isSolo.set(true);
    const { el } = await render();
    expect(el.querySelector('app-board-chat')).toBeNull();
  });

  describe('Landlord', () => {
    const LANDLORD_ROOM: RoomSnapshot = { ...ROOM, seatCount: 3, modeId: 'landlord', contentPackIds: ['identity'], rules: {}, seatLimits: { min: 3, max: 3 } };

    beforeEach(() => {
      offers = [...MODE_OFFERS, LANDLORD_OFFER];
    });

    it('the host sees no Landlord choice', async () => {
      lobby.room.set(LANDLORD_ROOM);
      const { el } = await render();
      expect(el.querySelector('.landlord-choice')).toBeNull();
    });

    it('switching to Landlord sends no landlord rule', async () => {
      const { el, harness } = await render();
      (modeRadio(el, 'Landlord').querySelector('input') as HTMLInputElement).click();
      harness.detectChanges();
      expect(lobby.setRules).toHaveBeenLastCalledWith(3, { firstRevealDraw: true }, { modeId: 'landlord', contentPackIds: ['identity'] });
    });

    it('a guest summary has no Landlord part', async () => {
      lobby.you.set('p-bo');
      lobby.room.set(LANDLORD_ROOM);
      const { el } = await render();
      expect(el.querySelector('.rules-summary')?.textContent).not.toContain('Landlord:');
      expect(el.querySelector('.landlord-choice')).toBeNull();
    });

    describe('sides', () => {
      const column = (el: HTMLElement, i: number) => el.querySelectorAll('.side-column')[i] as HTMLElement;
      const heading = (el: HTMLElement, i: number) => column(el, i).querySelector('h4')?.textContent?.replace(/\s+/g, ' ').trim();
      const names = (el: HTMLElement, i: number) => [...column(el, i).querySelectorAll('li.member .name')].map((n) => n.textContent?.trim());
      const moveOf = (row: HTMLElement) => row.querySelector('button.move') as HTMLButtonElement | null;
      const bySide = (landlord: string[]): RoomSnapshot => ({ ...LANDLORD_LOBBY, members: LANDLORD_LOBBY.members.map((m) => ({ ...m, side: landlord.includes(m.playerId) ? 'landlord' : 'peasant' })) });
      const solo: RoomSnapshot = {
        ...LANDLORD_LOBBY,
        visibility: 'solo',
        hostPlayerId: null,
        members: [
          { playerId: 'p-bo', name: 'Bo', kind: 'human', side: 'landlord', seatId: null, isRegistered: true, connected: true, botControlled: false },
          { playerId: 'p-b1', name: 'Bot 1', kind: 'bot', side: 'peasant', seatId: null, isRegistered: false, connected: true, botControlled: false },
          { playerId: 'p-b2', name: 'Bot 2', kind: 'bot', side: 'peasant', seatId: null, isRegistered: false, connected: true, botControlled: false },
        ],
      };

      it('shows one column per side, with its count, each member under their side', async () => {
        lobby.room.set({ ...LANDLORD_LOBBY, members: LANDLORD_LOBBY.members.slice(0, 2) });
        const { el } = await render();
        expect(el.querySelectorAll('.side-column').length).toBe(2);
        expect([heading(el, 0), heading(el, 1)]).toEqual(['Landlord 1/1', 'Peasants 1/2']);
        expect(names(el, 0)).toEqual(['Ann']);
        expect(names(el, 1)).toEqual(['Bo']);
        expect(el.querySelector('.member-list')).toBeNull();
      });

      it("gives the viewer's own row a Move button to the other side", async () => {
        lobby.room.set(LANDLORD_LOBBY);
        const { member } = await render();
        const move = moveOf(member('Ann'))!;
        expect(move.textContent?.trim()).toBe('Move to Peasants');
        move.click();
        expect(lobby.setSide).toHaveBeenCalledWith('p-ann', 'peasant');
      });

      it('lets the host move bots, and a guest only themselves', async () => {
        lobby.room.set(LANDLORD_LOBBY);
        const host = await render();
        expect(moveOf(host.member('Bot 1'))?.textContent?.trim()).toBe('Move to Landlord');
        expect(moveOf(host.member('Bo'))).toBeNull();
        expect(host.member('Bot 1').querySelector('button.remove')).not.toBeNull();
        lobby.you.set('p-bo');
        host.harness.detectChanges();
        expect(moveOf(host.member('Bot 1'))).toBeNull();
        expect(moveOf(host.member('Ann'))).toBeNull();
        expect(moveOf(host.member('Bo'))?.textContent?.trim()).toBe('Move to Landlord');
      });

      it('holds Start back with a hint until each side has its number of players', async () => {
        lobby.room.set(bySide(['p-ann', 'p-bo']));
        const { el, harness } = await render();
        const start = () => el.querySelector('button.start') as HTMLButtonElement;
        expect(start().disabled).toBe(true);
        expect(el.querySelector('.start-hint')?.textContent?.trim()).toBe('The Landlord side needs 1 player and the Peasants 2');
        lobby.room.set(LANDLORD_LOBBY);
        harness.detectChanges();
        expect(start().disabled).toBe(false);
        expect(el.querySelector('.start-hint')).toBeNull();
      });

      it('gives the host Shuffle Sides, and a guest none', async () => {
        lobby.room.set(LANDLORD_LOBBY);
        const { el, harness } = await render();
        const shuffle = el.querySelector('button.shuffle-sides') as HTMLButtonElement;
        expect(shuffle.textContent).toContain('Shuffle Sides');
        shuffle.click();
        expect(lobby.shuffleSides).toHaveBeenCalled();
        lobby.you.set('p-bo');
        harness.detectChanges();
        expect(el.querySelector('button.shuffle-sides')).toBeNull();
      });

      it("gives a solo room's player the bots' Move buttons, Shuffle Sides and Start, but no Add Bot", async () => {
        lobby.room.set(solo);
        lobby.you.set('p-bo');
        lobby.isSolo.set(true);
        const { el, member } = await render();
        expect(moveOf(member('Bot 1'))).not.toBeNull();
        expect(moveOf(member('Bot 2'))).not.toBeNull();
        expect(el.querySelector('button.shuffle-sides')).not.toBeNull();
        expect((el.querySelector('button.start') as HTMLButtonElement).disabled).toBe(false);
        expect(el.querySelector('button.add-bot')).toBeNull();
      });

      it('keeps the flat list in an Identity room', async () => {
        lobby.room.set({ ...MIXED, modeId: 'identity', contentPackIds: ['identity'], rules: {} });
        const { el } = await render();
        expect(el.querySelector('.member-list')).not.toBeNull();
        expect(el.querySelector('.side-column')).toBeNull();
        expect(el.querySelector('button.shuffle-sides')).toBeNull();
      });
    });
  });
});
