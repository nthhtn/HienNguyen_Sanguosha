import { roomSetupOf, rulesForSetup, validateSetup } from './setup';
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
    expect(rulesForSetup({ modeId: 'identity', contentPackIds: ['identity'] }, 8)).toEqual({ deck: 'identity' });
  });

  it('rulesForSetup keeps First Reveal from 5 seats for Guozhan', () => {
    const kingdomWars = { modeId: 'guozhan', contentPackIds: ['kingdomWars'] };
    expect(rulesForSetup(kingdomWars, 4)).toEqual({});
    expect(rulesForSetup(kingdomWars, 5)).toEqual({ firstRevealDraw: true });
    expect(rulesForSetup({ modeId: 'guozhan', contentPackIds: ['identity'] }, 5)).toEqual({ firstRevealDraw: true, deck: 'identity' });
    expect(rulesForSetup({ modeId: 'guozhan', contentPackIds: ['identity'] }, 3)).toEqual({ deck: 'identity' });
  });

  it('rulesForSetup stores the add-on packs of an Identity room with okf, and none without', () => {
    expect(rulesForSetup({ modeId: 'identity', contentPackIds: ['identity', 'okf'] }, 6)).toEqual({ deck: 'identity', addOnPackIds: ['okf'] });
    expect(rulesForSetup({ modeId: 'identity', contentPackIds: ['identity'] }, 6)).toEqual({ deck: 'identity' });
  });

  it('rulesForSetup stores the Strategic Advantage add-on of a Kingdom Wars room, and no deck', () => {
    expect(rulesForSetup({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage'] }, 4)).toEqual({ addOnPackIds: ['strategicAdvantage'] });
    expect(rulesForSetup({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage', 'formation', 'momentum'] }, 4)).toEqual({ addOnPackIds: ['strategicAdvantage', 'formation', 'momentum'] });
  });

  it('validateSetup accepts okf with Identity in production too, and refuses god there', () => {
    expect(validateSetup({ modeId: 'identity', contentPackIds: ['identity', 'okf'] }, false)).toEqual({ modeId: 'identity', contentPackIds: ['identity', 'okf'] });
    expect(validateSetup({ modeId: 'identity', contentPackIds: ['identity', 'okf'] }, true)).toEqual({ modeId: 'identity', contentPackIds: ['identity', 'okf'] });
    expect(thrown(() => validateSetup({ modeId: 'identity', contentPackIds: ['identity', 'god'] }, true))).toEqual(code('mode_not_available'));
    expect(thrown(() => validateSetup({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'okf'] }, false))).toEqual(code('invalid_content_pack'));
  });
});
