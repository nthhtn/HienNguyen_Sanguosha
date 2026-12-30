import { createGame, resolve, advanceToDecision, getActingSeatIds, getLegalActions, redactStateForSeat } from 'engine';
import type { ContentRegistry, GameEvent, GameState } from 'engine';
import { buildContentRegistry } from '../registry';
import { generalPool } from './guozhan';
import { identityMode, identityCandidateCounts, identityMaxSeats, identityPool, identityLordPool, godGenerals, isGodGeneral, IDENTITY_EXCLUDED_GENERAL_IDS, IMPLEMENTED_LORD_SKILL_IDS } from './identity';
import { roleSet } from './identityRules';
import type { IdentityRole } from './identityRules';
import { guozhanMode } from './guozhan';
import { MODES, modeById } from './index';

const seatsOf = (n: number) => Array.from({ length: n }, (_, i) => `seat-${i}`);
const lordOf = (state: GameState) => state.seats.find((s) => s.role === 'lord')!;

// The real registry with the Identity pool cut down to `keep` Generals that have no Lord skill.
function shortRegistry(registry: ContentRegistry, keep: number): ContentRegistry {
  const plain = generalPool(registry, 'identity').filter((id) => !registry.generals.get(id)!.skills.some((s) => s.lord));
  const kept = new Set(plain.slice(0, keep));
  return { cards: registry.cards, generals: new Map([...registry.generals].filter(([id]) => kept.has(id))) };
}

// Every acting seat takes its first legal ChooseGeneralsAction until selection ends.
function chooseAll(state: GameState, registry: ContentRegistry): { state: GameState; lastEvents: GameEvent[] } {
  const ctx = { registry, mode: identityMode };
  let lastEvents: GameEvent[] = [];
  while (state.phase === 'GeneralSelection') {
    const seatId = getActingSeatIds(state)[0];
    const action = getLegalActions(state, seatId, registry).find((a) => a.kind === 'ChooseGeneralsAction')!;
    const result = resolve(state, action, ctx);
    state = result.state;
    lastEvents = result.events;
  }
  return { state, lastEvents };
}

// The Lord takes the first legal pick (which deals everyone else).
function afterLordPick(state: GameState, registry: ContentRegistry, mainId?: string): GameState {
  const lordId = getActingSeatIds(state)[0];
  const action = getLegalActions(state, lordId, registry).find((a) => a.kind === 'ChooseGeneralsAction' && (mainId === undefined || a.mainId === mainId))!;
  return resolve(state, action, { registry, mode: identityMode }).state;
}

