import { GameState, Seat } from '../domain/types';
import { createRng } from '../rng/rng';
import { ContentRegistry, GameModeDefinition, SkillDefinition, SkillTrigger } from '../registry/types';
import { applyEffect } from '../pipeline/effects';
import type { Effect } from '../pipeline/effects';
import { FORMATION_MIN_LIVING, heldSkills, revealBlockedFor, skillOf, skillsInPlay } from './generalSkills';
import { gatherTriggeredSkills } from './triggers';
import { conversionsOf } from '../rules/legality';

const onX = (): SkillTrigger => ({ point: 'after:X', condition: () => true, effect: () => [] });
const iron: SkillDefinition = { id: 'iron', compulsory: true, triggers: [onX()], modifiers: { shaLimit: 2 } };
const hint: SkillDefinition = { id: 'hint', triggers: [onX()] };
const crown: SkillDefinition = { id: 'crown', lord: true, triggers: [onX()] };
const forge: SkillDefinition = { id: 'forge', conversions: [{ id: 'forge', as: 'bolt', cards: 2, when: 'both' }] };
const registry: ContentRegistry = {
  cards: new Map(),
  generals: new Map([
    ['smith', { id: 'smith', kingdom: 'Wei', maxHp: 4, skills: [iron, hint, crown] }],
    ['seer', { id: 'seer', kingdom: 'Wei', maxHp: 3, skills: [forge] }],
  ]),
};
const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };

function table(mainRevealed: boolean, deputyRevealed: boolean, eliminated = false): GameState {
  const seat: Seat = {
    id: 'a', index: 0, kingdom: 'Wei', combinedHp: 3, maxCombinedHp: 3, eliminated,
    generals: { main: { generalDefinitionId: 'smith', revealed: mainRevealed }, deputy: { generalDefinitionId: 'seer', revealed: deputyRevealed } },
    hand: { zoneId: 'a:hand' }, equipped: { zoneId: 'a:equip' }, judgment: { zoneId: 'a:judgment' },
  };
  return {
    seats: [seat], players: [], turn: { turnNumber: 1, ownerSeatId: 'a', extraTurnStack: [] }, phase: 'Play',
    zones: [{ id: 'a:hand', kind: 'hand', ownerSeatId: 'a', cards: [] }, { id: 'a:equip', kind: 'equip', ownerSeatId: 'a', cards: [] }],
    pendingResponse: null, log: [], rng: createRng(1), result: null, generalSelection: null,
  };
}
const owner = (slot: 'main' | 'deputy', skillId: string) => ({ kind: 'general' as const, seatId: 'a', slot, skillId });

