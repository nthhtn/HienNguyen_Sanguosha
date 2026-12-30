import type { GameState } from 'engine';
import { card, harness, hp, table } from '../generals/skills.testing';
import { addFormationGenerals } from '../shared/formation.testing';

const h = harness();
beforeAll(addFormationGenerals);

// seat-a (the stand-in siege skill) and seat-c show Wei round seat-b (Shu); seat-d shows Wu. `from` attacks in its Play Phase
// with the first card, reaching everyone; every seat holds two Shan.
const HANDS = Object.fromEntries(['a', 'b', 'c', 'd'].map((x) => [`seat-${x}:hand`, [card(`${x}-shan1`, 'shan', 'heart', 2), card(`${x}-shan2`, 'shan', 'heart', 3)]]));
const attack = (from: string, to: string, definitionId = 'sha', deputy = 'filler-dong-zhuo'): GameState => {
  const s = table(
    { ...HANDS, [`${from}:hand`]: [card('attack', definitionId), ...HANDS[`${from}:hand`]], [`${from}:equip`]: [card('pommel', 'black-pommel', 'spade', 6)] },
    { owner: from, generals: { 'seat-a': ['t-birds', deputy] }, kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Shu', 'seat-c': 'Wei', 'seat-d': 'Wu' } }
  );
  return h.play(s, 'attack', to);
};
const letter = (seatId: string) => seatId.slice(-1);
// How many Shan `to` gives before the Sha is dodged.
const shanToDodge = (from: string, to: string, deputy?: string) => {
  let s = attack(from, to, 'sha', deputy);
  let given = 0;
  while (s.pendingResponse) s = h.respond(s, `${letter(to)}-shan${++given}`);
  expect(hp(s, to)).toBe(4);
  return given;
};

describe('A Sha at a besieged player (a siege skill)', () => {
  it.each(['seat-a', 'seat-c'])('needs 2 Shan from either besieger (%s)', (from) => {
    expect(shanToDodge(from, 'seat-b')).toBe(2);
  });

  it('is not dodged by one Shan', () => {
    const s = h.pass(h.respond(attack('seat-a', 'seat-b'), 'b-shan1'));
    expect(hp(s, 'seat-b')).toBe(3);
  });

  it('needs 1 from anyone else, and 1 from the besieged player at a besieger', () => {
    expect(shanToDodge('seat-d', 'seat-b')).toBe(1);
    expect(shanToDodge('seat-b', 'seat-a')).toBe(1);
  });

  it('still needs 2 with Matchless as well', () => {
    expect(shanToDodge('seat-a', 'seat-b', 'lu-bu')).toBe(2);
  });

  it('leaves a Duel alone: One Sha a turn', () => {
    let s = attack('seat-a', 'seat-b', 'duel');
    while (s.pendingResponse?.allowedCardIds?.includes('wuxie')) s = h.pass(s);
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b', allowedCardIds: ['sha'], data: { needed: 1 } });
  });
});
