import { buildContentRegistry, identityMode } from 'content';
import * as invariants from './invariants';
import { playSkillPass } from './identitySkillPass';

const ctx = { registry: buildContentRegistry(), mode: identityMode };
const ZHU_HUAN = { name: 'Zhu Huan', id: 'zhu-huan', does: 'fires Lure' };

describe('playSkillPass', () => {
  it('stops at the game limit and leaves out what was never seen', () => {
    const pass = playSkillPass(ctx, 'okf', [{ ...ZHU_HUAN, wanted: ['no-such-skill'] }], { firstSeed: 5, maxGames: 2 });
    expect(pass.gamesPlayed).toBe(2);
    expect([...pass.seen.get('zhu-huan')!]).toEqual([]);
  }, 60000);

  it('stops once everything wanted was seen, a named check included', () => {
    const always = { name: 'chosen', seen: () => true };
    const pass = playSkillPass(ctx, 'okf', [{ ...ZHU_HUAN, wanted: [always] }], { maxGames: 200 });
    expect(pass.gamesPlayed).toBeLessThan(200);
    expect([...pass.seen.get('zhu-huan')!]).toEqual(['chosen']);
  }, 120000);

  it('reports a broken invariant and a broken resting state with their seed', () => {
    const final = jest.spyOn(invariants, 'checkInvariants').mockReturnValue(['a lost card']);
    const resting = jest.spyOn(invariants, 'checkRestingState').mockReturnValue(['a stuck queue']);
    try {
      const pass = playSkillPass(ctx, 'okf', [{ ...ZHU_HUAN, wanted: ['no-such-skill'] }], { firstSeed: 7, maxGames: 1 });
      expect(pass.failures).toEqual(['seed 7: a stuck queue; a lost card']);
    } finally {
      final.mockRestore();
      resting.mockRestore();
    }
  }, 60000);
});