describe('skills in play', () => {
  describe('a Lord skill', () => {
    const withRole = (role?: string) => {
      const t = table(true, true);
      if (role) t.seats[0].role = role;
      return t;
    };
    const ids = (t: GameState) => skillsInPlay(t, 'a', registry).map((s) => s.owner.skillId);

    it('is held by a Lord seat', () => {
      expect(ids(withRole('lord'))).toContain('crown');
    });
    it('is not held by a Loyalist seat', () => {
      expect(ids(withRole('loyalist'))).not.toContain('crown');
    });
    it('is not held by a seat with no role', () => {
      expect(ids(withRole())).not.toContain('crown');
    });
  });

  it('a revealed General: every skill but a Lord skill, with no reveal needed', () => {
    expect(skillsInPlay(table(true, true), 'a', registry).map((s) => [s.owner, s.needsReveal])).toEqual([
      [owner('main', 'iron'), false],
      [owner('main', 'hint'), false],
      [owner('deputy', 'forge'), false],
    ]);
  });

  it('a hidden General: compulsory skills are off; the others need a reveal', () => {
    expect(skillsInPlay(table(false, false), 'a', registry).map((s) => [s.owner.skillId, s.needsReveal])).toEqual([
      ['hint', true],
      ['forge', true],
    ]);
  });

  it('with hidden compulsory skills asked for: they are in play, marked, in skill order', () => {
    expect(skillsInPlay(table(false, false), 'a', registry, true).map((s) => [s.owner.skillId, s.needsReveal])).toEqual([
      ['iron', true],
      ['hint', true],
      ['forge', true],
    ]);
  });

  it('a hidden compulsory skill’s before-triggers are gathered, marked compulsory (rewriteEffect asks for them)', () => {
    const before: SkillDefinition = { id: 'guard', compulsory: true, triggers: [{ point: 'before:X', condition: () => true, effect: () => [] }] };
    const withGuard: ContentRegistry = { ...registry, generals: new Map([['smith', { id: 'smith', kingdom: 'Wei', maxHp: 4, skills: [before] }], ['seer', { id: 'seer', kingdom: 'Wei', maxHp: 3, skills: [] }]]) };
    expect(gatherTriggeredSkills(table(false, true), withGuard, mode, 'before:X', {}).map((g) => [g.needsReveal, g.compulsory])).toEqual([[true, true]]);
    expect(gatherTriggeredSkills(table(true, true), withGuard, mode, 'before:X', {}).map((g) => [g.needsReveal, g.compulsory])).toEqual([[undefined, undefined]]);
  });

  it('a Lord skill is never in play, and an eliminated seat has none', () => {
    expect(skillsInPlay(table(true, true), 'a', registry).some((s) => s.skill.lord)).toBe(false);
    expect(skillsInPlay(table(true, true, true), 'a', registry)).toEqual([]);
  });

  it('skillOf finds a skill by its owner, hidden or not', () => {
    expect(skillOf(table(false, false), owner('main', 'iron'), registry)).toBe(iron);
    expect(skillOf(table(false, false), owner('main', 'nope'), registry)).toBeUndefined();
  });

  it('gathers triggers from skills in play only, marking those that need a reveal', () => {
    // A hidden General's compulsory skill is gathered too (to ask for its reveal), though its modifiers stay off.
    const hidden = gatherTriggeredSkills(table(false, true), registry, mode, 'after:X', {});
    expect(hidden.map((g) => [g.owner, g.needsReveal])).toEqual([[owner('main', 'iron'), true], [owner('main', 'hint'), true]]);
    const shown = gatherTriggeredSkills(table(true, true), registry, mode, 'after:X', {});
    expect(shown.map((g) => [g.owner, g.needsReveal])).toEqual([[owner('main', 'iron'), undefined], [owner('main', 'hint'), undefined]]);
  });

  it('a General’s conversions are the seat’s, marked when they need a reveal', () => {
    expect(conversionsOf(table(true, false), 'a', registry)).toEqual([
      { owner: owner('deputy', 'forge'), abilityId: 'forge', conversion: forge.conversions![0], needsReveal: true },
    ]);
    expect(conversionsOf(table(true, true), 'a', registry)[0]).not.toHaveProperty('needsReveal');
  });
});

