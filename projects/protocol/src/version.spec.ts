import { PROTOCOL_VERSION } from './version';

describe('protocol version', () => {
  it('PROTOCOL_VERSION is 6', () => {
    expect(PROTOCOL_VERSION).toBe(6);
  });
});
