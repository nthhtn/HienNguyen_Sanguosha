import { buildContentRegistry, guozhanMode } from 'content';
import { createGame, getLegalActions, redactStateForSeat, resolve } from 'engine';
import type { Action, GameState } from 'engine';
import type { ChatMessage, GameUpdate, LastGame, ModeOffer, RoomSnapshot, ServerMessage } from 'protocol';
import type { WebSocketLike } from './socket.service';

// Test fixtures for the online screens. `ng build` compiles this file, so it
// must not use Jest APIs; nothing outside tests imports it.

export const ROOM: RoomSnapshot = {
  id: '5b0d6c1e-2f43-4a8e-9a57-0c7d0c4f8e21',
  visibility: 'open',
  status: 'lobby',
  seatCount: 4,
  rules: { firstRevealDraw: true },
  modeId: 'guozhan',
  contentPackIds: ['kingdomWars'],
  hostPlayerId: 'p-ann',
  members: [
    { playerId: 'p-ann', name: 'Ann', kind: 'human', side: null, seatId: null, isRegistered: true, connected: true, botControlled: false },
    { playerId: 'p-bo', name: 'Bo', kind: 'human', side: null, seatId: null, isRegistered: true, connected: true, botControlled: false },
  ],
  lastGame: null,
  seatLimits: { min: 2, max: 8 },
};

// What a development server offers: Guozhan (Kingdom Wars, and the development-only Identity pack) and Identity.
export const MODE_OFFERS: ModeOffer[] = [
  {
    id: 'guozhan',
    style: 'dual',
    packs: [
      { id: 'kingdomWars', developmentOnly: false },
      { id: 'identity', developmentOnly: true },
    ],
    defaultPackId: 'kingdomWars',
    developmentOnly: false,
    seatLimits: { min: 2, max: 8 },
  },
  { id: 'identity', style: 'single', packs: [{ id: 'identity', developmentOnly: true }, { id: 'okf', developmentOnly: true, addOn: true }, { id: 'god', developmentOnly: true, addOn: true }], defaultPackId: 'identity', developmentOnly: true, seatLimits: { min: 4, max: 8 } },
];

// Guozhan as a development server offers it, with the Strategic Advantage add-on beside Kingdom Wars.
export const EXPANSION_OFFERS: ModeOffer[] = MODE_OFFERS.map((offer) =>
  offer.id === 'guozhan' ? { ...offer, packs: [...offer.packs, { id: 'strategicAdvantage', developmentOnly: true, addOn: true }] } : offer
);

// The development-only Landlord mode, as the server offers it: three seats, no add-ons.
export const LANDLORD_OFFER: ModeOffer = { id: 'landlord', style: 'single', packs: [{ id: 'identity', developmentOnly: true }, { id: 'okf', developmentOnly: true, addOn: true }], defaultPackId: 'identity', developmentOnly: true, seatLimits: { min: 3, max: 3 } };

// A full Landlord room in its lobby: Ann (the host) on the Landlord side, Bo and a bot on the Peasants side.
export const LANDLORD_LOBBY: RoomSnapshot = {
  ...ROOM,
  seatCount: 3,
  rules: {},
  modeId: 'landlord',
  contentPackIds: ['identity'],
  seatLimits: { min: 3, max: 3 },
  members: [
    { playerId: 'p-ann', name: 'Ann', kind: 'human', side: 'landlord', seatId: null, isRegistered: true, connected: true, botControlled: false },
    { playerId: 'p-bo', name: 'Bo', kind: 'human', side: 'peasant', seatId: null, isRegistered: true, connected: true, botControlled: false },
    { playerId: 'p-bot', name: 'Bot 1', kind: 'bot', side: 'peasant', seatId: null, isRegistered: false, connected: true, botControlled: false },
  ],
};

export function welcome(room: RoomSnapshot = ROOM, playerId = 'p-ann', game: GameUpdate | null = null, chat: ChatMessage[] = []): ServerMessage {
  const seatId = room.members.find((m) => m.playerId === playerId)?.seatId ?? null;
  return { type: 'welcome', you: { playerId, seatId }, room, game, chat };
}

// A chat message from the named member; `playerId` defaults to "p-" and the lowercased name.
export function chatMessage(id: number, from: string, body: string, playerId = `p-${from.toLowerCase()}`): ChatMessage {
  return { id, from: { playerId, name: from }, body, at: Date.parse('2026-10-15T12:00:00.000Z') + id * 1000 };
}