describe('Identity mode setup', () => {
  const registry = buildContentRegistry();

  it('has the id identity and implements the nine Lord skills', () => {
    expect(identityMode.id).toBe('identity');
    expect([...IMPLEMENTED_LORD_SKILL_IDS].sort()).toEqual(['amber-sky', 'bloodline', 'escort', 'exaltation', 'fierce-general', 'rescued', 'seem-foolish', 'takeover', 'violent-tyrant']);
  });

  it('setup deals one Lord, the table\'s role set, and reveals only the Lord\'s role', () => {
    for (const n of [4, 5, 6, 7, 8]) {
      const state = createGame(identityMode, registry, seatsOf(n), 7);
      expect(state.seats.map((s) => s.role).sort()).toEqual([...roleSet(n)].sort());
      expect(state.seats.filter((s) => s.role === 'lord')).toHaveLength(1);
      for (const seat of state.seats) {
        if (seat.role === 'lord') expect(seat.roleRevealed).toBe(true);
        else expect(seat.roleRevealed).toBeUndefined();
        expect(seat.allegiance).toBeUndefined();
        expect(seat.generals).toBeNull();
        expect(seat.kingdom).toBe('hidden');
        expect(state.zones.find((z) => z.id === seat.hand.zoneId)!.cards).toHaveLength(4);
      }
      expect(state.phase).toBe('GeneralSelection');
      // The others and the spare Generals are dealt once the Lord has chosen.
      expect(state.spareGenerals).toBeUndefined();
      expect(afterLordPick(state, registry).spareGenerals!.length).toBeGreaterThan(0);
    }
  });

  it('the Lord is dealt every Lord General (each has a Lord skill that works) and 2 others, 11 in all', () => {
    for (const seats of [4, 8]) {
      const state = createGame(identityMode, registry, seatsOf(seats), 11);
      const candidates = state.generalSelection!.candidates[lordOf(state).id];
      expect(candidates).toHaveLength(11);
      const lordSkills = candidates.flatMap((id) => registry.generals.get(id)!.skills.filter((s) => s.lord));
      expect(lordSkills).toHaveLength(9);
      expect(lordSkills.every((s) => IMPLEMENTED_LORD_SKILL_IDS.has(s.id))).toBe(true);
    }
  });

  it('the others are dealt nothing while the Lord chooses, and the deal is secret', () => {
    const state = createGame(identityMode, registry, seatsOf(8), 3);
    const lordId = lordOf(state).id;
    const { candidates } = state.generalSelection!;
    for (const seat of state.seats.filter((s) => s.id !== lordId)) expect(candidates[seat.id]).toEqual([]);
    expect(state.spareGenerals).toBeUndefined();
    expect(state.generalSelection!.laterDeal).toBeDefined();
    expect(redactStateForSeat(state, lordId).generalSelection!.laterDeal).toBeUndefined();
  });

  it('after the Lord chooses, the rest are shuffled and dealt 5 each, the Lord\'s unchosen candidates included', () => {
    const state = createGame(identityMode, registry, seatsOf(8), 3);
    const lordId = lordOf(state).id;
    const offered = state.generalSelection!.candidates[lordId];
    const picked = offered[0];
    const next = afterLordPick(state, registry, picked);
    const { candidates } = next.generalSelection!;
    expect(lordId in candidates).toBe(false);
    for (const seat of next.seats.filter((s) => s.id !== lordId)) expect(candidates[seat.id]).toHaveLength(5);
    const all = Object.values(candidates).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(all).not.toContain(picked);
    // Nothing is held back from the pool but the Lord's pick and the spare Generals.
    expect(all.length + next.spareGenerals!.length).toBeGreaterThanOrEqual(57 - 1 - 3);
    // The same seed deals the same, whichever candidate the Lord picks from.
    const sameSeed = afterLordPick(createGame(identityMode, registry, seatsOf(8), 3), registry, picked);
    expect(sameSeed.generalSelection!.candidates).toEqual(candidates);
  });

  it('others have 3 candidates when the pool is short', () => {
    const short = shortRegistry(registry, 30);
    const state = createGame(identityMode, short, seatsOf(8), 3);
    const lordId = lordOf(state).id;
    expect(state.generalSelection!.candidates[lordId]).toHaveLength(3);
    const { candidates } = afterLordPick(state, short).generalSelection!;
    for (const seat of state.seats.filter((s) => s.id !== lordId)) expect(candidates[seat.id]).toHaveLength(3);
  });

  it('identityCandidateCounts deals 5, then 3, then nothing as the pool shrinks', () => {
    // The others are dealt from the pool less the Lord's one pick.
    expect(identityCandidateCounts(8, 57, 0)).toEqual({ lord: 3, others: 5 });
    expect(identityCandidateCounts(8, 36, 0)).toEqual({ lord: 3, others: 5 });
    expect(identityCandidateCounts(8, 35, 0)).toEqual({ lord: 3, others: 3 });
    expect(identityCandidateCounts(8, 22, 0)).toEqual({ lord: 3, others: 3 });
    expect(identityCandidateCounts(8, 21, 0)).toBeNull();
    // Each implemented Lord General joins the Lord's candidates, with two others.
    expect(identityCandidateCounts(4, 57, 1)).toEqual({ lord: 3, others: 5 });
    expect(identityCandidateCounts(4, 57, 3)).toEqual({ lord: 5, others: 5 });
  });

  it('deals Zuo Ci like any other General: nothing is excluded', () => {
    expect([...IDENTITY_EXCLUDED_GENERAL_IDS]).toEqual([]);
    expect(identityPool(registry)).toHaveLength(57);
    expect(identityPool(registry)).toContain('zuo-ci');
  });

  it('the spare pool is what nobody was dealt, without a General that deals Forms', () => {
    for (const n of [4, 8]) {
      for (let seed = 1; seed <= 10; seed++) {
        const state = afterLordPick(createGame(identityMode, registry, seatsOf(n), seed), registry);
        const dealt = new Set(Object.values(state.generalSelection!.candidates).flat());
        const spare = state.spareGenerals!;
        expect(spare.some((id) => dealt.has(id))).toBe(false);
        expect(new Set(spare).size).toBe(spare.length);
        expect(spare.some((id) => registry.generals.get(id)!.skills.some((sk) => sk.spareGenerals))).toBe(false);
        expect(spare.length + dealt.size).toBeGreaterThanOrEqual(57 - 2);
      }
    }
  });

  it('a seat that chooses Zuo Ci holds 2 Forms, which other viewers see only as a count', () => {
    const start = afterLordPick(createGame(identityMode, registry, seatsOf(5), 4), registry);
    const lordId = lordOf(start).id;
    const other = start.seats.find((s) => s.id !== lordId)!.id;
    const candidates = Object.fromEntries(Object.entries(start.generalSelection!.candidates).map(([id, list]) => [id, list.filter((g) => g !== 'zuo-ci')]));
    candidates[other] = ['zuo-ci', ...candidates[other]];
    const { state } = chooseAll({ ...start, generalSelection: { ...start.generalSelection!, candidates } }, registry);
    const zuoCi = state.seats.find((s) => s.id === other)!;
    expect(zuoCi.forms?.held).toHaveLength(2);
    expect(state.spareGenerals).toHaveLength(start.spareGenerals!.length - 2);
    const forLord = redactStateForSeat(state, lordId).seats.find((s) => s.id === other)!;
    expect(forLord.forms?.held).toHaveLength(2);
    expect(forLord.forms?.held.some((id) => zuoCi.forms!.held.includes(id))).toBe(false);
    expect(redactStateForSeat(state, lordId).spareGenerals).toEqual([]);
  });

  it('with a short spare pool he holds fewer Forms', () => {
    const start = afterLordPick(createGame(identityMode, registry, seatsOf(5), 4), registry);
    const lordId = lordOf(start).id;
    const other = start.seats.find((s) => s.id !== lordId)!.id;
    const candidates = Object.fromEntries(Object.entries(start.generalSelection!.candidates).map(([id, list]) => [id, list.filter((g) => g !== 'zuo-ci')]));
    candidates[other] = ['zuo-ci', ...candidates[other]];
    const { state } = chooseAll({ ...start, spareGenerals: start.spareGenerals!.slice(0, 1), generalSelection: { ...start.generalSelection!, candidates } }, registry);
    expect(state.seats.find((s) => s.id === other)!.forms?.held).toHaveLength(1);
  });

  it('identityMaxSeats is 8 for the real pool and lower for a short one', () => {
    expect(generalPool(registry, 'identity').length).toBe(57);
    expect(identityMaxSeats(registry)).toBe(8);
    expect(identityMode.maxSeats!(registry)).toBe(8);
    // 3 each for the rest, from the pool less the Lord's pick: 20 Generals seat 7.
    expect(identityMaxSeats(shortRegistry(registry, 20))).toBe(7);
    // Not even 4 seats fit: setup always refuses.
    expect(identityMaxSeats(shortRegistry(registry, 8))).toBe(3);
  });

  it('setup throws for 3 seats and for 9', () => {
    expect(() => createGame(identityMode, registry, seatsOf(3), 1)).toThrow(/Identity needs between 4 and 8 seats/);
    expect(() => createGame(identityMode, registry, seatsOf(9), 1)).toThrow(/Identity needs between 4 and 8 seats/);
    expect(() => createGame(identityMode, shortRegistry(registry, 20), seatsOf(8), 1)).toThrow(/Identity needs between 4 and 7 seats/);
  });

  it('turn 1 belongs to the Lord seat wherever it sits', () => {
    const lordIndexes = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const state = createGame(identityMode, registry, seatsOf(5), seed);
      const lord = lordOf(state);
      lordIndexes.add(lord.index);
      expect(state.seats.map((s) => s.id)).toEqual(seatsOf(5));
      expect(state.turn).toEqual({ turnNumber: 1, ownerSeatId: lord.id, extraTurnStack: [] });
    }
    expect(lordIndexes.size).toBeGreaterThan(1);
  });

  it('the selection says what HP bonus the Lord seat will get, so a screen can show the seated HP', () => {
    const at = (seats: number) => {
      const state = createGame(identityMode, registry, seatsOf(seats), 5);
      return { lordId: lordOf(state).id, bonus: state.generalSelection?.hpBonus };
    };
    for (const seats of [5, 6, 8]) {
      const { lordId, bonus } = at(seats);
      expect(bonus).toEqual({ [lordId]: 1 });
    }
    // Below 5 seats the Lord gets nothing.
    expect(at(4).bonus).toBeUndefined();
  });

  it('selection starts with the Lord alone', () => {
    const state = createGame(identityMode, registry, seatsOf(6), 5);
    const lordId = lordOf(state).id;
    expect(state.generalSelection).toMatchObject({ generalsPerSeat: 1, firstSeatId: lordId });
    expect(getActingSeatIds(state)).toEqual([lordId]);
    for (const seat of state.seats.filter((s) => s.id !== lordId)) {
      expect(getLegalActions(state, seat.id, registry).some((a) => a.kind === 'ChooseGeneralsAction')).toBe(false);
    }
  });

  it('after every seat chooses, the Lord has +1 max HP at 5 seats and not at 4', () => {
    for (const [n, bonus] of [[4, 0], [5, 1], [8, 1]] as const) {
      const { state } = chooseAll(createGame(identityMode, registry, seatsOf(n), 9), registry);
      for (const seat of state.seats) {
        const printed = registry.generals.get(seat.generals!.main.generalDefinitionId)!.maxHp;
        const expected = printed + (seat.role === 'lord' ? bonus : 0);
        expect(seat.maxCombinedHp).toBe(expected);
        expect(seat.combinedHp).toBe(expected);
        expect(seat.generals!.deputy).toBeUndefined();
      }
    }
  });

  it('after everyone chose, selection is over and turn 1 starts with the Lord', () => {
    const { state, lastEvents } = chooseAll(createGame(identityMode, registry, seatsOf(5), 13), registry);
    expect(state.generalSelection).toBeNull();
    expect(lastEvents).toContainEqual({ kind: 'PhaseChangedEvent', seatId: lordOf(state).id, phase: 'Start' });
    // resolve carries on from Start and rests in the Lord's Play Phase, or at a Start skill's ask (Zhen Ji's River Goddess).
    if (state.phase === 'Start') expect(state.pendingChoice?.seatId).toBe(lordOf(state).id);
    else expect(state.phase).toBe('Play');
    expect(state.turn.ownerSeatId).toBe(lordOf(state).id);
  });
});