describe('a skill that blocks other seats’ reveals', () => {
  const femme: SkillDefinition = { id: 'femme', blocksOtherReveals: true };
  const blocking: ContentRegistry = { ...registry, generals: new Map([...registry.generals, ['siren', { id: 'siren', kingdom: 'Qun', maxHp: 3, skills: [femme] }]]) };
  // Seat z holds Siren (Main); seat a holds Smith and Seer, both hidden unless said.
  function room(o: { owner?: string; sirenRevealed?: boolean; aRevealed?: boolean } = {}): GameState {
    const base = table(!!o.aRevealed, false);
    const z: Seat = {
      id: 'z', index: 1, kingdom: 'Qun', combinedHp: 3, maxCombinedHp: 3, eliminated: false,
      generals: { main: { generalDefinitionId: 'siren', revealed: o.sirenRevealed ?? true }, deputy: { generalDefinitionId: 'seer', revealed: false } },
      hand: { zoneId: 'z:hand' }, equipped: { zoneId: 'z:equip' }, judgment: { zoneId: 'z:judgment' },
    };
    return {
      ...base, seats: [...base.seats, z], turn: { ...base.turn, ownerSeatId: o.owner ?? 'z' },
      zones: [...base.zones, { id: 'z:hand', kind: 'hand', ownerSeatId: 'z', cards: [] }, { id: 'z:equip', kind: 'equip', ownerSeatId: 'z', cards: [] }],
    };
  }

  it('blocks another seat during the holder’s turn while the holder’s General is revealed', () => {
    expect(revealBlockedFor(room(), 'a', blocking)).toBe(true);
  });

  it('never blocks the holder itself', () => {
    expect(revealBlockedFor(room(), 'z', blocking)).toBe(false);
  });

  it('does nothing while the holder’s General is hidden', () => {
    expect(revealBlockedFor(room({ sirenRevealed: false }), 'a', blocking)).toBe(false);
  });

  it('does nothing in another seat’s turn', () => {
    expect(revealBlockedFor(room({ owner: 'a' }), 'a', blocking)).toBe(false);
  });

  it('does nothing while the holder’s General has lost its skills', () => {
    const s = room();
    expect(revealBlockedFor({ ...s, seats: s.seats.map((x) => (x.id === 'z' ? { ...x, silencedSlots: ['main' as const] } : x)) }, 'a', blocking)).toBe(false);
  });

  it('blocks a seat named by a reveal block, in its own turn too, until every such block ends', () => {
    let s = room({ owner: 'a', sirenRevealed: false });
    const apply = (effect: Effect) => { s = applyEffect(s, effect).state; };
    apply({ kind: 'BlockRevealsEffect', key: 'k1', seatIds: ['z'] });
    expect(revealBlockedFor(s, 'a', blocking)).toBe(false);
    apply({ kind: 'BlockRevealsEffect', key: 'k1', seatIds: ['a'] });
    apply({ kind: 'BlockRevealsEffect', key: 'k2', seatIds: ['a'] });
    expect(s.turn.revealBlocks).toEqual([{ key: 'k1', seatIds: ['z', 'a'] }, { key: 'k2', seatIds: ['a'] }]);
    expect(skillsInPlay(s, 'a', blocking, true)).toEqual([]);
    apply({ kind: 'UnblockRevealsEffect', key: 'k1' });
    expect(revealBlockedFor(s, 'a', blocking)).toBe(true);
    expect(revealBlockedFor(s, 'z', blocking)).toBe(false);
    apply({ kind: 'UnblockRevealsEffect', key: 'k2' });
    expect(revealBlockedFor(s, 'a', blocking)).toBe(false);
    expect('revealBlocks' in s.turn).toBe(false);
  });

  it('a blocked seat’s hidden Generals offer nothing: no skill, conversion or trigger that would reveal', () => {
    const s = room();
    expect(skillsInPlay(s, 'a', blocking)).toEqual([]);
    expect(skillsInPlay(s, 'a', blocking, true)).toEqual([]);
    expect(conversionsOf(s, 'a', blocking)).toEqual([]);
    expect(gatherTriggeredSkills(s, blocking, mode, 'after:X', {}).filter((g) => g.owner?.seatId === 'a')).toEqual([]);
  });

  it('a blocked seat’s revealed Generals keep their skills', () => {
    expect(skillsInPlay(room({ aRevealed: true }), 'a', blocking).map((x) => x.owner.skillId)).toEqual(['iron', 'hint']);
  });
});