// A WebSocket the test drives: it records what the app sends, and the test
// plays the server's side.
export class FakeSocket implements WebSocketLike {
  readyState: WebSocket['readyState'] = WebSocket.CONNECTING;
  onopen: WebSocket['onopen'] = null;
  onmessage: WebSocket['onmessage'] = null;
  onclose: WebSocket['onclose'] = null;
  readonly sent: Record<string, unknown>[] = [];
  closedByApp = false;

  constructor(readonly url: string) {}

  send(data: string): void {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }

  close(): void {
    this.closedByApp = true;
    this.readyState = WebSocket.CLOSED;
  }

  serverOpens(): void {
    this.readyState = WebSocket.OPEN;
    this.onopen?.call(this as unknown as WebSocket, new Event('open'));
  }

  serverSends(message: ServerMessage): void {
    this.onmessage?.call(this as unknown as WebSocket, new MessageEvent('message', { data: JSON.stringify(message) }));
  }

  serverCloses(): void {
    this.readyState = WebSocket.CLOSED;
    this.onclose?.call(this as unknown as WebSocket, new CloseEvent('close'));
  }

  // The last request the app sent, as the server would see it.
  get lastSent(): Record<string, unknown> | undefined {
    return this.sent.at(-1);
  }
}

export const GAME_ID = '9a1e7c52-1b0f-4f7e-8d2a-3c4b5d6e7f80';

// ROOM while a two-seat game runs: Ann on seat-0, Bo on seat-1.
export const PLAYING: RoomSnapshot = {
  ...ROOM,
  status: 'playing',
  seatCount: 2,
  members: ROOM.members.map((m, i) => ({ ...m, seatId: `seat-${i}` })),
};

export const LAST_GAME: LastGame = {
  gameId: GAME_ID,
  outcome: 'finished',
  result: { endedAt: 40, winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1'] },
  seats: [
    { seatId: 'seat-0', playerId: 'p-ann', name: 'Ann' },
    { seatId: 'seat-1', playerId: 'p-bo', name: 'Bo' },
  ],
  // Ann (Wei) survived; Bo (Shu) fell.
  finalSeats: [
    { seatId: 'seat-0', kingdom: 'Wei', allegiance: 'kingdom', mainGeneralId: 'cao-cao', deputyGeneralId: 'xiahou-dun', eliminated: false, role: null },
    { seatId: 'seat-1', kingdom: 'Shu', allegiance: 'kingdom', mainGeneralId: 'liu-bei', deputyGeneralId: 'guan-yu', eliminated: true, role: null },
  ],
};

// What Ann (seat-0) is sent in a two-seat game: at the start, when she
// chooses her Generals first, and after she chose (Bo to choose).
export function gameUpdates(): [GameUpdate, GameUpdate];
// With `started`: also the update once both seats have chosen (turn 1, Ann's Start phase, no actions offered yet; it carries the whole log, as a welcome's does), and the server time it was sent at.
export function gameUpdates(started: true): [GameUpdate, GameUpdate, GameUpdate, number];
export function gameUpdates(started?: boolean): [GameUpdate, GameUpdate] | [GameUpdate, GameUpdate, GameUpdate, number] {
  const registry = buildContentRegistry();
  const created = createGame(guozhanMode, registry, ['seat-0', 'seat-1'], 7);
  const opening: GameState = { ...created, players: created.players.map((p) => ({ ...p, kind: 'human' as const, name: p.seatId === 'seat-0' ? 'Ann' : 'Bo' })) };
  const next = resolve(opening, getLegalActions(opening, 'seat-0', registry)[0], { registry, mode: guozhanMode }).state;
  const update = (state: GameState, seq: number, logFrom: number, legalActions: Action[]): GameUpdate => {
    const { rng: _rng, log, ...view } = redactStateForSeat(state, 'seat-0');
    return { gameId: GAME_ID, seq, view, legalActions, logFrom, events: log.slice(logFrom), clock: null, paused: false };
  };
  const first = update(opening, 0, 0, getLegalActions(opening, 'seat-0', registry));
  const second = update(next, 1, opening.log.length, []);
  if (!started) return [first, second];
  const ctx = { registry, mode: guozhanMode };
  const both = resolve(next, getLegalActions(next, 'seat-1', registry)[0], ctx).state;
  return [first, second, update(both, 2, 0, []), 1_000_000];
}

// A mode radio's own words, without its Single General / Dual General badge.
export const modeLabelOf = (radio: Element): string => {
  const copy = radio.cloneNode(true) as Element;
  copy.querySelectorAll('app-mode-style-badge').forEach((badge) => badge.remove());
  return copy.textContent!.trim();
};