describe('Identity kill rules', () => {
  const registry = buildContentRegistry();
  const ctx = { registry, mode: identityMode };
  const handOf = (state: GameState, seatId: string) => state.zones.find((z) => z.id === state.seats.find((s) => s.id === seatId)!.hand.zoneId)!;
  const equipOf = (state: GameState, seatId: string) => state.zones.find((z) => z.id === state.seats.find((s) => s.id === seatId)!.equipped.zoneId)!;

  // A 5-seat game in the Play phase with the given roles (seat-0 .. seat-4), `dead` seats already out.
  function table(roles: IdentityRole[], dead: string[] = []): GameState {
    const { state } = chooseAll(createGame(identityMode, registry, seatsOf(5), 25), registry);
    // Rest in the Play phase, whatever the first seat's General asked at the start of its turn.
    const { pendingChoice: _asked, ...settled } = state;
    return {
      ...settled,
      phase: 'Play',
      // Seat-0 holds the turn and never dies here, so no later seat's Draw Phase muddies the hand counts.
      turn: { ...settled.turn, ownerSeatId: 'seat-0' },
      seats: state.seats.map((s, i) => ({ ...s, role: roles[i], eliminated: dead.includes(s.id) })),
    };
  }

  // Kill `victimId` through the real dying round: it drops to 0 HP, passes, and is eliminated.
  function kill(state: GameState, victimId: string, killerSeatId?: string): GameState {
    const zeroed = {
      ...state,
      seats: state.seats.map((s) => (s.id === victimId ? { ...s, combinedHp: 0 } : s)),
      resolutionQueue: [
        { kind: 'DyingEffect' as const, seatId: victimId, order: [victimId], rescueCardIds: { any: [], self: [] }, entering: true, ...(killerSeatId ? { killerSeatId } : {}) },
      ],
    };
    let asked = advanceToDecision(zeroed, ctx).state;
    // A dealt General's own question before the dying round (a skill that may fire on the death) is declined.
    for (let i = 0; i < 6 && !asked.pendingResponse && asked.pendingChoice; i++) {
      const choice = asked.pendingChoice;
      asked = advanceToDecision(resolve(asked, { kind: 'ChooseOptionAction', seatId: choice.seatId, choiceId: choice.id, optionId: 'decline' }, ctx).state, ctx).state;
    }
    const pending = asked.pendingResponse!;
    let after = resolve(asked, { kind: 'PassAction', seatId: pending.respondingSeatId, pendingResponseId: pending.id }, ctx).state;
    // A dealt General's own death trigger (Fighting Soul's judgment) is played out: its choice taken, its judgment acknowledged.
    for (let i = 0; i < 8 && (after.pendingChoice || after.judgmentView); i++) {
      after = after.pendingChoice
        ? advanceToDecision(resolve(after, { kind: 'ChooseOptionAction', seatId: after.pendingChoice.seatId, choiceId: after.pendingChoice.id, optionId: after.pendingChoice.options[0].id }, ctx).state, ctx).state
        : advanceToDecision(resolve(after, { kind: 'AcknowledgeJudgmentAction', seatId: after.turn.ownerSeatId } as never, ctx).state, ctx).state;
    }
    return after;
  }

  const roles: IdentityRole[] = ['lord', 'loyalist', 'rebel', 'rebel', 'traitor'];

  it('a Rebel killing a Rebel gets nothing', () => {
    const before = table(roles);
    const after = kill(before, 'seat-2', 'seat-3');
    expect(after.seats.find((s) => s.id === 'seat-2')!.eliminated).toBe(true);
    expect(handOf(after, 'seat-3').cards.length).toBe(handOf(before, 'seat-3').cards.length);
  });

  it('killing a Rebel draws 3 for the killer, unless the killer is a Rebel', () => {
    for (const killerId of ['seat-0', 'seat-1', 'seat-4']) {
      const before = table(roles);
      const after = kill(before, 'seat-2', killerId);
      expect(after.seats.find((s) => s.id === 'seat-2')!.eliminated).toBe(true);
      expect(handOf(after, killerId).cards.length).toBe(handOf(before, killerId).cards.length + 3);
    }
  });

  it('killing a Loyalist or the Traitor gives nothing', () => {
    for (const [victim, killer] of [['seat-1', 'seat-2'], ['seat-4', 'seat-2'], ['seat-4', 'seat-0']] as const) {
      const before = table(roles);
      const after = kill(before, victim, killer);
      expect(after.seats.find((s) => s.id === victim)!.eliminated).toBe(true);
      expect(handOf(after, killer).cards.length).toBe(handOf(before, killer).cards.length);
    }
  });

  it('the Lord killing a Loyalist discards every hand and equipped card', () => {
    const base = table(roles);
    const lordHand = handOf(base, 'seat-0');
    const equipped = lordHand.cards[0];
    const withEquip: GameState = {
      ...base,
      zones: base.zones.map((z) =>
        z.id === lordHand.id ? { ...z, cards: z.cards.slice(1) } : z.id === equipOf(base, 'seat-0').id ? { ...z, cards: [equipped] } : z
      ),
    };
    expect(handOf(withEquip, 'seat-0').cards.length).toBeGreaterThan(0);
    const after = kill(withEquip, 'seat-1', 'seat-0');
    expect(handOf(after, 'seat-0').cards).toHaveLength(0);
    expect(equipOf(after, 'seat-0').cards).toHaveLength(0);
  });

  it('a Rebel killing a Loyalist has no penalty', () => {
    const before = table(roles);
    const after = kill(before, 'seat-1', 'seat-2');
    expect(handOf(after, 'seat-2').cards.length).toBe(handOf(before, 'seat-2').cards.length);
  });

  it('a death with no killer gives no reward and no penalty', () => {
    for (const victim of ['seat-1', 'seat-2', 'seat-4']) {
      const before = table(roles);
      const after = kill(before, victim);
      for (const seat of before.seats.filter((s) => s.id !== victim)) {
        expect(handOf(after, seat.id).cards.length).toBe(handOf(before, seat.id).cards.length);
      }
    }
    // A self-kill is no kill either.
    const before = table(roles);
    const after = kill(before, 'seat-2', 'seat-2');
    expect(after.seats.find((s) => s.id === 'seat-2')!.eliminated).toBe(true);
    for (const seat of before.seats.filter((s) => s.id !== 'seat-2')) {
      expect(handOf(after, seat.id).cards.length).toBe(handOf(before, seat.id).cards.length);
    }
  });

  it('a kill that ends the game pays no reward', () => {
    const before = table(['lord', 'loyalist', 'rebel', 'traitor', 'rebel'], ['seat-3', 'seat-4']);
    const after = kill(before, 'seat-2', 'seat-1');
    expect(after.result).not.toBeNull();
    expect(handOf(after, 'seat-1').cards.length).toBe(handOf(before, 'seat-1').cards.length);
  });

  it('modeById returns guozhan and identity and throws on \'nope\'', () => {
    expect(modeById('guozhan')).toBe(guozhanMode);
    expect(modeById('identity')).toBe(identityMode);
    expect(Object.keys(MODES).sort()).toEqual(['guozhan', 'hulao-gate', 'identity', 'landlord']);
    expect(() => modeById('nope')).toThrow('Unknown mode "nope"');
  });
});

