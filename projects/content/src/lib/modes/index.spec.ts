import { guozhanMode } from './guozhan';
import { identityMode } from './identity';
import { modeForDeck } from './index';

describe('modeForDeck', () => {
  it('maps identity to the Identity mode and everything else to Guozhan', () => {
    expect(modeForDeck('identity')).toBe(identityMode);
    expect(modeForDeck('kingdomWars')).toBe(guozhanMode);
    expect(modeForDeck(undefined)).toBe(guozhanMode);
    expect(modeForDeck('nonsense')).toBe(guozhanMode);
  });
});