describe.each(['main', 'deputy'] as const)('a %s-only skill', (tied) => {
  const other = tied === 'main' ? 'deputy' : 'main';
  const sited: SkillDefinition = { id: 'sited', slotOnly: tied };
  const plain: SkillDefinition = { id: 'plain' };
  const withTied: ContentRegistry = { ...registry, generals: new Map([['pair', { id: 'pair', kingdom: 'Wei', maxHp: 4, skills: [sited, plain] }]]) };
  // Seat a holds Pair in `slot` (and in no other).
  function seated(slot: 'main' | 'deputy', revealed = true): GameState {
    const t = table(true, true);
    const pair = { generalDefinitionId: 'pair', revealed };
    const none = { generalDefinitionId: 'none', revealed: true };
    t.seats[0].generals = slot === 'main' ? { main: pair, deputy: none } : { main: none, deputy: pair };
    return t;
  }
  const inPlay = (t: GameState) => skillsInPlay(t, 'a', withTied).map((s) => s.owner.skillId);
  const held = (t: GameState) => heldSkills(t, 'a', withTied).map((s) => s.owner.skillId);

  it(`exists in the ${tied} slot, and not in the ${other} slot`, () => {
    expect(inPlay(seated(tied))).toEqual(['sited', 'plain']);
    expect(held(seated(tied))).toEqual(['sited', 'plain']);
    expect(skillOf(seated(tied), owner(tied, 'sited'), withTied)).toBe(sited);
    expect(inPlay(seated(other))).toEqual(['plain']);
    expect(held(seated(other))).toEqual(['plain']);
    expect(skillOf(seated(other), owner(other, 'sited'), withTied)).toBeUndefined();
  });

  it('is never offered from a hidden General in the wrong slot, so it cannot reveal the General', () => {
    expect(skillsInPlay(seated(other, false), 'a', withTied, true).map((s) => s.owner.skillId)).toEqual(['plain']);
    expect(skillsInPlay(seated(tied, false), 'a', withTied, true).map((s) => s.owner.skillId)).toEqual(['sited', 'plain']);
  });
});

describe('a formation skill', () => {
  const row: SkillDefinition = { id: 'row', formation: 'row' };
  const withRow: ContentRegistry = { ...registry, generals: new Map([['captain', { id: 'captain', kingdom: 'Wei', maxHp: 4, skills: [row, { ...row, id: 'locked-row', compulsory: true }, { id: 'plain' }] }]]) };
  // Seat a holds Captain among `living` living seats of 5.
  function seated(living: number, revealed = true): GameState {
    const t = table(true, true);
    const none = { generalDefinitionId: 'none', revealed: true };
    t.seats[0].generals = { main: { generalDefinitionId: 'captain', revealed }, deputy: none };
    return { ...t, seats: ['a', 'b', 'c', 'd', 'e'].map((id, index) => ({ ...t.seats[0], id, index, eliminated: index >= living, ...(id === 'a' ? {} : { generals: { main: none, deputy: none } }) })) };
  }
  const inPlay = (t: GameState, withHidden = false) => skillsInPlay(t, 'a', withRow, withHidden).map((s) => s.owner.skillId);

  it('is in play with 4 alive, one of them away or not, and not with 3', () => {
    const four = seated(FORMATION_MIN_LIVING);
    expect(inPlay(four)).toEqual(['row', 'locked-row', 'plain']);
    expect(inPlay({ ...four, turn: { ...four.turn, away: ['b'] } })).toEqual(['row', 'locked-row', 'plain']);
    expect(inPlay(seated(FORMATION_MIN_LIVING - 1))).toEqual(['plain']);
  });

  it('is never offered from a face-down General, so it never asks to reveal it', () => {
    expect(inPlay(seated(5, false))).toEqual(['plain']);
    expect(inPlay(seated(5, false), true)).toEqual(['plain']);
  });
});

