import { MODE_REGISTRATIONS, PACKS } from 'content';
import type { GameUpdate, RoomSnapshot, ServerMessage } from 'protocol';
import { MemberConnection } from './roomService';

// A member connection that records what the room sent it.
export class FakeConnection implements MemberConnection {
  readonly sent: ServerMessage[] = [];
  closed = false;

  send(message: ServerMessage): void {
    this.sent.push(message);
  }

  close(): void {
    this.closed = true;
  }

  last<T extends ServerMessage['type']>(type: T): Extract<ServerMessage, { type: T }> | undefined {
    return [...this.sent].reverse().find((m) => m.type === type) as Extract<ServerMessage, { type: T }> | undefined;
  }

  // The room as this connection last saw it.
  get room(): RoomSnapshot | undefined {
    const message = [...this.sent].reverse().find((m) => m.type === 'room.updated' || m.type === 'welcome');
    return message && (message.type === 'room.updated' || message.type === 'welcome') ? message.room : undefined;
  }

  // The game as this connection last saw it, from a welcome or an update.
  get game(): GameUpdate | undefined {
    for (const message of [...this.sent].reverse()) {
      if (message.type === 'game.update') return message.game;
      if (message.type === 'welcome' && message.game) return message.game;
    }
    return undefined;
  }
}

const identityProduction = { mode: MODE_REGISTRATIONS['identity'].production, pack: PACKS['identity'].production };

// Marks Identity and its pack development-only, as they were before 2026-12-11, so a test of the production gate still
// has a mode to refuse. A spec that calls it puts them back with `afterEach(restoreIdentityRegistration)`.
export function markIdentityDevelopmentOnly(): void {
  MODE_REGISTRATIONS['identity'].production = false;
  PACKS['identity'].production = false;
}

export function restoreIdentityRegistration(): void {
  MODE_REGISTRATIONS['identity'].production = identityProduction.mode;
  PACKS['identity'].production = identityProduction.pack;
}