describe('Identity mode with add-on packs', () => {
  const real = buildContentRegistry();
  // 20 plain base Generals plus 12 Generals tagged with the add-on pack `okf`.
  const base = shortRegistry(real, 20);
  const generals = new Map(base.generals);
  const TAGGED = Array.from({ length: 12 }, (_, i) => `okf-test-${i}`);
  for (const id of TAGGED) generals.set(id, { id, kingdom: 'Wei', maxHp: 3, skills: [], pack: 'okf' });
  const withPack: ContentRegistry = { cards: base.cards, generals };
  const dealt = (state: GameState, registry: ContentRegistry) => {
    const afterPick = afterLordPick(state, registry).generalSelection!.candidates;
    return Object.values(afterPick).flat();
  };

  it('deals no tagged General when no add-on is on', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const state = createGame(identityMode, withPack, seatsOf(7), seed);
      expect(dealt(state, withPack).filter((id) => TAGGED.includes(id))).toEqual([]);
      expect(identityPool(withPack)).toHaveLength(20);
    }
  });

  it('with no add-on, the deal is exactly the deal without the tagged Generals', () => {
    for (const seed of [1, 2, 3]) {
      const plain = createGame(identityMode, base, seatsOf(7), seed);
      const tagged = createGame(identityMode, withPack, seatsOf(7), seed);
      expect(tagged.generalSelection!.candidates).toEqual(plain.generalSelection!.candidates);
    }
  });

  it('deals tagged Generals when the add-on is on, and is seeded', () => {
    const rules = { addOnPackIds: ['okf'] };
    expect(identityPool(withPack, ['okf'])).toHaveLength(32);
    const seen = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5]) {
      const state = createGame(identityMode, withPack, seatsOf(7), seed, rules);
      for (const id of dealt(state, withPack)) if (TAGGED.includes(id)) seen.add(id);
      const again = createGame(identityMode, withPack, seatsOf(7), seed, rules);
      expect(again.generalSelection!.candidates).toEqual(state.generalSelection!.candidates);
    }
    expect(seen.size).toBeGreaterThan(0);
  });

  it('the seat limit follows the pool, with rules or without', () => {
    expect(identityMaxSeats(withPack)).toBe(7);
    expect(identityMaxSeats(withPack, ['okf'])).toBe(8);
    expect(identityMode.maxSeats!(withPack)).toBe(7);
    expect(identityMode.maxSeats!(withPack, { addOnPackIds: ['okf'] })).toBe(8);
    expect(() => createGame(identityMode, withPack, seatsOf(8), 1)).toThrow(/Identity needs between 4 and 7 seats/);
    expect(() => createGame(identityMode, withPack, seatsOf(8), 1, { addOnPackIds: ['okf'] })).not.toThrow();
  });
});