describe('a skill the player holds', () => {
  const lore: SkillDefinition = { id: 'lore', compulsory: true, triggers: [onX()] };
  const withLore: ContentRegistry = { ...registry, skills: new Map([['lore', lore]]) };
  const holding = (change: Partial<Seat> = {}, ofPlayer = true, shown = false): GameState => {
    const t = table(shown, shown);
    return { ...t, seats: t.seats.map((s) => ({ ...s, gainedSkills: [{ slot: 'main' as const, skillId: 'lore', ...(ofPlayer ? { ofPlayer: true as const } : {}) }], ...change })) };
  };
  const inPlay = (t: GameState) => skillsInPlay(t, 'a', withLore, true).filter((s) => s.skill.id === 'lore').map((s) => [s.owner, s.needsReveal]);
  const soldier = { generalDefinitionId: 'soldier', revealed: true as const, removed: 'smith' };

  it.each<[string, Partial<Seat>]>([
    ['both Generals face down', {}],
    ['its slot’s General silenced', { silencedSlots: ['main', 'deputy'] }],
    ['its slot’s General removed', { generals: { main: soldier, deputy: { generalDefinitionId: 'seer', revealed: false } } }],
    ['the skill lost by a General of that slot', { lostSkills: [{ slot: 'main', skillId: 'lore' }] }],
  ])('is in play, held and found, with no reveal: %s', (_name, change) => {
    const t = holding(change);
    expect(inPlay(t)).toEqual([[owner('main', 'lore'), false]]);
    expect(skillsInPlay(t, 'a', withLore).some((s) => s.skill.id === 'lore')).toBe(true);
    expect(skillOf(t, owner('main', 'lore'), withLore)).toBe(lore);
    expect(heldSkills(t, 'a', withLore).filter((h) => h.skill.id === 'lore')).toHaveLength(1);
  });

  it('works while the seat may not reveal', () => {
    const t = holding();
    expect(inPlay({ ...t, turn: { ...t.turn, revealBlocks: [{ key: 'k', seatIds: ['a'] }] } })).toHaveLength(1);
  });

  it('is off for a seat that is out, or lost every skill', () => {
    expect(inPlay(holding({ eliminated: true }))).toEqual([]);
    expect(inPlay(holding({ silenced: true }))).toEqual([]);
    expect(skillOf(holding({ silenced: true }), owner('main', 'lore'), withLore)).toBeUndefined();
  });

  it('one a General gained is as before: hidden and silenced with it', () => {
    expect(inPlay(holding({}, false))).toEqual([[owner('main', 'lore'), true]]);
    expect(skillsInPlay(holding({}, false), 'a', withLore).some((s) => s.skill.id === 'lore')).toBe(false);
    expect(inPlay(holding({ silencedSlots: ['main'] }, false, true))).toEqual([]);
  });

  it('is gained once whatever the slot, also where a General lost it, and no General’s loss takes it', () => {
    const gain = (slot: 'main' | 'deputy'): Effect => ({ kind: 'GainSkillEffect', seatId: 'a', slot, skillId: 'lore', ofPlayer: true });
    const first = applyEffect({ ...table(false, false), seats: [{ ...table(false, false).seats[0], lostSkills: [{ slot: 'main', skillId: 'lore' }] }] }, gain('main'));
    expect(first.state.seats[0].gainedSkills).toEqual([{ slot: 'main', skillId: 'lore', ofPlayer: true }]);
    expect(first.events).toEqual([{ kind: 'SkillGainedEvent', seatId: 'a', slot: 'main', skillId: 'lore' }]);
    expect(applyEffect(first.state, gain('deputy')).state).toBe(first.state);
    const held = holding();
    expect(applyEffect(held, { kind: 'LoseSkillEffect', seatId: 'a', slot: 'main', skillId: 'lore' }).state).toBe(held);
  });

  it('a General’s gain writes no mark of the player’s', () => {
    const { state } = applyEffect(table(true, true), { kind: 'GainSkillEffect', seatId: 'a', slot: 'main', skillId: 'lore' });
    expect(state.seats[0].gainedSkills).toEqual([{ slot: 'main', skillId: 'lore' }]);
  });

  it('an ask about it reveals nobody', () => {
    const asked = (t: GameState) => applyEffect(t, { kind: 'AskUseEffect', owner: owner('main', 'lore'), abilityId: 'lore', effects: [] }).state.pendingChoice!.options[0];
    expect(asked(holding())).toMatchObject({ shows: { kind: 'use' }, effects: [] });
    expect(asked(holding()).shows).toEqual({ kind: 'use' });
    expect(asked(holding({}, false)).shows).toEqual({ kind: 'use', reveals: 'main' });
  });
});
