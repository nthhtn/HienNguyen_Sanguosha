import type { GameRules } from 'engine';
import type { GameSeat } from '../persistence/records';
import { landlordSeatFor, roomSetupOf, rulesForSetup, validateSetup } from './setup';
import { markIdentityDevelopmentOnly, restoreIdentityRegistration } from './testing';

const code = (code: string) => expect.objectContaining({ code });
const thrown = (fn: () => unknown): unknown => {
  try {
    fn();
  } catch (err) {
    return err;
  }
  return undefined;
};

describe('room setup', () => {
  afterEach(restoreIdentityRegistration);
  it('a legacy row (no mode, deck identity) reads as guozhan with the identity pack', () => {
    expect(roomSetupOf({ modeId: null, contentPackIds: null, rules: { deck: 'identity' } })).toEqual({ modeId: 'guozhan', contentPackIds: ['identity'] });
  });

  it('a row with no deck reads as guozhan with kingdomWars', () => {
    expect(roomSetupOf({ modeId: null, contentPackIds: null, rules: { firstRevealDraw: true } })).toEqual({ modeId: 'guozhan', contentPackIds: ['kingdomWars'] });
  });

  it('a row with a mode and packs reads as stored', () => {
    expect(roomSetupOf({ modeId: 'identity', contentPackIds: ['identity'], rules: { deck: 'identity' } })).toEqual({ modeId: 'identity', contentPackIds: ['identity'] });
  });

  it('validateSetup defaults to Guozhan and Kingdom Wars', () => {
    expect(validateSetup({}, false)).toEqual({ modeId: 'guozhan', contentPackIds: ['kingdomWars'] });
    expect(validateSetup({}, true)).toEqual({ modeId: 'guozhan', contentPackIds: ['kingdomWars'] });
    expect(validateSetup({ modeId: 'identity' }, false)).toEqual({ modeId: 'identity', contentPackIds: ['identity'] });
    expect(validateSetup({ contentPackIds: ['identity'] }, false)).toEqual({ modeId: 'guozhan', contentPackIds: ['identity'] });
  });

  it('validateSetup refuses an unknown mode, an unaccepted pack and, in production, a development-only Identity', () => {
    markIdentityDevelopmentOnly();
    expect(thrown(() => validateSetup({ modeId: 'chess' }, false))).toEqual(code('unknown_mode'));
    expect(thrown(() => validateSetup({ modeId: 'identity', contentPackIds: ['kingdomWars'] }, false))).toEqual(code('invalid_content_pack'));
    expect(thrown(() => validateSetup({ contentPackIds: ['nope'] }, false))).toEqual(code('invalid_content_pack'));
    expect(thrown(() => validateSetup({ contentPackIds: [] }, false))).toEqual(code('invalid_content_pack'));
    expect(thrown(() => validateSetup({ modeId: 'identity', contentPackIds: ['identity'] }, true))).toEqual(code('mode_not_available'));
    expect(thrown(() => validateSetup({ contentPackIds: ['identity'] }, true))).toEqual(code('mode_not_available'));
  });

  it('rulesForSetup sets deck identity for the Identity mode and leaves firstRevealDraw off at 8 seats', () => {
    expect(rulesForSetup({ modeId: 'identity', contentPackIds: ['identity'] }, { firstRevealDraw: true }, 8)).toEqual({ deck: 'identity' });
  });

  it('rulesForSetup keeps First Reveal from 5 seats for Guozhan', () => {
    const kingdomWars = { modeId: 'guozhan', contentPackIds: ['kingdomWars'] };
    expect(rulesForSetup(kingdomWars, { firstRevealDraw: true }, 4)).toEqual({});
    expect(rulesForSetup(kingdomWars, { firstRevealDraw: false }, 5)).toEqual({ firstRevealDraw: true });
    expect(rulesForSetup({ modeId: 'guozhan', contentPackIds: ['identity'] }, {}, 5)).toEqual({ firstRevealDraw: true, deck: 'identity' });
    expect(rulesForSetup({ modeId: 'guozhan', contentPackIds: ['identity'] }, {}, 3)).toEqual({ deck: 'identity' });
  });

  it('rulesForSetup drops a deck the rules carried: the packs decide it', () => {
    expect(rulesForSetup({ modeId: 'guozhan', contentPackIds: ['kingdomWars'] }, { deck: 'identity' }, 4)).toEqual({});
  });

  it('rulesForSetup stores the add-on packs of an Identity room with okf, and none without', () => {
    expect(rulesForSetup({ modeId: 'identity', contentPackIds: ['identity', 'okf'] }, {}, 6)).toEqual({ deck: 'identity', addOnPackIds: ['okf'] });
    expect(rulesForSetup({ modeId: 'identity', contentPackIds: ['identity'] }, {}, 6)).toEqual({ deck: 'identity' });
  });

  it('rulesForSetup ignores add-on packs a client put in its rules', () => {
    const forged = { addOnPackIds: ['okf'] } as GameRules;
    expect(rulesForSetup({ modeId: 'identity', contentPackIds: ['identity'] }, forged, 6)).toEqual({ deck: 'identity' });
  });

  it('validateSetup accepts okf with Identity in development and refuses it in production', () => {
    expect(validateSetup({ modeId: 'identity', contentPackIds: ['identity', 'okf'] }, false)).toEqual({ modeId: 'identity', contentPackIds: ['identity', 'okf'] });
    expect(thrown(() => validateSetup({ modeId: 'identity', contentPackIds: ['identity', 'okf'] }, true))).toEqual(code('mode_not_available'));
    expect(thrown(() => validateSetup({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'okf'] }, false))).toEqual(code('invalid_content_pack'));
  });

  describe('Landlord choice', () => {
    const landlord = { modeId: 'landlord', contentPackIds: ['identity'] };

    it('rulesForSetup keeps the choice for a Landlord setup and defaults it to host', () => {
      expect(rulesForSetup(landlord, { landlord: 'random' }, 3)).toEqual({ deck: 'identity', landlord: 'random' });
      expect(rulesForSetup(landlord, { landlord: 'host' }, 3)).toEqual({ deck: 'identity', landlord: 'host' });
      expect(rulesForSetup(landlord, {}, 3)).toEqual({ deck: 'identity', landlord: 'host' });
    });

    it('rulesForSetup drops the choice for Identity and Guozhan', () => {
      expect(rulesForSetup({ modeId: 'identity', contentPackIds: ['identity'] }, { landlord: 'host' }, 5)).toEqual({ deck: 'identity' });
      expect(rulesForSetup({ modeId: 'guozhan', contentPackIds: ['kingdomWars'] }, { landlord: 'host' }, 4)).toEqual({});
    });

    const seats: GameSeat[] = [
      { seatId: 'seat-0', roomPlayerId: 'p-bot', name: 'Bot', kind: 'bot' },
      { seatId: 'seat-1', roomPlayerId: 'p-host', name: 'Ann', kind: 'human' },
      { seatId: 'seat-2', roomPlayerId: 'p-bo', name: 'Bo', kind: 'human' },
    ];

    it('landlordSeatFor gives the host seat for host, and nothing for random', () => {
      expect(landlordSeatFor('host', seats, 'p-host', true)).toBe('seat-1');
      expect(landlordSeatFor('random', seats, 'p-host', true)).toBeUndefined();
      expect(landlordSeatFor(undefined, seats, 'p-host', true)).toBeUndefined();
    });

    it('landlordSeatFor falls back to nothing when the host is not playing', () => {
      expect(landlordSeatFor('host', seats, null, true)).toBeUndefined();
      expect(landlordSeatFor('host', seats, 'p-host', false)).toBeUndefined();
      expect(landlordSeatFor('host', seats, 'p-gone', true)).toBeUndefined();
    });
  });
});