describe('God Generals in Identity', () => {
  const registry = buildContentRegistry();
  const rules = { addOnPackIds: ['god'] };
  const isGod = (id: string) => registry.generals.get(id)?.pack === 'god';

  it('the pool never holds a God General, and godGenerals lists all eight only with the pack', () => {
    expect(identityPool(registry, ['god']).some(isGod)).toBe(false);
    expect(godGenerals(registry)).toEqual([]);
    expect(godGenerals(registry, ['okf'])).toEqual([]);
    expect(godGenerals(registry, ['god'])).toHaveLength(8);
    expect(identityMaxSeats(registry, ['god'])).toBe(identityMaxSeats(registry));
  });

  it('isGodGeneral is true for the eight and for nothing in the pool', () => {
    expect(godGenerals(registry, ['god']).every(isGodGeneral)).toBe(true);
    expect(identityPool(registry, ['god', 'okf']).some(isGodGeneral)).toBe(false);
    expect(isGodGeneral('no-such-general')).toBe(false);
  });

  it('the Lord is never dealt a God General', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const state = createGame(identityMode, registry, seatsOf(6), seed, rules);
      expect(state.generalSelection!.candidates[lordOf(state).id].some(isGod)).toBe(false);
    }
  });

  it('only the Traitor can be dealt one, nobody is dealt a General twice, and the Lord\'s pick is dealt to nobody', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const start = createGame(identityMode, registry, seatsOf(7), seed, rules);
      const next = afterLordPick(start, registry);
      const picked = next.seats.find((s) => s.role === 'lord')!.generals!.main.generalDefinitionId;
      const { candidates } = next.generalSelection!;
      for (const seat of next.seats.filter((s) => s.role !== 'lord')) {
        expect(candidates[seat.id]).toHaveLength(5);
        if (seat.role !== 'traitor') expect(candidates[seat.id].some(isGod)).toBe(false);
      }
      const all = Object.values(candidates).flat();
      expect(new Set(all).size).toBe(all.length);
      expect(all).not.toContain(picked);
    }
  });

  it('the Traitor is dealt at least one God General for some seeds, and none for others (the draw is random)', () => {
    const godCounts = Array.from({ length: 60 }, (_, i) => {
      const next = afterLordPick(createGame(identityMode, registry, seatsOf(6), i + 1, rules), registry);
      const traitor = next.seats.find((s) => s.role === 'traitor')!;
      return next.generalSelection!.candidates[traitor.id].filter(isGod).length;
    });
    expect(Math.max(...godCounts)).toBeGreaterThan(0);
    expect(Math.min(...godCounts)).toBe(0);
  });

  it('without the pack a game deals exactly what it dealt before, whatever else is ticked', () => {
    const plain = createGame(identityMode, registry, seatsOf(6), 11);
    const okf = createGame(identityMode, registry, seatsOf(6), 11, { addOnPackIds: [] });
    expect(okf.generalSelection).toEqual(plain.generalSelection);
    expect(plain.generalSelection!.laterDeal!.priority).toBeUndefined();
  });

  it('a whole game can be dealt and chosen with the pack ticked', () => {
    const { state } = chooseAll(createGame(identityMode, registry, seatsOf(8), 5, rules), registry);
    expect(state.phase).not.toBe('GeneralSelection');
  });
});


describe('identityLordPool', () => {
  it('leaves out only the Generals none of whose Lord skills is built', () => {
    const registry = buildContentRegistry();
    const addOns = ['okf', 'god'];
    const lords = identityLordPool(registry, addOns);
    for (const id of identityPool(registry, addOns)) {
      const lordSkills = registry.generals.get(id)!.skills.filter((s) => s.lord);
      expect([id, lords.includes(id)]).toEqual([id, lordSkills.length === 0 || lordSkills.some((s) => IMPLEMENTED_LORD_SKILL_IDS.has(s.id))]);
    }
    expect(lords.some((id) => isGodGeneral(id))).toBe(false);
  });
});
