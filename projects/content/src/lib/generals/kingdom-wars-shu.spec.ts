import type { CardInstance, Effect, GameState, GeneralOwner, QueueItem } from 'engine';
import { barredColours, colourBarredFlag, conversionCards, createGame, defaultActionsFor, findSkill, handCardBarred, redactEventsForSeat, redactStateForSeat, resolve, skillsInPlay } from 'engine';
import { guozhanMode } from '../modes/guozhan';
import { isFormationCallChoice } from '../shared/formation';
import { abilityLog, askedAbout, card, handIds, harness, hp, ids, kwMode, registry, table, TableOptions } from './skills.testing';
import { readyKingdomWarsSkills } from '../kingdomWarsSkills';
import { kingdomWarsGeneralRecords } from '../kingdomWarsGenerals';
import { seatDistance } from '../shared/queries';
import { removeGeneral } from '../shared/removal';

const h = harness();
const kw = harness(kwMode);
const at = (seatId: string, general: string): TableOptions['generals'] => ({ [seatId]: [general, 'filler-meng-huo', true] });
const hand = ['k1', 'k2', 'k3', 'k4', 'k5', 'k6'].map((id) => card(id, 'shan', 'spade'));
const liuBei = (general: string, combinedHp = 2) => table({ 'seat-a:hand': hand }, { generals: at('seat-a', general), hp: { 'seat-a': combinedHp } });
const give = (s: GameState, skillId: string, to: string, ...cards: string[]) => h.choose(h.select(h.useSkill(s, 'seat-a', skillId), ...cards), to);

describe('Kingdom Wars Liu Bei, Benevolence', () => {
  const alt = (s: GameState, to: string, ...cards: string[]) => give(s, 'kingdomWars:benevolence', to, ...cards);

  it('giving 2 cards in the turn does not heal', () => {
    let s = alt(liuBei('kingdomWars:liu-bei'), 'seat-b', 'k1');
    s = alt(s, 'seat-c', 'k2');
    expect(hp(s, 'seat-a')).toBe(2);
    expect(handIds(s, 'seat-b')).toEqual(['k1']);
  });

  it('giving the 3rd card heals 1', () => {
    let s = alt(liuBei('kingdomWars:liu-bei'), 'seat-b', 'k1', 'k2');
    s = alt(s, 'seat-c', 'k3');
    expect(hp(s, 'seat-a')).toBe(3);
  });

  it('giving 5 cards in total heals once only', () => {
    let s = alt(liuBei('kingdomWars:liu-bei'), 'seat-b', 'k1', 'k2', 'k3');
    expect(hp(s, 'seat-a')).toBe(3);
    s = alt(s, 'seat-c', 'k4', 'k5');
    expect(hp(s, 'seat-a')).toBe(3);
  });

  it('tracks its own counts under its own id, apart from Identity Kindness', () => {
    const s = alt(liuBei('kingdomWars:liu-bei'), 'seat-b', 'k1', 'k2');
    const keys = Object.keys(s.turn.abilityUses ?? {});
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect(key).toContain('kingdomWars:benevolence');
      expect(key).not.toContain('kindness');
    }
  });

  it('is not a Kingdom Wars rule for an Identity Liu Bei, who still heals at 2', () => {
    const s = give(liuBei('liu-bei'), 'kindness', 'seat-b', 'k1', 'k2');
    expect(hp(s, 'seat-a')).toBe(3);
  });
});

describe('Kingdom Wars Zhu Rong, Fearsome Blade', () => {
  const rong = (general: string, sha = 'sha', chained: string[] = []) => {
    const t = table(
      { 'seat-a:hand': [card('s1', sha), card('c9', 'sha', 'heart', 9)], 'seat-b:hand': [card('b5', 'sha', 'heart', 5)], 'seat-c:hand': [card('d5', 'sha', 'heart', 5)] },
      { generals: at('seat-a', general) },
    );
    return { ...t, seats: t.seats.map((x) => (chained.includes(x.id) ? { ...x, chained: true as const } : x)) };
  };
  const hitB = (general: string, sha?: string, chained?: string[]) => h.pass(h.play(rong(general, sha, chained), 's1', 'seat-b'));
  it('her Slash damaging its target offers the compete', () => {
    expect(askedAbout(hitB('kingdomWars:zhu-rong'))).toBe('kingdomWars:fearsome-blade');
  });

  // Identity behaves the same here: chained damage is never Slash damage. This does not show the variant's difference.
  it('chained damage reaching another seat is not offered the compete', () => {
    const first = hitB('kingdomWars:zhu-rong', 'fire-attack', ['seat-b', 'seat-c']);
    expect(askedAbout(first)).toBe('kingdomWars:fearsome-blade'); // for seat-b, the seat aimed at
    expect(first.pendingChoice).toMatchObject({ seatId: 'seat-a' });
    const s = h.decline(first);
    expect(hp(s, 'seat-c')).toBeLessThan(4);
    expect(s.log.filter((e) => e.kind === 'DamageDealtEvent')).toHaveLength(2);
    expect(askedAbout(s)).toBeNull();
  });

  it('records the seat the Slash was aimed at on the damage it deals', () => {
    const s = hitB('kingdomWars:zhu-rong');
    expect(s.log.find((e) => e.kind === 'DamageDealtEvent')).toMatchObject({ damage: { cause: { aimedAt: 'seat-b' } } });
  });

  // Non-chained Slash damage on seat-c, from a Slash aimed elsewhere (a redirect): where the variant differs from Identity.
  const strikeC = (general: string, aimedAt?: string) => {
    const sha = card('s1', 'sha');
    const used = { as: 'sha', colour: 'black' as const, physical: [{ definitionId: 'sha', instanceId: 's1', suit: 'spade' as const, rank: 7 }] };
    return h.run(rong(general), [
      { kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-c' }, amount: 1, nature: 'normal', cause: { card: used, cardInstanceId: sha.instanceId, ...(aimedAt ? { aimedAt } : {}) } } },
    ]);
  };

  it('is not offered for damage on a seat the Slash was not aimed at; Identity is', () => {
    expect(askedAbout(strikeC('kingdomWars:zhu-rong', 'seat-b'))).toBeNull();
    expect(askedAbout(strikeC('zhu-rong', 'seat-b'))).toBe('intense-edge');
  });

  it('is not offered when the cause records no aimed seat; Identity is', () => {
    expect(askedAbout(strikeC('kingdomWars:zhu-rong'))).toBeNull();
    expect(askedAbout(strikeC('zhu-rong'))).toBe('intense-edge');
  });

  it('is offered for damage on the seat the Slash was aimed at', () => {
    expect(askedAbout(strikeC('kingdomWars:zhu-rong', 'seat-c'))).toBe('kingdomWars:fearsome-blade');
  });

  it('Identity Zhu Rong keeps her own id and still competes', () => {
    expect(askedAbout(hitB('zhu-rong'))).toBe('intense-edge');
  });
});

describe('Kingdom Wars Huang Yueying, Assembling Wisdom', () => {
  const id = 'kingdomWars:assembling-wisdom';
  const pile = Array.from({ length: 4 }, (_, i) => card(`p${i + 1}`, 'shan', 'heart', i + 1));
  const drawn = (s: GameState) => s.log.flatMap((e) => (e.kind === 'CardsDrawnEvent' ? [e.cardInstanceIds.length] : []));
  // Pang Tong is the Deputy so Shackle can convert a club into Chains.
  const yueying = (general: string, hands: Record<string, ReturnType<typeof card>[]>, owner?: string) =>
    table({ ...hands, drawPile: pile }, { ...(owner ? { owner } : {}), generals: { 'seat-a': [general, 'pang-tong', true] } });
  const asChains = (s: GameState) => {
    const t = h.legal(s, 'seat-a').find((a) => a.kind === 'UseConversionAction' && a.via.conversionId === 'shackle-chains' && a.pickTargets);
    if (t?.kind !== 'UseConversionAction') throw new Error('no Chains template');
    const { pickTargets: _pick, ...use } = t;
    return h.select(h.act(s, { ...use, targets: [{ kind: 'seat' as const, seatId: 'seat-b' }] }), 'c1');
  };
  const chains = (general: string) => asChains(yueying(general, { 'seat-a:hand': [card('c1', 'sha', 'club', 4)] }));

  it('a real Draw Two asks, and drawing takes 1 more', () => {
    const s = h.play(yueying('kingdomWars:huang-yueying', { 'seat-a:hand': [card('dt', 'draw-two', 'heart', 7)] }), 'dt');
    expect(askedAbout(s)).toBe(id);
    expect(drawn(h.use(s))).toEqual([1, 2]);
  });

  it('Chains converted from a club by Shackle does not draw; Identity Huang Yueying is asked', () => {
    const alt = chains('kingdomWars:huang-yueying');
    expect(alt.pendingChoice).toBeUndefined();
    expect(drawn(alt)).toEqual([]);
    expect(askedAbout(chains('huang-yueying'))).toBe('gathering-wisdom');
  });

  it('a real Wuxie she plays still draws', () => {
    let s = h.play(yueying('kingdomWars:huang-yueying', { 'seat-b:hand': [card('st', 'steal', 'spade', 3)], 'seat-a:hand': [card('wx', 'wuxie', 'spade', 11)] }, 'seat-b'), 'st', 'seat-a');
    s = h.respond(s, 'wx');
    expect(askedAbout(s)).toBe(id);
  });

  it('a Chains Recast does not draw', () => {
    const s = h.play(yueying('kingdomWars:huang-yueying', { 'seat-a:hand': [card('ch', 'chains', 'club', 10)] }), 'ch');
    expect(s.pendingChoice).toBeUndefined();
    expect(drawn(s)).toEqual([1]);
  });

  it('Genius resolves to Identity wondrous-talent: a Tool beyond distance', () => {
    const ranged = (general: string) => h.legal(yueying(general, { 'seat-a:hand': [card('st', 'steal', 'spade', 3)], 'seat-c:hand': [card('x', 'shan')] }), 'seat-a').some((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 'st' && a.targets.some((t) => t.kind === 'seat' && t.seatId === 'seat-c'));
    expect(ranged('huang-yueying')).toBe(true);
    expect(ranged('kingdomWars:huang-yueying')).toBe(true);
  });
});

describe('Kingdom Wars Zhuge Liang, Empty City', () => {
  const id = 'kingdomWars:empty-city';
  const targets = (s: GameState, cardId: string) =>
    h.legal(s, s.turn.ownerSeatId).flatMap((a) => (a.kind === 'PlayCardAction' && a.cardInstanceId === cardId ? [a.targets[0]?.seatId] : []));
  // Seat-a holds two Slashes and a Duel; seat-c holds a Wuxie; seat-b is Zhuge Liang, with `held` in hand.
  const attack = (general: string, held: ReturnType<typeof card>[] = [], more: Record<string, ReturnType<typeof card>[]> = {}) =>
    table(
      { 'seat-a:hand': [card('s1', 'sha'), card('s2', 'sha'), card('du', 'duel', 'spade', 1)], 'seat-c:hand': [card('wx', 'wuxie', 'spade')], 'seat-b:hand': held, ...more },
      { generals: at('seat-b', general) }
    );
  const noEffect = (s: GameState, cardId: string) =>
    s.log.filter((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === id && e.outcome === 'no-effect' && e.targetSeatId === 'seat-a' && e.cardId === cardId);

  it('with no hand cards he can be chosen for a Slash, which is cancelled yet counts toward the Slash limit', () => {
    expect(targets(attack('zhuge-liang'), 's1')).not.toContain('seat-b'); // Identity: not even offered
    const t = attack('kingdomWars:zhuge-liang');
    expect(targets(t, 's1')).toContain('seat-b');
    const s = h.play(t, 's1', 'seat-b');
    expect(s.pendingResponse).toBeNull(); // no Shan asked for
    expect(hp(s, 'seat-b')).toBe(4);
    expect(noEffect(s, 'sha')).toHaveLength(1);
    expect(s.zones.find((z) => z.id === 'discardPile')!.cards.map((c) => c.instanceId)).toContain('s1');
    expect(targets(s, 's2')).toEqual([]); // the Slash was used
  });

  it('a Duel at him is wasted: no Wuxie is asked for and no one is damaged', () => {
    expect(targets(attack('zhuge-liang'), 'du')).not.toContain('seat-b');
    const s = h.play(attack('kingdomWars:zhuge-liang'), 'du', 'seat-b');
    expect(s.pendingResponse).toBeNull();
    expect(hp(s, 'seat-b')).toBe(4);
    expect(hp(s, 'seat-a')).toBe(4);
    expect(noEffect(s, 'duel')).toHaveLength(1);
  });

  it('with a hand card he is hit normally, as Identity', () => {
    for (const general of ['kingdomWars:zhuge-liang', 'zhuge-liang']) {
      const sha = h.play(attack(general, [card('x', 'peach', 'heart')]), 's1', 'seat-b');
      expect(sha.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b', allowedCardIds: ['shan'] });
      expect(hp(h.pass(sha), 'seat-b')).toBe(3);
      const duel = h.play(attack(general, [card('x', 'peach', 'heart')]), 'du', 'seat-b');
      expect(duel.pendingResponse?.reason).toMatchObject({ kind: 'wuxie' });
    }
  });

  it('a cancelled Slash is no hit for its user’s Slash-on-target skills (Iron Cavalry)', () => {
    const cavalry = (held: ReturnType<typeof card>[]) =>
      table({ 'seat-a:hand': [card('s1', 'sha')], 'seat-b:hand': held }, { generals: { ...at('seat-a', 'ma-chao'), ...at('seat-b', 'kingdomWars:zhuge-liang') } });
    const empty = h.play(cavalry([]), 's1', 'seat-b');
    expect(askedAbout(empty)).toBeNull();
    expect(empty.pendingResponse).toBeNull();
    expect(hp(empty, 'seat-b')).toBe(4);
    expect(askedAbout(h.play(cavalry([card('x', 'peach', 'heart')]), 's1', 'seat-b'))).toBe('iron-cavalry');
  });

  it('a Slash moved onto him (Displace) is cancelled too', () => {
    const displaced = (general: string) =>
      table(
        { 'seat-a:hand': [card('s1', 'sha')], 'seat-b:hand': [card('k', 'shan', 'heart')] },
        { generals: { ...at('seat-b', 'da-qiao'), ...at('seat-c', general) } }
      );
    // Identity: no seat to move it to, so Da Qiao isn't asked.
    expect(askedAbout(h.play(displaced('zhuge-liang'), 's1', 'seat-b'))).toBeNull();
    let s = h.play(displaced('kingdomWars:zhuge-liang'), 's1', 'seat-b');
    expect(askedAbout(s)).toBe('displace');
    s = h.choose(h.select(h.use(s), 'k'), 'seat-c');
    expect(s.pendingResponse).toBeNull();
    expect(hp(s, 'seat-c')).toBe(4);
    expect(s.log.some((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === id && e.outcome === 'no-effect')).toBe(true);
  });

  it('hidden, he is asked whether to reveal him to cancel the Slash', () => {
    const s = h.play(table({ 'seat-a:hand': [card('s1', 'sha')] }, { generals: { 'seat-b': ['kingdomWars:zhuge-liang', 'filler-meng-huo', false] } }), 's1', 'seat-b');
    expect(askedAbout(s)).toBe(id);
    const used = h.use(s);
    expect(used.seats[1].generals!.main.revealed).toBe(true);
    expect(used.pendingResponse).toBeNull();
    expect(h.decline(s).pendingResponse).toMatchObject({ respondingSeatId: 'seat-b', allowedCardIds: ['shan'] });
  });
});

describe('Kingdom Wars Gan Fu Ren', () => {
  const gan = (o: { hp?: number; hand?: ReturnType<typeof card>[]; kingdoms?: TableOptions['kingdoms']; hidden?: string[]; phase?: 'Play' | 'End'; owner?: string } = {}) => {
    const t = table(
      { drawPile: ['d1', 'd2', 'd3', 'd4'].map((id) => card(id, 'shan')), 'seat-a:hand': o.hand ?? [] },
      { generals: at('seat-a', 'kingdomWars:gan-fu-ren'), hp: { 'seat-a': o.hp ?? 1 }, kingdoms: o.kingdoms ?? { 'seat-a': 'Shu', 'seat-b': 'Shu', 'seat-c': 'Shu', 'seat-d': 'Wei' }, phase: o.phase, owner: o.owner }
    );
    const hide = new Set(o.hidden ?? []);
    return { ...t, seats: t.seats.map((x) => (hide.has(x.id) ? { ...x, generals: { main: { ...x.generals!.main, revealed: false }, deputy: { ...x.generals!.deputy!, revealed: false } } } : x)) };
  };
  const healOf = (s: GameState, amount: number) => h.run(s, [{ kind: 'HealEffect' as const, target: { kind: 'seat' as const, seatId: 'seat-a' }, amount }]);

  describe('Prudence', () => {
    const id = 'kingdomWars:prudence';
    it('is asked once per point regained, each time picking a seat of her Kingdom other than her', () => {
      let s = healOf(gan(), 2);
      expect(askedAbout(s)).toBe(id);
      s = h.use(s);
      expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['seat-b', 'seat-c']);
      s = h.choose(s, 'seat-b');
      expect(handIds(s, 'seat-b')).toHaveLength(1);
      expect(askedAbout(s)).toBe(id);
      s = h.choose(h.use(s), 'seat-c');
      expect(handIds(s, 'seat-c')).toHaveLength(1);
      expect(s.pendingChoice).toBeFalsy();
    });

    it('an Ambitionist has no one to pick, so is not asked', () => {
      const t = gan();
      const s = healOf({ ...t, seats: t.seats.map((x) => (x.id === 'seat-a' ? { ...x, allegiance: 'ambitionist' as const } : x)) }, 1);
      expect(s.pendingChoice).toBeFalsy();
    });

    it('declining draws nothing', () => {
      const s = h.decline(healOf(gan(), 1));
      expect(handIds(s, 'seat-b')).toEqual([]);
      expect(s.pendingChoice).toBeFalsy();
    });

    it('never offers a seat with both Generals hidden', () => {
      const s = h.use(healOf(gan({ hidden: ['seat-b'] }), 1));
      expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['seat-c']);
    });

    it('hidden, she is still asked; Use reveals her and the pick draws', () => {
      // Never revealed, so the seat's own Kingdom is still 'hidden': hers is her General's (Shu).
      const t = gan({ hidden: ['seat-a'] });
      let s = healOf({ ...t, seats: t.seats.map((x) => (x.id === 'seat-a' ? { ...x, kingdom: 'hidden' as const } : x)) }, 1);
      expect(askedAbout(s)).toBe(id);
      s = h.use(s);
      expect(s.seats[0].generals!.main.revealed).toBe(true);
      expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['seat-b', 'seat-c']);
      s = h.choose(s, 'seat-b');
      expect(handIds(s, 'seat-b')).toHaveLength(1);
    });

    it('hidden with no exposed seat of her Kingdom, she is not asked', () => {
      expect(askedAbout(healOf(gan({ hidden: ['seat-a', 'seat-b', 'seat-c'] }), 1))).toBeNull();
    });

    it('asks nothing with no one to pick', () => {
      expect(askedAbout(healOf(gan({ kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Wei', 'seat-c': 'Wu', 'seat-d': 'Qun' } }), 1))).toBeNull();
      expect(askedAbout(healOf(gan({ hidden: ['seat-b', 'seat-c'] }), 1))).toBeNull();
    });
  });

  describe('Divine Wisdom', () => {
    const id = 'kingdomWars:divine-wisdom';
    const startOfTurn = (hand: ReturnType<typeof card>[], hp: number) => h.settle(gan({ hand, hp, phase: 'End', owner: 'seat-d' }));
    const cards = (n: number) => Array.from({ length: n }, (_, i) => card(`k${i}`, 'shan', 'spade'));

    it('3 cards at HP 3: discards all and heals 1', () => {
      let s = startOfTurn(cards(3), 3);
      expect(askedAbout(s)).toBe(id);
      s = h.use(s);
      expect(handIds(s, 'seat-a')).toEqual([]);
      expect(hp(s, 'seat-a')).toBe(4);
    });

    it('2 cards at HP 3: discards both and does not heal', () => {
      const s = h.use(startOfTurn(cards(2), 3));
      expect(handIds(s, 'seat-a')).toEqual([]);
      expect(hp(s, 'seat-a')).toBe(3);
    });

    it('declining keeps the hand', () => {
      const s = h.decline(startOfTurn(cards(3), 3));
      expect(handIds(s, 'seat-a')).toHaveLength(3);
    });

    it('an empty hand is not asked', () => {
      expect(askedAbout(startOfTurn([], 3))).not.toBe(id);
    });
  });
});

describe('Kingdom Wars Pang Tong, Resurrection', () => {
  const id = 'kingdomWars:resurrection';
  const pile = Array.from({ length: 8 }, (_, i) => card(`d${i}`, 'shan', 'heart', i + 1));
  const hit = (seatId: string, amount: number) => ({
    kind: 'DamageEffect' as const,
    damage: { source: null, target: { kind: 'seat' as const, seatId }, amount, nature: 'normal' as const, cause: {} },
  });
  // Seat-a, face down and Chained, at 1 HP with a hand card, equipment and a judgment card.
  const pangTong = (general: string, o: TableOptions = {}) => {
    const t = table(
      { 'seat-a:hand': [card('x', 'sha')], 'seat-a:equip': [card('e', 'black-pommel', 'spade', 6)], 'seat-a:judgment': [card('j', 'capture', 'spade', 6)], drawPile: pile },
      { generals: at('seat-a', general), hp: { 'seat-a': 1 }, ...o }
    );
    return { ...t, seats: t.seats.map((x) => (x.id === 'seat-a' ? { ...x, faceDown: true as const, chained: true as const } : x)) };
  };

  it('on entering dying: discard every card, draw 3, recover to 3 HP, turn face up and unchained; no dying round', () => {
    let s = kw.run(pangTong('kingdomWars:pang-tong'), [hit('seat-a', 2)]);
    expect(askedAbout(s)).toBe(id);
    s = kw.use(s);
    expect(ids(s, 'discardPile').sort()).toEqual(['e', 'j', 'x']);
    expect(handIds(s, 'seat-a')).toEqual(['d0', 'd1', 'd2']);
    expect(hp(s, 'seat-a')).toBe(3);
    expect(s.seats[0].faceDown).toBeUndefined();
    expect(s.seats[0].chained).toBeFalsy();
    expect(s.pendingResponse).toBeNull();
    expect(abilityLog(s)).toContainEqual(expect.objectContaining({ abilityId: id, outcome: 'reborn' }));
  });

  it('recovers at most to his max HP', () => {
    expect(hp(kw.use(kw.run(pangTong('kingdomWars:pang-tong', { maxHp: { 'seat-a': 2 } }), [hit('seat-a', 2)])), 'seat-a')).toBe(2);
  });

  it('once per game: the second time the dying round goes ahead', () => {
    let s = kw.use(kw.run(pangTong('kingdomWars:pang-tong'), [hit('seat-a', 2)]));
    s = kw.run(s, [hit('seat-a', 3)]);
    expect(askedAbout(s)).toBeNull();
    expect(s.pendingResponse?.reason).toEqual({ kind: 'dying', seatId: 'seat-a' });
  });

  it('Identity Pang Tong in the same state stays Chained', () => {
    const s = kw.use(kw.run(pangTong('pang-tong'), [hit('seat-a', 2)]));
    expect(s.seats[0].faceDown).toBeUndefined();
    expect(s.seats[0].chained).toBe(true);
  });

  it('is what Kingdom Wars Pang Tong plays for 涅槃, beside Identity Shackle', () => {
    expect(readyKingdomWarsSkills(kingdomWarsGeneralRecords().find((g) => g.id === 'pang-tong')!).map((x) => x.id)).toEqual(['shackle', id]);
  });
});

describe('Kingdom Wars Guan Yu, Warrior Saint', () => {
  it('a red hand card is a Slash, and an equipped red card is not', () => {
    const s = table({ 'seat-a:hand': [card('p', 'peach', 'heart')], 'seat-a:equip': [card('rh', 'red-hare', 'heart', 5)] }, { generals: at('seat-a', 'kingdomWars:guan-yu') });
    expect(h.convert(s, 'seat-a', 'fighting-saint', 'seat-b').pendingSelection?.eligibleIds).toEqual(['p']);
  });
});

describe('Kingdom Wars Jiang Wei', () => {
  const WEI = 'kingdomWars:jiang-wei';
  const cover = 'kingdomWars:heavens-cover';
  const will = 'kingdomWars:inherited-will';
  type Cards = Record<string, ReturnType<typeof card>[]>;
  type Pair = [string, string];
  const asMain: Pair = [WEI, 'filler-meng-huo'];
  const asDeputy: Pair = ['filler-meng-huo', WEI];
  const seated = (s: GameState, seatId: string, over: Partial<GameState['seats'][number]>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });
  const faceDown = (s: GameState, ...slots: ('main' | 'deputy')[]): GameState => {
    const generals = { ...s.seats[0].generals! };
    for (const slot of slots) generals[slot] = { ...generals[slot]!, revealed: false };
    return seated(s, 'seat-a', { generals });
  };

  it('has Instigate in both slots, Heaven’s Cover as Main only, Inherited Will as Deputy only', () => {
    const inPlay = (pair: Pair) => skillsInPlay(table({}, { generals: { 'seat-a': pair } }), 'seat-a', registry).map((x) => x.skill.id);
    expect(inPlay(asMain)).toEqual(['instigate', cover]);
    expect(inPlay(asDeputy)).toEqual(['instigate', will]);
  });

  it('costs half an HP as Deputy General only', () => {
    const maxHpOf = (mainId: string, deputyId: string) => {
      const game = createGame(guozhanMode, registry, ['seat-0', 'seat-1'], 3, { deck: 'kingdomWars', addOnPackIds: ['formation'] });
      const dealt: GameState = { ...game, generalSelection: { candidates: { ...game.generalSelection!.candidates, 'seat-0': [mainId, deputyId] } } };
      return resolve(dealt, { kind: 'ChooseGeneralsAction', seatId: 'seat-0', mainId, deputyId }, { registry, mode: guozhanMode }).state.seats[0].maxCombinedHp;
    };
    expect(maxHpOf(WEI, 'kingdomWars:zhao-yun')).toBe(4); // 4 + 4
    expect(maxHpOf('kingdomWars:zhao-yun', WEI)).toBe(3); // 4 + 3
    expect(maxHpOf(WEI, 'kingdomWars:zhuge-liang')).toBe(3); // 4 + 3
    expect(maxHpOf('kingdomWars:zhuge-liang', WEI)).toBe(3); // 3 + 3
  });

  it.each([['Main', asMain], ['Deputy', asDeputy]] as [string, Pair][])('Instigate works as Identity’s, from the %s slot: once per turn, a Sha or a card', (_slot, pair) => {
    const start = table({ 'seat-b:hand': [card('b1', 'shan')] }, { generals: { 'seat-a': pair } });
    const asked = h.useSkill(start, 'seat-a', 'instigate');
    expect(asked.pendingSelection!.eligibleIds).toEqual(['seat-b', 'seat-d']);
    const s = h.choose(h.pass(h.select(asked, 'seat-b')), 'hand');
    expect(ids(s, 'discardPile')).toEqual(['b1']);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'instigate')).toBe(false);
  });

  describe('Heaven’s Cover', () => {
    const black = card('k', 'shan', 'club', 4);
    // seat-a is Jiang Wei; seat-b and seat-c are of his row, the others are not. `owner` Steals from its next neighbour.
    const row = (owner: string, target: string, hand = [black], o: TableOptions = {}, cards: Cards = {}) =>
      table({ [`${owner}:hand`]: [card('st', 'steal', 'heart', 3), ...(owner === 'seat-a' ? hand : [])], ...(owner === 'seat-a' ? {} : { 'seat-a:hand': hand }), [`${target}:hand`]: target === 'seat-a' ? hand : [card('t', 'peach', 'heart', 2)], ...cards }, {
        seats: 6, owner, ...o, generals: { 'seat-a': asMain, ...o.generals },
        kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Shu', 'seat-c': 'Shu', 'seat-d': 'Wei', 'seat-e': 'Wu', 'seat-f': 'Qun', ...o.kingdoms },
      });
    const asks = (s: GameState, target: string) => h.play(s, 'st', target).pendingResponse?.respondingSeatId ?? null;

    it('in a mate’s turn a black hand card is Wuxie, and it alone opens the Wuxie window', () => {
      let s = h.play(row('seat-c', 'seat-d'), 'st', 'seat-d');
      expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-a', reason: { kind: 'wuxie' } });
      s = h.select(h.convert(s, 'seat-a', cover), 'k');
      expect(s.log.find((e) => e.kind === 'CardPlayedEvent' && e.card.as === 'wuxie')).toMatchObject({ seatId: 'seat-a', card: { via: { abilityId: cover }, physical: [{ instanceId: 'k' }] } });
      expect(handIds(s, 'seat-d')).toEqual(['t']);
      expect(ids(s, 'discardPile').sort()).toEqual(['k', 'st']);
    });

    it('works in his own turn beside a mate, not in a row of one', () => {
      expect(asks(row('seat-a', 'seat-f'), 'seat-f')).toBe('seat-a');
      expect(asks(row('seat-a', 'seat-f', [black], { kingdoms: { 'seat-b': 'Wei' } }), 'seat-f')).toBeNull();
    });

    it('does nothing in an outsider’s turn, one of his Kingdom beyond a gap included, even for a Tool aimed at him', () => {
      expect(asks(row('seat-f', 'seat-a'), 'seat-a')).toBeNull();
      expect(asks(row('seat-e', 'seat-f', [black], { kingdoms: { 'seat-e': 'Shu' } }), 'seat-f')).toBeNull();
    });

    it('ends as soon as the row breaks in mid-turn', () => {
      const s = row('seat-c', 'seat-d');
      expect(asks(s, 'seat-d')).toBe('seat-a');
      expect(asks(seated(s, 'seat-b', { allegiance: 'ambitionist' }), 'seat-d')).toBeNull();
      // With seat-b dead, or lured away, seat-c sits next to him.
      expect(asks(seated(s, 'seat-b', { eliminated: true }), 'seat-d')).toBe('seat-a');
      expect(asks({ ...s, turn: { ...s.turn, away: ['seat-b'] } }, 'seat-d')).toBe('seat-a');
    });

    it('takes a black hand card only: no red one, no worn one', () => {
      expect(asks(row('seat-c', 'seat-d', [card('r', 'shan', 'heart', 4)]), 'seat-d')).toBeNull();
      expect(asks(row('seat-c', 'seat-d', [], {}, { 'seat-a:equip': [card('bs', 'black-shield', 'club', 2)] }), 'seat-d')).toBeNull();
      const both = h.convert(h.play(row('seat-c', 'seat-d', [black, card('r', 'shan', 'heart', 4)]), 'st', 'seat-d'), 'seat-a', cover);
      expect(both.pendingSelection!.eligibleIds).toEqual(['k']);
    });

    it('is off as Deputy General, face down, at 3 alive, and for an Ambitionist', () => {
      expect(asks(row('seat-c', 'seat-d', [black], { generals: { 'seat-a': asDeputy } }), 'seat-d')).toBeNull();
      expect(asks(faceDown(row('seat-c', 'seat-d'), 'main'), 'seat-d')).toBeNull();
      const three = ['seat-b', 'seat-e', 'seat-f'].reduce((s, id) => seated(s, id, { eliminated: true }), row('seat-c', 'seat-d'));
      expect(asks(three, 'seat-d')).toBeNull();
      expect(asks(seated(row('seat-c', 'seat-d'), 'seat-a', { allegiance: 'ambitionist' }), 'seat-d')).toBeNull();
    });

    it('offers the formation call in his Play Phase', () => {
      const s = table({}, { seats: 6, generals: { 'seat-a': asMain, 'seat-b': ['filler-jiang-wei', 'filler-meng-huo', false] }, kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Shu', 'seat-c': 'Wu', 'seat-d': 'Wei', 'seat-e': 'Qun', 'seat-f': 'Wu' } });
      const allied = { ...s, seats: s.seats.map((x) => (x.id === 'seat-b' ? x : { ...x, allegiance: 'kingdom' as const })) };
      const called = kw.useSkill(allied, 'seat-a', cover);
      expect(isFormationCallChoice(called.pendingChoice!)).toBe(true);
      expect(called.pendingChoice).toMatchObject({ seatId: 'seat-b', reason: { abilityId: cover } });
    });
  });

  describe('Inherited Will', () => {
    const ZHUGE = 'kingdomWars:zhuge-liang';
    const pile = Array.from({ length: 7 }, (_, i) => card(`c${i + 1}`, 'shan', 'spade', i + 1));
    // The previous turn ends; seat-a's Start Phase begins.
    const start = (mainId: string, seats: number, down: ('main' | 'deputy')[] = [], over: Partial<GameState['seats'][number]> = {}) =>
      h.settle(seated(faceDown(table({ drawPile: pile }, { seats, generals: { 'seat-a': [mainId, WEI] }, owner: seats === 6 ? 'seat-f' : 'seat-d', phase: 'End' }), ...down), 'seat-a', over));
    const looksAt = (s: GameState) => s.pendingArrangement?.cardInstanceIds.length;

    it('is Star Gazing: the top X cards, X the living players, on top or at the bottom in any order', () => {
      let s = start('filler-meng-huo', 4);
      expect(askedAbout(s)).toBe(will);
      s = h.use(s);
      expect(s.pendingArrangement).toMatchObject({ seatId: 'seat-a', cardInstanceIds: ['c1', 'c2', 'c3', 'c4'] });
      s = h.arrange(s, ['c3'], ['c1', 'c2', 'c4']);
      expect(ids(s, 'drawPile')).toEqual(['c3', 'c5', 'c6', 'c7', 'c1', 'c2', 'c4']);
      expect(looksAt(h.use(start('filler-meng-huo', 6)))).toBe(5);
    });

    it('is not there as Main General', () => {
      const s = h.settle(table({ drawPile: pile }, { generals: { 'seat-a': asMain }, owner: 'seat-d', phase: 'End' }));
      expect(askedAbout(s)).toBeNull();
    });

    // Beside a Main General with Star Gazing: whose is asked, and how many cards at 4 players. At 6 it is always 5.
    const rows: { main: 'up' | 'hidden'; deputy: 'up' | 'hidden'; acts: string; at4: number }[] = [
      { main: 'up', deputy: 'up', acts: 'astrology', at4: 5 },
      { main: 'up', deputy: 'hidden', acts: 'astrology', at4: 4 },
      { main: 'hidden', deputy: 'up', acts: will, at4: 4 },
      { main: 'hidden', deputy: 'hidden', acts: 'astrology', at4: 4 },
    ];
    describe.each(rows)('Main General $main, Jiang Wei $deputy', ({ main, deputy, acts, at4 }) => {
      const down = [...(main === 'hidden' ? ['main' as const] : []), ...(deputy === 'hidden' ? ['deputy' as const] : [])];

      it.each([[4, at4], [6, 5]])('at %i players: one Star Gazing, of %i cards', (seats, cards) => {
        const asked = start(ZHUGE, seats, down);
        expect(askedAbout(asked)).toBe(acts);
        const used = h.use(asked);
        expect(looksAt(used)).toBe(cards);
        const done = h.arrange(used, used.pendingArrangement!.cardInstanceIds, []);
        for (const over of [done, h.decline(asked)]) {
          expect(over.phase).toBe('Play');
          expect(over.log.filter((e) => e.kind === 'ChoiceMadeEvent').map((e) => e.kind === 'ChoiceMadeEvent' && e.reason.kind === 'ability' && e.reason.abilityId)).toEqual([acts]);
        }
        expect(done.log.find((e) => e.kind === 'ArrangementMadeEvent')).toMatchObject({ reason: { abilityId: acts } });
      });

      it('shows the other seats nothing about a hidden General', () => {
        const asked = start(ZHUGE, 4, down);
        const views = [asked, h.use(asked), h.decline(asked)];
        for (const s of views) {
          const seen = JSON.stringify(redactStateForSeat(s, 'seat-b'));
          const { main: m, deputy: d } = s.seats[0].generals!;
          expect(seen.includes('astrology')).toBe(m.revealed);
          if (!d!.revealed) expect(seen).not.toContain('inherited-will');
        }
      });
    });

    it('beside the younger Zhuge Liang, who has no Star Gazing, it is his own, with X cards', () => {
      const s = start('kingdomWars:fire-zhuge-liang', 4);
      expect(askedAbout(s)).toBe(will);
      expect(looksAt(h.use(s))).toBe(4);
    });

    it('beside a silenced Main General it is his own, with X cards', () => {
      const s = start(ZHUGE, 4, [], { silencedSlots: ['main'] });
      expect(askedAbout(s)).toBe(will);
      expect(looksAt(h.use(s))).toBe(4);
    });

    it('silenced himself, he adds nothing to the Main General’s', () => {
      expect(looksAt(h.use(start(ZHUGE, 4, [], { silencedSlots: ['deputy'] })))).toBe(4);
    });

    it('from a face-down Jiang Wei: using it reveals him alone', () => {
      const s = h.use(start('filler-meng-huo', 4, ['main', 'deputy']));
      expect(s.seats[0].generals).toMatchObject({ main: { revealed: false }, deputy: { revealed: true } });
      expect(looksAt(s)).toBe(4);
    });
  });
});

describe('Kingdom Wars Jiang Wan and Fei Yi', () => {
  const PAIR = 'kingdomWars:jiang-wan-and-fei-yi';
  const growth = 'kingdomWars:quiet-growth';
  const realm = 'kingdomWars:keep-the-realm';
  type Cards = Record<string, ReturnType<typeof card>[]>;
  const asMain: [string, string] = [PAIR, 'filler-meng-huo'];
  const asDeputy: [string, string] = ['filler-meng-huo', PAIR];
  const pile = Array.from({ length: 10 }, (_, i) => card(`d${i}`, 'shan', 'heart', 2));
  const hearts = (n: number, id = 'h') => Array.from({ length: n }, (_, i) => card(`${id}${i}`, 'peach', 'heart', 3));
  const seated = (s: GameState, seatId: string, over: Partial<GameState['seats'][number]>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });
  const faceDown = (s: GameState, seatId = 'seat-a'): GameState => {
    const g = s.seats.find((x) => x.id === seatId)!.generals!;
    return seated(s, seatId, { generals: { main: { ...g.main, revealed: false }, deputy: { ...g.deputy!, revealed: false } } });
  };
  const usedSkills = (s: GameState) => s.log.filter((e) => e.kind === 'AbilityUsedEvent').map((e) => [e.abilityId, e.outcome, e.targetSeatId]);

  it('is a General of 3 HP with both skills in either slot', () => {
    for (const pair of [asMain, asDeputy]) {
      expect(skillsInPlay(table({}, { generals: { 'seat-a': pair } }), 'seat-a', registry).map((x) => x.skill.id)).toEqual([growth, realm]);
    }
    expect(registry.generals.get(PAIR)).toMatchObject({ kingdom: 'Shu', maxHp: 3, gender: 'male', pack: 'formation' });
  });

  describe('Quiet Growth', () => {
    // seat-a's Play Phase, begun in the log as a real one is.
    const playing = (cards: Cards = {}, o: TableOptions = {}): GameState => ({
      ...table({ drawPile: pile, ...cards }, { ...o, generals: { 'seat-a': asMain, ...o.generals } }),
      log: [{ kind: 'PhaseChangedEvent', seatId: 'seat-a', phase: 'Play' }],
    });
    const over = (s: GameState) => h.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
    const damageBy = (seatId: string, target: string, amount = 1, nature: 'normal' | 'fire' = 'normal'): QueueItem =>
      ({ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId }, target: { kind: 'seat', seatId: target }, amount, nature } });

    it.each([['Main', asMain], ['Deputy', asDeputy]] as [string, [string, string]][])('as his Play Phase ends he may draw 2, from the %s slot', (_slot, pair) => {
      const asked = over(playing({}, { generals: { 'seat-a': pair } }));
      expect(asked.phase).toBe('Play');
      expect(asked.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'use' });
      expect(askedAbout(asked)).toBe(growth);
      const s = h.use(asked);
      expect(handIds(s, 'seat-a')).toEqual(['d0', 'd1']);
      expect(usedSkills(s)).toEqual([[growth, 'used', undefined]]);
      expect(handIds(h.decline(asked), 'seat-a')).toEqual([]);
    });

    it('the cards count toward the hand limit: at the limit he discards 2', () => {
      let s = h.use(over(playing({ 'seat-a:hand': hearts(4) })));
      expect(s).toMatchObject({ phase: 'Discard', turn: { ownerSeatId: 'seat-a', discardsLeft: 2 } });
      s = h.act(s, { kind: 'DiscardCardAction', seatId: 'seat-a', cardInstanceId: 'd0' });
      s = h.act(s, { kind: 'DiscardCardAction', seatId: 'seat-a', cardInstanceId: 'd1' });
      expect(s.turn.ownerSeatId).toBe('seat-b');
      expect(handIds(s, 'seat-a')).toHaveLength(4);
    });

    it('his damage stops it: to another, to himself, and passed along a chain', () => {
      const after = (...queue: QueueItem[]) => askedAbout(over(h.run(playing(), queue)));
      expect(after(damageBy('seat-a', 'seat-b'))).toBeNull();
      expect(after(damageBy('seat-a', 'seat-a'))).toBeNull();
      const chained = seated(seated(playing(), 'seat-b', { chained: true }), 'seat-c', { chained: true });
      const burnt = h.run(chained, [damageBy('seat-a', 'seat-b', 1, 'fire')]);
      const waves = burnt.log.filter((e) => e.kind === 'DamageDealtEvent');
      expect(waves).toHaveLength(2);
      // The passed-on damage alone is enough.
      expect(askedAbout(over({ ...burnt, log: burnt.log.filter((e) => e !== waves[0]) }))).toBeNull();
    });

    it('neither lost HP nor another player’s damage stops it, nor his damage before this phase', () => {
      expect(askedAbout(over(h.run(playing(), [{ kind: 'LoseHpEffect', seatId: 'seat-b', amount: 1 }, { kind: 'LoseHpEffect', seatId: 'seat-a', amount: 1 }])))).toBe(growth);
      expect(askedAbout(over(h.run(playing(), [damageBy('seat-b', 'seat-a')])))).toBe(growth);
      const earlier = h.run(playing(), [damageBy('seat-a', 'seat-b')]);
      expect(askedAbout(over({ ...earlier, log: [...earlier.log, { kind: 'PhaseChangedEvent', seatId: 'seat-a', phase: 'Play' }] }))).toBe(growth);
    });

    it('comes only at the end of his own Play Phase', () => {
      const s = playing({}, { owner: 'seat-b' });
      const later = h.act({ ...s, log: [{ kind: 'PhaseChangedEvent', seatId: 'seat-b', phase: 'Play' }] }, { kind: 'EndPhaseAction', seatId: 'seat-b' });
      expect(askedAbout(later)).toBeNull();
      expect(later.turn.ownerSeatId).toBe('seat-c');
    });

    it('a phase cut short by Threaten Emperor ends too, before the extra turn is offered', () => {
      const s = playing({ 'seat-a:hand': [card('te', 'threaten-emperor', 'club', 1)] }, { kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Shu', 'seat-c': 'Wu', 'seat-d': 'Qun' } });
      const asked = kw.play(s, 'te', 'seat-a');
      expect(asked.phase).toBe('Play');
      expect(askedAbout(asked)).toBe(growth);
      const bought = kw.use(asked);
      expect(handIds(bought, 'seat-a')).toEqual(['d0', 'd1']);
      expect(bought).toMatchObject({ phase: 'End', pendingSelection: { reason: { kind: 'card-effect', card: { as: 'threaten-emperor' } } } });
    });

    it('a skipped Play Phase gives nothing: by a Capture, or by Decentralization as it begins', () => {
      const captured = table({ drawPile: pile }, { generals: { 'seat-a': asMain }, phase: 'Draw', flags: { skipPlay: true } });
      expect(h.settle(captured)).toMatchObject({ turn: { ownerSeatId: 'seat-b' } });
      const start = (): GameState => table({ drawPile: pile }, { generals: { 'seat-a': [PAIR, 'kingdomWars:liu-shan'] }, phase: 'Draw' });
      const asked = h.settle(start());
      expect(askedAbout(asked)).toBe('decentralization');
      const skipped = h.use(asked);
      expect(usedSkills(skipped).filter(([id]) => id === growth)).toEqual([]);
      expect(askedAbout(skipped)).toBe('decentralization'); // at the end of his turn: who takes the extra one
      expect(skipped.phase).toBe('End');
      // Declined, the phase is played and ends as any other.
      expect(askedAbout(over(h.decline(asked)))).toBe(growth);
    });

    it('his death in his Play Phase ends the turn with no ask', () => {
      const s = h.run(playing(), [{ kind: 'EliminateSeatEffect', seatId: 'seat-a' }]);
      expect(askedAbout(s)).toBeNull();
      expect(s.turn.ownerSeatId).toBe('seat-b');
    });

    it('face down, using it reveals him first', () => {
      const asked = over(faceDown(playing()));
      expect(asked.pendingChoice!.options[0].shows).toEqual({ kind: 'use', reveals: 'main' });
      const s = h.use(asked);
      expect(s.seats[0].generals).toMatchObject({ main: { revealed: true }, deputy: { revealed: false } });
      expect(handIds(s, 'seat-a')).toEqual(['d0', 'd1']);
      // Only Quiet Growth acts at this moment, so the marker of the moment would name him as well.
      for (const other of ['seat-b', 'seat-c', 'seat-d']) {
        expect(JSON.stringify(redactStateForSeat(asked, other))).not.toMatch(/quiet-growth|jiang-wan|playPhaseOver/);
      }
    });
  });

  describe('Keep the Realm', () => {
    // seat-a is Jiang Wan and Fei Yi, and seat-c is of his Kingdom; seat-b has the turn.
    const KINGDOMS: TableOptions['kingdoms'] = { 'seat-a': 'Shu', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Qun' };
    const home = (cards: Cards, o: TableOptions = {}) =>
      table({ drawPile: pile, ...cards }, { owner: 'seat-b', ...o, generals: { 'seat-a': asMain, ...o.generals }, kingdoms: { ...KINGDOMS, ...o.kingdoms } });
    const lose = (s: GameState, ...cards: string[]) => h.run(s, cards.map((cardInstanceId) => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId: 'discardPile' })));

    it.each([['Main', asMain], ['Deputy', asDeputy]] as [string, [string, string]][])('one of his Kingdom losing their last hand card draws 1, from the %s slot', (_slot, pair) => {
      const asked = lose(home({ 'seat-c:hand': hearts(1) }, { generals: { 'seat-a': pair } }), 'h0');
      expect(asked.pendingChoice).toMatchObject({ seatId: 'seat-a', reason: { abilityId: realm, targetSeatId: 'seat-c' } });
      const s = h.use(asked);
      expect(handIds(s, 'seat-c')).toEqual(['d0']);
      expect(usedSkills(s)).toEqual([[realm, 'used', 'seat-c']]);
      expect(handIds(h.decline(asked), 'seat-c')).toEqual([]);
    });

    it('works for himself', () => {
      expect(handIds(h.use(lose(home({ 'seat-a:hand': hearts(1) }), 'h0')), 'seat-a')).toEqual(['d0']);
    });

    it('asks for the last card only, and once for a whole hand, however many steps it takes', () => {
      expect(askedAbout(lose(home({ 'seat-c:hand': hearts(2) }), 'h0'))).toBeNull();
      const cards = { 'seat-c:hand': hearts(3) };
      const inSteps = lose(home(cards), 'h0', 'h1', 'h2');
      const atOnce = h.run(home(cards), [{ kind: 'DiscardZoneEffect', zoneId: 'seat-c:hand' }]);
      for (const asked of [inSteps, atOnce]) {
        expect(askedAbout(asked)).toBe(realm);
        const s = h.use(asked);
        expect(askedAbout(s)).toBeNull();
        expect(handIds(s, 'seat-c')).toEqual(['d0']);
      }
    });

    it('asks when the last Shan is played, and the Shan still works', () => {
      const s = h.play(home({ 'seat-b:hand': [card('sha', 'sha')], 'seat-c:hand': [card('shan', 'shan', 'heart', 2)] }), 'sha', 'seat-c');
      const asked = h.respond(s, 'shan');
      expect(askedAbout(asked)).toBe(realm);
      const done = h.use(asked);
      expect(handIds(done, 'seat-c')).toEqual(['d0']);
      expect(hp(done, 'seat-c')).toBe(4);
    });

    it('asks when the last card is stolen', () => {
      const s = h.play(home({ 'seat-b:hand': [card('st', 'steal', 'spade', 3)], 'seat-c:hand': hearts(1) }), 'st', 'seat-c');
      const asked = s.pendingChoice?.verb === 'use' ? s : h.choose(s, 'hand');
      expect(askedAbout(asked)).toBe(realm);
      const done = h.use(asked);
      expect(handIds(done, 'seat-b')).toEqual(['h0']);
      expect(handIds(done, 'seat-c')).toEqual(['d0']);
    });

    it('does not ask in the loser’s own turn, and does ask in his own turn for another', () => {
      expect(askedAbout(lose(home({ 'seat-c:hand': hearts(1) }, { owner: 'seat-c' }), 'h0'))).toBeNull();
      expect(askedAbout(lose(home({ 'seat-a:hand': hearts(1) }, { owner: 'seat-a' }), 'h0'))).toBeNull();
      expect(askedAbout(lose(home({ 'seat-c:hand': hearts(1) }, { owner: 'seat-a' }), 'h0'))).toBe(realm);
    });

    it('leaves out another Kingdom, a player with none shown, an Ambitionist, and a card lost from elsewhere', () => {
      expect(askedAbout(lose(home({ 'seat-d:hand': hearts(1) }), 'h0'))).toBeNull();
      expect(askedAbout(lose(faceDown(home({ 'seat-c:hand': hearts(1) }), 'seat-c'), 'h0'))).toBeNull();
      expect(askedAbout(lose(seated(home({ 'seat-c:hand': hearts(1) }), 'seat-c', { allegiance: 'ambitionist' }), 'h0'))).toBeNull();
      expect(askedAbout(lose(home({ 'seat-c:equip': [card('w', 'crossbow')] }), 'w'))).toBeNull();
      // As an Ambitionist he keeps it for himself alone.
      const alone = seated(home({ 'seat-a:hand': hearts(1), 'seat-c:hand': hearts(1, 'k') }), 'seat-a', { allegiance: 'ambitionist' });
      expect(askedAbout(lose(alone, 'k0'))).toBeNull();
      expect(askedAbout(lose(alone, 'h0'))).toBe(realm);
    });

    it('does not ask about an eliminated player, whose cards are discarded', () => {
      const s = kw.run(home({ 'seat-c:hand': hearts(2) }), [{ kind: 'EliminateSeatEffect', seatId: 'seat-c' }]);
      expect(ids(s, 'discardPile').sort()).toEqual(['h0', 'h1']);
      expect(askedAbout(s)).toBeNull();
    });

    it('face down, using it reveals him; made an Ambitionist by it, he gives nothing', () => {
      const s = faceDown(home({ 'seat-c:hand': hearts(1) }));
      const shown = h.use(lose(s, 'h0'));
      expect(shown.seats[0].generals!.main.revealed).toBe(true);
      expect(handIds(shown, 'seat-c')).toEqual(['d0']);

      // seat-c and seat-d already hold both places of Shu.
      const full = seated(seated(home({ 'seat-c:hand': hearts(1) }, { kingdoms: { 'seat-d': 'Shu' } }), 'seat-c', { allegiance: 'kingdom' }), 'seat-d', { allegiance: 'kingdom' });
      const asked = kw.run(faceDown(full), [{ kind: 'MoveCardEffect', cardInstanceId: 'h0', toZoneId: 'discardPile' }]);
      expect(askedAbout(asked)).toBe(realm);
      const after = kw.use(asked);
      expect(after.seats[0]).toMatchObject({ allegiance: 'ambitionist', generals: { main: { revealed: true } } });
      expect(handIds(after, 'seat-c')).toEqual([]);
      expect(usedSkills(after)).toEqual([]);
    });

    it('in the middle of a hand swap, the drawn card stays with the player who gave their hand away', () => {
      const s = home({ 'seat-c:hand': hearts(2, 'c'), 'seat-d:hand': hearts(1, 'q') });
      const swap = h.run(s, [
        ...['c0', 'c1'].map((cardInstanceId) => ({ kind: 'MoveCardEffect' as const, cardInstanceId, toZoneId: 'seat-d:hand' })),
        { kind: 'MoveCardEffect', cardInstanceId: 'q0', toZoneId: 'seat-c:hand' },
      ]);
      expect(askedAbout(swap)).toBe(realm);
      const done = h.use(swap);
      expect(handIds(done, 'seat-c').sort()).toEqual(['d0', 'q0']);
      expect(handIds(done, 'seat-d').sort()).toEqual(['c0', 'c1']);
      expect(askedAbout(done)).toBeNull();
    });
  });
});

describe('Kingdom Wars Ma Dai', () => {
  const DAI = 'kingdomWars:ma-dai';
  const sneak = 'kingdomWars:sneak-attack';
  const FILLER = 'filler-meng-huo';
  type Cards = Record<string, CardInstance[]>;
  const others = ['seat-b', 'seat-c', 'seat-d', 'seat-e', 'seat-f'];
  const of = (s: GameState, seatId: string) => s.seats.find((x) => x.id === seatId)!;
  const seated = (s: GameState, seatId: string, over: Partial<GameState['seats'][number]>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });
  const sent = (s: GameState, viewer: string) => JSON.parse(JSON.stringify([redactStateForSeat(s, viewer), redactEventsForSeat(s, s.log, viewer)]));
  const outcomes = (s: GameState) => abilityLog(s).flatMap((e) => (e.kind === 'AbilityUsedEvent' && e.abilityId === sneak ? [[e.outcome, e.targetSeatId]] : []));
  const pile = (suit: CardInstance['suit']) => [card('j', 'shan', suit), ...Array.from({ length: 12 }, (_, i) => card(`d${i}`, 'shan', 'spade'))];
  // Six seats: seat-d is at distance 3, 2 with Horsemanship. His turn begins: seat-f's has just ended.
  const begin = (suit: CardInstance['suit'] = 'heart', cards: Cards = {}, o: TableOptions = {}) =>
    kw.settle(table({ drawPile: pile(suit), 'seat-a:hand': [card('a1', 'shan')], ...cards }, { seats: 6, owner: 'seat-f', phase: 'End', ...o, generals: { 'seat-a': [DAI, FILLER], ...o.generals } }));
  const asks = (s: GameState) => askedAbout(s) === sneak && s.pendingChoice?.verb === 'use';
  const red = (seatId: string) => ({ [colourBarredFlag(seatId, 'red')]: true });
  const black = (seatId: string) => ({ [colourBarredFlag(seatId, 'black')]: true });

  it('is a Shu General of 4 HP with both skills in either slot', () => {
    expect(registry.generals.get(DAI)).toMatchObject({ kingdom: 'Shu', maxHp: 4, gender: 'male', pack: 'momentum' });
    for (const pair of [[DAI, FILLER], [FILLER, DAI]] as [string, string][]) {
      expect(skillsInPlay(table({}, { generals: { 'seat-a': pair } }), 'seat-a', registry).map((x) => x.skill.id)).toEqual(['horsemanship', sneak]);
    }
  });

  it('Horsemanship makes others 1 closer, and adds up with Ma Chao’s', () => {
    const from = (pair: [string, string]) => others.map((id) => seatDistance(table({}, { seats: 6, generals: { 'seat-a': pair } }), 'seat-a', id, registry));
    expect([from([FILLER, FILLER]), from([DAI, FILLER]), from(['kingdomWars:ma-chao', DAI])]).toEqual([[1, 2, 3, 2, 1], [1, 1, 2, 1, 1], [1, 1, 1, 1, 1]]);
  });

  describe('Sneak Attack', () => {
    it.each([['heart', 'red'], ['diamond', 'red'], ['spade', 'black'], ['club', 'black']] as const)('a %s bars %s hand cards of the player he must pick at distance 1, until the turn ends', (suit, colour) => {
      const asked = begin(suit);
      expect([asked.phase, asks(asked)]).toEqual(['Start', true]);
      const picking = kw.use(asked);
      expect(picking.pendingSelection).toMatchObject({ seatId: 'seat-a', of: 'seats', eligibleIds: ['seat-b', 'seat-c', 'seat-e', 'seat-f'], min: 1, max: 1 });
      expect(ids(picking, 'discardPile')).toContain('j');
      expect(() => kw.cancel(picking)).toThrow();
      expect(() => kw.select(picking, 'seat-d')).toThrow();
      expect(() => kw.select(picking)).toThrow();
      const s = kw.select(picking, 'seat-c');
      expect([outcomes(s), barredColours(s, 'seat-c'), s.phase]).toEqual([[[`${colour}-barred`, 'seat-c']], [colour], 'Play']);
      for (const id of ['seat-a', 'seat-b', 'seat-d']) expect(barredColours(s, id)).toEqual([]);
      const next = kw.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
      expect([next.turn.ownerSeatId, barredColours(next, 'seat-c')]).toEqual(['seat-b', []]);
    });

    it('a Don’t judges nothing, and another player’s turn does not ask', () => {
      const s = kw.decline(begin());
      expect([outcomes(s), ids(s, 'drawPile')[0] === 'j', s.log.some((e) => e.kind === 'JudgmentEvent'), s.turn.flags ?? {}]).toEqual([[], false, false, {}]);
      expect(asks(begin('heart', {}, { owner: 'seat-a' }))).toBe(false);
    });

    it('with nobody at distance 1 the judgment does nothing', () => {
      // Every other player rides a defensive mount: Horsemanship makes up for it at his neighbours, and without it nobody is near.
      const mounts = Object.fromEntries(others.map((id) => [`${id}:equip`, [card(`m-${id}`, 'di-lu', 'club', 5)]]));
      expect(kw.use(begin('heart', mounts)).pendingSelection!.eligibleIds).toEqual(['seat-b', 'seat-f']);
      const s = kw.use(seated(begin('heart', mounts), 'seat-a', { silencedSlots: ['main'] }));
      expect([s.pendingSelection ?? null, outcomes(s), s.turn.flags ?? {}]).toEqual([null, [], {}]);
    });

    it('reads the distances after the judgment, and who is still alive', () => {
      const dead = kw.use(seated(begin(), 'seat-b', { eliminated: true }));
      // seat-d moved to distance 2, 1 with Horsemanship.
      expect(dead.pendingSelection!.eligibleIds).toEqual(['seat-c', 'seat-d', 'seat-e', 'seat-f']);
    });

    it('another player who changes the judgment changes the colour', () => {
      const asked = kw.use(begin('heart', { 'seat-b:hand': [card('n', 'sha', 'spade')] }, { generals: { 'seat-b': ['kingdomWars:sima-yi', FILLER] } }));
      expect(asked.pendingChoice).toMatchObject({ seatId: 'seat-b', verb: 'use' });
      const s = kw.select(kw.select(kw.use(asked), 'n'), 'seat-c');
      expect(barredColours(s, 'seat-c')).toEqual(['black']);
    });

    it('his own Beauty reads the judgment: a spade bars red', () => {
      const s = kw.use(begin('spade', {}, { generals: { 'seat-a': [DAI, 'kingdomWars:xiao-qiao'] } }));
      expect(barredColours(kw.select(s, 'seat-b'), 'seat-b')).toEqual(['red']);
    });

    it('goes on when he dies in the turn, and ends with it', () => {
      const hit = (seatId: string): Effect => ({ kind: 'DamageEffect', damage: { source: null, target: { kind: 'seat', seatId }, amount: 1, nature: 'normal' } });
      // seat-e and seat-c hold a Peach each; seat-c's is barred.
      const barredNow = kw.select(kw.use(begin('heart', { 'seat-c:hand': [card('p', 'peach', 'heart')], 'seat-e:hand': [card('q', 'peach', 'heart')] }, { hp: { 'seat-a': 1, 'seat-b': 1 } })), 'seat-c');
      let s = kw.run(barredNow, [hit('seat-a'), hit('seat-b')]);
      const askedFor: Record<string, string[]> = {};
      for (let i = 0; i < 12 && s.pendingResponse; i++) {
        const reason = s.pendingResponse.reason as { kind: string; seatId: string };
        (askedFor[reason.seatId] ??= []).push(s.pendingResponse.respondingSeatId);
        if (reason.seatId === 'seat-b') expect([of(s, 'seat-a').eliminated, s.turn.ownerSeatId, barredColours(s, 'seat-c')]).toEqual([true, 'seat-a', ['red']]);
        s = kw.pass(s);
      }
      expect(askedFor['seat-b']).toContain('seat-e');
      expect(Object.values(askedFor).flat()).not.toContain('seat-c');
      expect([s.turn.ownerSeatId, barredColours(s, 'seat-c')]).toEqual(['seat-c', []]);
    });

    it('goes on when he is removed, and when the barred player gets cards later', () => {
      const s = kw.select(kw.use(begin('heart')), 'seat-c');
      const removed = kw.run(s, [{ kind: 'RemoveGeneralEffect', seatId: 'seat-a', slot: 'main' }]);
      expect([of(removed, 'seat-a').generals!.main.removed, barredColours(removed, 'seat-c'), removed.turn.ownerSeatId]).toEqual([DAI, ['red'], 'seat-a']);
      const later = card('r', 'sha', 'heart');
      const dealt = { ...removed, zones: removed.zones.map((z) => (z.id === 'seat-c:hand' ? { ...z, cards: [later] } : z)) };
      expect(handCardBarred(dealt, 'seat-c', later, registry)).toBe(true);
    });

    it('an extra turn starts without the bar', () => {
      const s = kw.run(kw.select(kw.use(begin('heart')), 'seat-c'), [{ kind: 'GrantExtraTurnEffect', seatId: 'seat-c', resumeAfterSeatId: 'seat-a' }]);
      expect(barredColours(s, 'seat-c')).toEqual(['red']);
      const extra = kw.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
      expect([extra.turn.ownerSeatId, barredColours(extra, 'seat-c'), extra.turn.flags ?? {}]).toEqual(['seat-c', [], {}]);
    });

    it('the barred player’s death ends nothing else: he is marked no longer, and the turn goes on', () => {
      const held = { 'seat-c:hand': [card('x', 'sha', 'heart')] };
      const s = kw.select(kw.use(begin('heart', held, { hp: { 'seat-c': 1 } })), 'seat-c');
      let dead = kw.run(s, [{ kind: 'DamageEffect', damage: { source: null, target: { kind: 'seat', seatId: 'seat-c' }, amount: 1, nature: 'normal' } }]);
      for (let i = 0; i < 8 && dead.pendingResponse; i++) dead = kw.pass(dead);
      expect([of(dead, 'seat-c').eliminated, barredColours(dead, 'seat-c'), dead.turn.ownerSeatId, dead.phase]).toEqual([true, [], 'seat-a', 'Play']);
      expect(ids(dead, 'discardPile')).toContain('x');
      expect(kw.act(dead, { kind: 'EndPhaseAction', seatId: 'seat-a' }).turn.ownerSeatId).toBe('seat-b');
    });

    it('face down, he is asked to reveal first; until then, or after a Don’t, the others learn nothing', () => {
      const asked = begin('heart', {}, { generals: { 'seat-a': [FILLER, DAI, false] } });
      expect(asked.pendingChoice).toMatchObject({ verb: 'use', reason: { abilityId: sneak }, options: [{ shows: { kind: 'use', reveals: 'deputy' } }, {}] });
      const no = kw.decline(asked);
      for (const state of [asked, no]) for (const viewer of others) expect(JSON.stringify(sent(state, viewer))).not.toMatch(/sneak|ma-dai/);
      const s = kw.use(asked);
      expect([of(s, 'seat-a').generals!.deputy!.revealed, s.pendingSelection?.seatId]).toEqual([true, 'seat-a']);
    });

    it('dead before his ask is answered with the judgment done: nobody is picked', () => {
      const asked = begin();
      const owner = (asked.pendingChoice!.reason as unknown as { owner: GeneralOwner }).owner;
      const step: Effect = { kind: 'SkillStepEffect', owner, step: 'pick', data: { colour: 'red' } };
      expect(kw.run(seated({ ...asked, pendingChoice: undefined }, 'seat-a', { eliminated: true }), [step]).pendingSelection ?? null).toBeNull();
    });

    it('everyone sees the bar, and nothing of the barred hand', () => {
      const look = (suit: CardInstance['suit']) => kw.select(kw.use(begin('heart', { 'seat-c:hand': [card('x', 'sha', suit)] })), 'seat-c');
      const [one, other] = [look('heart'), look('spade')];
      for (const viewer of ['seat-a', 'seat-b', 'seat-d']) {
        expect(sent(one, viewer)).toEqual(sent(other, viewer));
        expect(barredColours(sent(one, viewer)[0], 'seat-c')).toEqual(['red']);
      }
    });
  });

  describe('a barred colour', () => {
    const hearts = (...cardIds: string[]) => cardIds.map((id, i) => card(`h${i}`, id, 'heart'));
    const spades = (...cardIds: string[]) => cardIds.map((id, i) => card(`s${i}`, id, 'spade'));
    const playable = (s: GameState, seatId = 'seat-a') => [...new Set(kw.legal(s, seatId).flatMap((a) => (a.kind === 'PlayCardAction' ? [a.cardInstanceId] : [])))];
    // seat-a's own Play Phase, its red hand cards barred.
    const mine = (cards: Cards, o: TableOptions = {}) => table(cards, { flags: red('seat-a'), ...o });

    it('no hand card of it is played, equipped or placed, and the engine refuses one', () => {
      const s = mine({ 'seat-a:hand': [...hearts('sha', 'crossbow', 'capture', 'draw-two'), ...spades('sha', 'crossbow', 'capture', 'draw-two')] });
      expect(playable(s)).toEqual(['s0', 's1', 's2', 's3']);
      expect(playable({ ...s, turn: { ...s.turn, flags: {} } })).toHaveLength(8);
      expect(() => kw.play(s, 'h0', 'seat-b')).toThrow();
      expect(() => kw.play(s, 'h1')).toThrow();
      expect(() => kw.play(s, 'h2', 'seat-b')).toThrow();
      expect(() => kw.play(s, 'h3')).toThrow();
      expect(kw.play(s, 's0', 'seat-b').pendingResponse).toBeTruthy();
    });

    it('a barred card may still be Recast, which is no use of it', () => {
      const s = mine({ 'seat-a:hand': hearts('chains'), drawPile: pile('spade') });
      expect(kw.legal(s, 'seat-a').filter((a) => a.kind === 'PlayCardAction')).toEqual([{ kind: 'PlayCardAction', seatId: 'seat-a', cardInstanceId: 'h0', targets: [] }]);
      expect(() => kw.play(s, 'h0', 'seat-b')).toThrow();
      expect(handIds(kw.play(s, 'h0'), 'seat-a')).toEqual(['j']);
    });

    // seat-a uses a card at seat-b, whose red hand cards are barred.
    const aimed = (use: CardInstance, held: CardInstance[], cards: Cards = {}, o: TableOptions = {}) => kw.play(table({ 'seat-a:hand': [use], 'seat-b:hand': held, ...cards }, { flags: red('seat-b'), ...o }), use.instanceId, 'seat-b');
    const answers = (s: GameState, seatId = 'seat-b') => kw.legal(s, seatId).flatMap((a) => (a.kind === 'RespondAction' ? [a.cardInstanceId] : a.kind === 'UseConversionAction' ? [a.via.conversionId] : []));

    it('no hand card of it answers a Sha, and the engine refuses one', () => {
      const s = aimed(card('a', 'sha'), [...hearts('shan'), ...spades('shan')]);
      expect(answers(s)).toEqual(['s0']);
      expect(() => kw.respond(s, 'h0')).toThrow();
      expect(kw.respond(s, 's0').pendingResponse).toBeNull();
    });

    it('Zhen Ji turns only hand cards of the other colour, and Guan Yu and Zhao Yun neither of theirs', () => {
      const ji = { generals: { 'seat-b': ['kingdomWars:zhen-ji', FILLER] as [string, string] } };
      expect(answers(aimed(card('a', 'sha'), spades('peach'), {}, ji))).toEqual(['overturned-country']);
      expect(answers(aimed(card('a', 'sha'), spades('peach'), {}, { ...ji, flags: black('seat-b') }))).toEqual([]);
      const yu = (o: TableOptions) => mine({ 'seat-a:hand': hearts('shan') }, { generals: { 'seat-a': ['kingdomWars:guan-yu', FILLER] }, ...o });
      const shas = (s: GameState) => kw.legal(s, 'seat-a').filter((a) => a.kind === 'UseConversionAction');
      expect(shas(yu({}))).toEqual([]);
      expect(shas(yu({ flags: {} })).length).toBeGreaterThan(0);
      // A worn card is no hand card: it may be used, and it alone is offered.
      const worn = kw.convert(table({ 'seat-a:hand': spades('shan'), 'seat-a:equip': [card('e', 'di-lu', 'club', 5)], 'seat-b:hand': [card('b', 'shan')] }, { flags: black('seat-a'), generals: { 'seat-a': ['kingdomWars:gan-ning', FILLER] } }), 'seat-a', 'surprise', 'seat-b');
      expect(worn.pendingSelection).toMatchObject({ eligibleIds: ['e'] });
      expect(() => kw.select(worn, 's0')).toThrow();
      const zhao = mine({ 'seat-a:hand': [...hearts('shan'), ...spades('shan')] }, { generals: { 'seat-a': ['kingdomWars:zhao-yun', FILLER] } });
      expect(kw.convert(zhao, 'seat-a', 'shan-as-sha', 'seat-b').pendingSelection).toMatchObject({ eligibleIds: ['s0'] });
    });

    it('reads the colour as the holder’s skills do: a spade of Xiao Qiao is red', () => {
      const qiao = { generals: { 'seat-b': ['kingdomWars:xiao-qiao', FILLER] as [string, string] } };
      const held = [card('c', 'shan', 'club'), ...spades('shan')];
      expect(answers(aimed(card('a', 'sha'), held, {}, qiao))).toEqual(['c']);
      expect(answers(aimed(card('a', 'sha'), held, {}, { ...qiao, flags: black('seat-b') }))).toEqual(['s0']);
    });

    describe('two cards used as one, with Serpent Spear', () => {
      const spear = { 'seat-a:equip': [card('sp', 'serpent-spear', 'spade', 12)] };
      const two = (hand: CardInstance[], more: Cards = {}, o: TableOptions = {}) => mine({ 'seat-a:hand': hand, ...spear, ...more }, o);
      const offered = (s: GameState) => kw.legal(s, 'seat-a').some((a) => a.kind === 'UseConversionAction');

      it('a pair of both colours is allowed, a pair of the barred one is not offered and refused', () => {
        const s = two([...hearts('shan', 'peach'), ...spades('shan')]);
        const picking = kw.convert(s, 'seat-a', 'serpent-spear', 'seat-b');
        expect(picking.pendingSelection).toMatchObject({ eligibleIds: ['h0', 'h1', 's0'], barred: [{ colour: 'red', ids: ['h0', 'h1'], freedBy: ['s0'] }] });
        expect(() => kw.select(picking, 'h0', 'h1')).toThrow();
        for (const pair of [['h0', 's0'], ['s0', 'h1']]) expect(kw.select(picking, ...pair).pendingResponse).toMatchObject({ respondingSeatId: 'seat-b' });
        expect(offered(two(hearts('shan', 'peach')))).toBe(false);
        expect(offered(two(spades('shan', 'peach')))).toBe(true);
      });

      it('the same when it answers: a Duel', () => {
        const duel = (held: CardInstance[]) => kw.play(table({ 'seat-a:hand': [card('d', 'duel')], 'seat-b:hand': held, 'seat-b:equip': spear['seat-a:equip'] }, { flags: red('seat-b') }), 'd', 'seat-b');
        const toAnswer = (held: CardInstance[]) => { let s = duel(held); for (let i = 0; i < 4 && s.pendingResponse && s.pendingResponse.context.effect.kind !== 'DamageEffect' && !answers(s).length; i++) s = kw.pass(s); return s; };
        expect(answers(toAnswer([...hearts('shan'), ...spades('shan')]))).toEqual(['serpent-spear']);
        expect(answers(duel(hearts('shan', 'peach')))).toEqual([]);
      });

      it('cards under the Wooden Ox are no hand cards: two are allowed, one with a barred hand card is not', () => {
        const ox = [card('o1', 'shan', 'heart'), card('o2', 'shan', 'diamond')];
        const picking = kw.convert(two(hearts('shan'), { 'seat-a:treasure': ox }, { treasures: true }), 'seat-a', 'serpent-spear', 'seat-b');
        expect(picking.pendingSelection!.eligibleIds).toEqual(['o1', 'o2']);
        expect(kw.select(picking, 'o1', 'o2').pendingResponse).toBeTruthy();
      });

      it('a red hand card with a black card under the Wooden Ox is allowed', () => {
        const picking = kw.convert(two(hearts('shan'), { 'seat-a:treasure': spades('shan') }, { treasures: true }), 'seat-a', 'serpent-spear', 'seat-b');
        expect(picking.pendingSelection).toMatchObject({ eligibleIds: ['h0', 's0'], barred: [{ colour: 'red', ids: ['h0'], freedBy: ['s0'] }] });
        expect(kw.select(picking, 'h0', 's0').pendingResponse).toMatchObject({ respondingSeatId: 'seat-b' });
      });

      it('Random Strike, two of one suit, offers no card of the barred colour', () => {
        const volley = (hand: CardInstance[], flags = red('seat-a')) => table({ 'seat-a:hand': hand }, { flags, generals: { 'seat-a': ['kingdomWars:yuan-shao', FILLER] } });
        const strikes = (s: GameState) => kw.legal(s, 'seat-a').some((a) => a.kind === 'UseConversionAction' && a.via.conversionId === 'random-strike');
        expect([strikes(volley(hearts('shan', 'peach'))), strikes(volley(hearts('shan', 'peach'), {}))]).toEqual([false, true]);
        const all = [...hearts('shan', 'peach'), ...spades('shan', 'peach')];
        const picking = kw.convert(volley(all), 'seat-a', 'random-strike');
        expect(picking.pendingSelection!.eligibleIds).toEqual(['s0', 's1']);
        expect(() => kw.select(picking, 'h0', 'h1')).toThrow();
      });

      it('what may not be picked is for the picker’s eyes only', () => {
        const pick = (hand: CardInstance[]) => kw.convert(two(hand), 'seat-a', 'serpent-spear', 'seat-b');
        const [one, other] = [pick([card('x', 'shan', 'heart'), card('y', 'peach')]), pick([card('x', 'shan'), card('y', 'peach')])];
        expect(sent(one, 'seat-a')[0].pendingSelection.barred).toBeDefined();
        for (const viewer of ['seat-b', 'seat-c']) expect(sent(one, viewer)).toEqual(sent(other, viewer));
      });
    });

    it('a card under the Wooden Ox, a stored one and Eight Trigrams are free', () => {
      const s = mine({ 'seat-a:hand': hearts('sha'), 'seat-a:treasure': [card('o', 'sha', 'heart')] }, { treasures: true });
      expect(playable(s)).toEqual(['o']);
      const asked = aimed(card('a', 'sha'), hearts('shan'), { 'seat-b:equip': [card('et', 'eight-trigrams', 'heart', 2)], drawPile: pile('heart') });
      expect(asked.pendingChoice).toMatchObject({ seatId: 'seat-b', verb: 'use' });
      const mi = mine({ 'seat-a:stash': [card('f', 'shan', 'heart')] }, { generals: { 'seat-a': ['kingdomWars:deng-ai', FILLER] } });
      const raid = findSkill(registry, 'kingdomWars:swift-raid')!.conversions![0];
      expect(conversionCards(mi, 'seat-a', raid, registry).map((c) => c.instanceId)).toEqual(['f']);
    });

    describe('Wuxie', () => {
      // seat-a uses Draw Two; seat-b is barred from red.
      const tool = (held: CardInstance[], cards: Cards = {}) => kw.play(table({ 'seat-a:hand': [card('t', 'draw-two')], 'seat-b:hand': held, drawPile: pile('spade'), ...cards }, { flags: red('seat-b') }), 't');
      it('a player whose only Wuxie is barred is not asked, as one who has none', () => {
        expect(tool(spades('wuxie')).pendingResponse?.respondingSeatId).toBe('seat-b');
        const [barred, none] = [tool(hearts('wuxie')), tool(hearts('shan'))];
        expect([barred.pendingResponse, none.pendingResponse]).toEqual([null, null]);
        for (const viewer of ['seat-a', 'seat-c', 'seat-d']) expect(sent(barred, viewer)).toEqual(sent(none, viewer));
      });
      it('with both, only the free one may be used', () => {
        const s = tool([...hearts('wuxie'), ...spades('wuxie')]);
        expect(answers(s)).toEqual(['s0']);
        expect(() => kw.respond(s, 'h0')).toThrow();
      });
      it('a Wuxie Kingdom is barred as a plain one is', () => {
        expect(answers(tool(spades('wuxie-guo')))).toEqual(['s0']);
        expect(tool(hearts('wuxie-guo')).pendingResponse).toBeNull();
      });
      it('a player whose only answer is a barred conversion is not asked', () => {
        const liang = (flags: Record<string, boolean>) =>
          kw.play(table({ 'seat-a:hand': [card('t', 'draw-two')], 'seat-b:hand': spades('shan'), drawPile: pile('spade') }, { flags, generals: { 'seat-b': ['kingdomWars:fire-zhuge-liang', FILLER] } }), 't');
        expect(answers(liang(red('seat-b')))).toEqual(['see-through']);
        expect(liang(black('seat-b')).pendingResponse).toBeNull();
      });
      it('one under the Wooden Ox is free', () => {
        const s = kw.play(table({ 'seat-a:hand': [card('t', 'draw-two')], 'seat-b:treasure': [card('o', 'wuxie', 'heart')], drawPile: pile('spade') }, { flags: red('seat-b'), treasures: true }), 't');
        expect(answers(s)).toEqual(['o']);
      });
    });

    describe('a rescue', () => {
      const dying = (held: CardInstance[], o: TableOptions = {}) =>
        kw.run(table({ 'seat-b:hand': held }, { hp: { 'seat-d': 1 }, flags: red('seat-b'), ...o }), [{ kind: 'DamageEffect', damage: { source: null, target: { kind: 'seat', seatId: 'seat-d' }, amount: 1, nature: 'normal' } }]);
      const askedSeats = (s: GameState) => { const out: string[] = []; for (let i = 0; i < 8 && s.pendingResponse; i++) { out.push(s.pendingResponse.respondingSeatId); s = kw.pass(s); } return out; };
      it('a player whose only Peach is barred is not asked, as one who has none', () => {
        expect(askedSeats(dying(hearts('peach'), { flags: {} }))).toContain('seat-b');
        expect(askedSeats(dying(hearts('peach')))).not.toContain('seat-b');
        for (const viewer of ['seat-a', 'seat-c', 'seat-d']) expect(sent(dying(hearts('peach')), viewer)).toEqual(sent(dying(hearts('shan')), viewer));
      });
      it('a player whose only answer is a barred conversion is not asked', () => {
        const tuo = { generals: { 'seat-b': ['kingdomWars:hua-tuo', FILLER] as [string, string] } };
        expect(askedSeats(dying(hearts('shan'), { ...tuo, flags: {} }))).toContain('seat-b');
        expect(askedSeats(dying(hearts('shan'), tuo))).not.toContain('seat-b');
      });
      it('dying himself, he is asked as always and may use a Wine of the other colour but no barred Peach', () => {
        const s = kw.run(table({ 'seat-b:hand': [...hearts('peach'), ...spades('wine')] }, { hp: { 'seat-b': 1 }, flags: red('seat-b') }), [{ kind: 'DamageEffect', damage: { source: null, target: { kind: 'seat', seatId: 'seat-b' }, amount: 1, nature: 'normal' } }]);
        let asked = s;
        for (let i = 0; i < 6 && asked.pendingResponse && asked.pendingResponse.respondingSeatId !== 'seat-b'; i++) asked = kw.pass(asked);
        expect(answers(asked)).toEqual(['s0']);
        expect(() => kw.respond(asked, 'h0')).toThrow();
      });
    });

    it('discards, costs, a Compete and a card shown take any hand card', () => {
      // Discard Phase.
      const over = kw.act(mine({ 'seat-a:hand': hearts('shan', 'shan'), drawPile: pile('spade') }, { hp: { 'seat-a': 1 } }), { kind: 'EndPhaseAction', seatId: 'seat-a' });
      expect([over.phase, over.turn.ownerSeatId]).toEqual(['Discard', 'seat-a']);
      const discarded = kw.act(over, { kind: 'DiscardCardAction', seatId: 'seat-a', cardInstanceId: 'h0' });
      expect(ids(discarded, 'discardPile')).toContain('h0');
      // A card given (Benevolence).
      const given = give(mine({ 'seat-a:hand': hearts('shan') }, { generals: { 'seat-a': ['kingdomWars:liu-bei', FILLER] } }), 'kingdomWars:benevolence', 'seat-b', 'h0');
      expect(handIds(given, 'seat-b')).toEqual(['h0']);
      // A Compete (Heaven's Justice), by both.
      const compete = table({ 'seat-a:hand': hearts('shan'), 'seat-b:hand': [card('y', 'shan', 'diamond', 2)] }, { flags: { ...red('seat-a'), ...red('seat-b') }, generals: { 'seat-a': ['kingdomWars:taishi-ci', FILLER] } });
      let s = kw.useSkill(compete, 'seat-a', 'heavens-justice');
      while (s.pendingSelection) s = kw.select(s, s.pendingSelection.of === 'seats' ? 'seat-b' : s.pendingSelection.seatId === 'seat-a' ? 'h0' : 'y');
      expect(ids(s, 'discardPile')).toEqual(expect.arrayContaining(['h0', 'y']));
      // A card shown, then discarded to pay (Fire Attack).
      let fire = kw.play(table({ 'seat-a:hand': [card('fa', 'blaze', 'club'), ...hearts('shan')], 'seat-b:hand': [card('y', 'shan', 'heart')] }, { flags: { ...red('seat-a'), ...red('seat-b') } }), 'fa', 'seat-b');
      fire = kw.select(fire, 'y');
      expect(fire.pendingSelection).toMatchObject({ seatId: 'seat-a', eligibleIds: ['h0'] });
    });

    describe('a judgment that another player may change', () => {
      const SIMA = 'kingdomWars:sima-yi';
      const ZHANG = 'kingdomWars:zhang-jiao';
      // seat-a judges while seat-b, whose red hand cards are barred, may have a say.
      const judging = (held: CardInstance[], general: string, o: { shown?: boolean; flags?: Record<string, boolean> } = {}) =>
        kw.run(table({ 'seat-b:hand': held, drawPile: pile('spade') }, { flags: o.flags ?? red('seat-b'), generals: { 'seat-a': [DAI, FILLER], 'seat-b': [general, FILLER, o.shown ?? true] } }), [
          { kind: 'JudgeEffect', seatId: 'seat-a', reader: { kind: 'skill', owner: { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: sneak } } },
        ]);

      it('Demonic Talent plays a hand card: a barred one is not offered, and the engine refuses it', () => {
        const asked = judging([...hearts('sha'), ...spades('sha')], SIMA);
        expect(asked.pendingChoice).toMatchObject({ seatId: 'seat-b', reason: { abilityId: 'devil' } });
        const picking = kw.use(asked);
        expect(picking.pendingSelection).toMatchObject({ seatId: 'seat-b', eligibleIds: ['s0'] });
        expect(() => kw.select(picking, 'h0')).toThrow();
        expect(handIds(kw.select(picking, 's0'), 'seat-b')).toEqual(['h0']);
      });

      it('with only barred cards he is not asked; without the bar he is, with them all', () => {
        expect(askedAbout(judging(hearts('sha', 'shan'), SIMA))).not.toBe('devil');
        const free = kw.use(judging(hearts('sha', 'shan'), SIMA, { flags: {} }));
        expect(free.pendingSelection).toMatchObject({ seatId: 'seat-b', eligibleIds: ['h0', 'h1'] });
      });

      it('face down and not asked, he looks to the others like a General with no such skill', () => {
        const [he, plain] = [SIMA, FILLER].map((general) => judging(hearts('sha'), general, { shown: false }));
        for (const viewer of ['seat-a', 'seat-c', 'seat-d']) expect(sent(he, viewer)).toEqual(sent(plain, viewer));
      });

      it('Dark Magic interchanges the cards, which is no play: a barred one may be taken', () => {
        expect(kw.use(judging(spades('sha'), ZHANG, { flags: black('seat-b') })).pendingSelection).toMatchObject({ seatId: 'seat-b', eligibleIds: ['s0'] });
      });
    });

    it('a Coerced player cannot use a barred Sha: nobody is attacked', () => {
      const coerced = (flags: Record<string, boolean>) => {
        let s = table({ 'seat-a:hand': [card('co', 'coerce', 'club')], 'seat-b:hand': hearts('sha'), 'seat-b:equip': [card('w', 'crossbow', 'club', 1)], 'seat-c:hand': spades('shan') }, { flags });
        s = kw.act(s, { kind: 'PlayCardAction', seatId: 'seat-a', cardInstanceId: 'co', targets: [{ kind: 'seat', seatId: 'seat-b' }, { kind: 'seat', seatId: 'seat-c' }] });
        expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
        return s;
      };
      expect(answers(coerced({}))).toEqual(['h0']);
      const s = coerced(red('seat-b'));
      expect(answers(s)).toEqual([]);
      expect(() => kw.respond(s, 'h0')).toThrow();
      expect(handIds(kw.pass(s), 'seat-a')).toEqual(['w']);
    });

    it('with no bar, nothing is added to the turn or to a selection', () => {
      const picking = kw.convert(table({ 'seat-a:hand': [...hearts('shan'), ...spades('shan')], 'seat-a:equip': [card('sp', 'serpent-spear', 'spade', 12)] }), 'seat-a', 'serpent-spear', 'seat-b');
      expect('barred' in picking.pendingSelection!).toBe(false);
    });
  });
});

describe('Kingdom Wars Lady Mi', () => {
  const MI = 'kingdomWars:mi-fu-ren';
  const gentle = 'kingdomWars:gentlewoman';
  const heir = 'kingdomWars:save-the-heir';
  const bold = 'kingdomWars:bold-resolve';
  const FILLER = 'filler-meng-huo';
  const PLAIN = 'filler-xu-huang';
  type Cards = Record<string, CardInstance[]>;
  const of = (s: GameState, seatId: string) => s.seats.find((x) => x.id === seatId)!;
  const seated = (s: GameState, seatId: string, over: Partial<GameState['seats'][number]>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });
  const sent = (s: GameState, viewer: string) => JSON.stringify([redactStateForSeat(s, viewer), redactEventsForSeat(s, s.log, viewer)]);
  const pile = Array.from({ length: 12 }, (_, i) => card(`d${i}`, 'shan', 'spade'));
  const hers = { slot: 'main' as const, skillId: bold, ofPlayer: true as const };
  const offered = (s: GameState, skillId: string) => kw.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === skillId);
  // What happened, in order: the events this General is about.
  const story = (s: GameState) => s.log.flatMap((e) => {
    if (e.kind === 'GeneralRevealedEvent') return ['revealed'];
    if (e.kind === 'GeneralRemovedEvent') return ['removed'];
    if (e.kind === 'CardsDrawnEvent') return [`${e.seatId} drew ${e.cardInstanceIds.length}`];
    if (e.kind === 'HealEvent') return ['healed'];
    if (e.kind === 'SkillGainedEvent') return [`${e.seatId} gained`];
    return [];
  });

  it('is a Shu General of 3 HP with both skills in either slot', () => {
    expect(registry.generals.get(MI)).toMatchObject({ kingdom: 'Shu', maxHp: 3, gender: 'female', pack: 'momentum' });
    for (const pair of [[MI, FILLER], [FILLER, MI]] as [string, string][]) {
      expect(skillsInPlay(table({}, { generals: { 'seat-a': pair } }), 'seat-a', registry).map((x) => x.skill.id)).toEqual([gentle, heir]);
    }
  });

  it('no General prints Bold Resolve; the registry has it', () => {
    expect([...registry.generals.values()].some((g) => g.skills.some((x) => x.id === bold))).toBe(false);
    expect(findSkill(registry, bold)?.id).toBe(bold);
  });

  // seat-a has her at 2 of 4 HP. `slot`: where she is.
  const withHer = (slot: 'main' | 'deputy' = 'main', shown = true, cards: Cards = {}, o: TableOptions = {}) =>
    table({ drawPile: pile, ...cards }, { hp: { 'seat-a': 2 }, ...o, generals: { 'seat-a': slot === 'main' ? [MI, FILLER, shown] : [FILLER, MI, shown], ...o.generals } });

  describe('Save the Heir and Gentlewoman', () => {
    it.each(['main', 'deputy'] as const)('face up as %s: pick, removal, recover, gain, 2 cards', (slot) => {
      const picking = kw.useSkill(withHer(slot), 'seat-a', heir);
      expect(picking.pendingSelection).toMatchObject({ seatId: 'seat-a', of: 'seats', eligibleIds: ['seat-a', 'seat-b', 'seat-c', 'seat-d'], min: 1, max: 1 });
      const asked = kw.select(picking, 'seat-c');
      expect([askedAbout(asked), asked.pendingChoice?.seatId, of(asked, 'seat-a').generals![slot]!.removed]).toEqual([gentle, 'seat-a', MI]);
      const s = kw.use(asked);
      expect(story(s)).toEqual(['removed', 'healed', 'seat-c gained', 'seat-c drew 2']);
      expect([hp(s, 'seat-a'), of(s, 'seat-c').gainedSkills, handIds(s, 'seat-c').length, offered(s, heir)]).toEqual([3, [hers], 2, false]);
      expect([of(s, 'seat-a').maxCombinedHp, skillsInPlay(s, 'seat-a', registry).map((x) => x.skill.id)]).toEqual([4, []]);
    });

    it.each(['main', 'deputy'] as const)('face down as %s: reveal, 2 cards, then a pick that cannot be cancelled', (slot) => {
      const before = withHer(slot, false);
      const asked = kw.useSkill(before, 'seat-a', heir);
      expect([of(asked, 'seat-a').generals![slot]!.revealed, askedAbout(asked), asked.pendingChoice?.verb]).toEqual([true, gentle, 'use']);
      const picking = kw.use(asked);
      expect([handIds(picking, 'seat-a').length, askedAbout(picking), picking.pendingSelection?.onCancel]).toEqual([2, heir, undefined]);
      expect(() => kw.cancel(picking)).toThrow();
      const s = kw.use(kw.select(picking, 'seat-b'));
      expect(story(s)).toEqual(['revealed', 'seat-a drew 2', 'removed', 'healed', 'seat-b gained', 'seat-b drew 2']);
    });

    it('a pick that times out: face up it is cancelled, face down the first player is picked, herself', () => {
      const timeout = (s: GameState) => kw.act(s, defaultActionsFor(s, kw.legal(s, 'seat-a'), registry)[0]);
      const up = timeout(kw.useSkill(withHer(), 'seat-a', heir));
      expect([of(up, 'seat-a').generals!.main.removed, up.pendingSelection ?? null]).toEqual([undefined, null]);
      let down = kw.useSkill(withHer('main', false), 'seat-a', heir);
      while (down.pendingChoice || down.pendingSelection) down = timeout(down);
      expect([story(down), of(down, 'seat-a').gainedSkills]).toEqual([['revealed', 'removed', 'seat-a gained'], [hers]]);
    });

    it('face up, a cancelled pick changes nothing', () => {
      const s = kw.cancel(kw.useSkill(withHer(), 'seat-a', heir));
      expect([of(s, 'seat-a').generals!.main.removed, story(s), offered(s, heir)]).toEqual([undefined, [], true]);
    });

    it('a Don’t to both asks leaves the rest as it is', () => {
      const s = kw.decline(kw.select(kw.decline(kw.useSkill(withHer('main', false), 'seat-a', heir)), 'seat-b'));
      expect([story(s), hp(s, 'seat-a')]).toEqual([['revealed', 'removed', 'seat-b gained', 'seat-b drew 2'], 2]);
    });

    it('given to herself: she gains it and draws nothing', () => {
      const s = kw.decline(kw.select(kw.useSkill(withHer(), 'seat-a', heir), 'seat-a'));
      expect([story(s), of(s, 'seat-a').gainedSkills]).toEqual([['removed', 'seat-a gained'], [hers]]);
    });

    it('a player who has it already still draws', () => {
      const s = kw.decline(kw.select(kw.useSkill(seated(withHer(), 'seat-b', { gainedSkills: [hers] }), 'seat-a', heir), 'seat-b'));
      expect([of(s, 'seat-b').gainedSkills, handIds(s, 'seat-b').length]).toEqual([[hers], 2]);
    });

    it('at full HP there is nothing to recover, so no ask', () => {
      const s = kw.select(kw.useSkill(withHer('main', true, {}, { hp: {} }), 'seat-a', heir), 'seat-b');
      expect([s.pendingChoice ?? null, story(s)]).toEqual([null, ['removed', 'seat-b gained', 'seat-b drew 2']]);
    });

    it('is not offered outside her Play Phase, nor when she is silenced', () => {
      expect(offered(withHer(), heir)).toBe(true);
      expect(offered(withHer('main', true, {}, { owner: 'seat-b' }), heir)).toBe(false);
      expect(offered(seated(withHer(), 'seat-a', { silencedSlots: ['main'] }), heir)).toBe(false);
    });

    it('while the pick and the asks wait, the other seats learn no card and no hidden General', () => {
      const asked = kw.useSkill(withHer('deputy', false, { drawPile: [card('p1', 'peach', 'heart'), card('p2', 'peach', 'heart')] }), 'seat-a', heir);
      const picking = kw.use(asked);
      for (const viewer of ['seat-b', 'seat-c', 'seat-d']) {
        for (const s of [asked, picking]) expect(sent(s, viewer)).not.toContain(FILLER);
        expect(sent(picking, viewer)).not.toContain('"peach"');
      }
    });
  });

  describe('Gentlewoman', () => {
    const reveal = (slot: 'main' | 'deputy'): Effect => ({ kind: 'RevealGeneralEffect', seatId: 'seat-a', slot });

    it('each reveal asks: turned face down and revealed again, she draws again', () => {
      const once = kw.use(kw.run(withHer('main', false), [reveal('main')]));
      expect(story(once)).toEqual(['revealed', 'seat-a drew 2']);
      const again = kw.run(once, [{ kind: 'HideGeneralEffect', seatId: 'seat-a', slot: 'main' }, reveal('main')]);
      expect(askedAbout(again)).toBe(gentle);
      expect(handIds(kw.use(again), 'seat-a')).toHaveLength(4);
    });

    it('the other General’s reveal does not ask', () => {
      const s = kw.run(table({ drawPile: pile }, { generals: { 'seat-a': [PLAIN, MI, false] } }), [reveal('main')]);
      expect(askedAbout(s)).not.toBe(gentle);
    });

    it('her death reveals her and gives nothing', () => {
      const s = kw.run(withHer('main', false), [{ kind: 'EliminateSeatEffect', seatId: 'seat-a' }]);
      expect([of(s, 'seat-a').eliminated, s.pendingChoice ?? null, handIds(s, 'seat-a')]).toEqual([true, null, []]);
    });

    it.each([[false, ['revealed', 'seat-a drew 2', 'removed', 'healed']], [true, ['removed', 'healed']]])('removed by another player’s skill (face up: %s)', (shown, told) => {
      let s = kw.run(withHer('deputy', shown as boolean), removeGeneral(withHer('deputy', shown as boolean), 'seat-a', 'deputy', 'kingdomWars:pierce-the-heart'));
      while (askedAbout(s) === gentle) s = kw.use(s);
      expect(story(s)).toEqual(told);
    });

    it('Zhang Ren pierces her: 2 cards, then 1 HP back', () => {
      // seat-b has a Kingdom shown by its Main General; she is its face-down Deputy.
      const start = table({ drawPile: pile, 'seat-a:hand': [card('s1', 'sha')] }, { kingdoms: { 'seat-a': 'Qun' }, hp: { 'seat-b': 2 }, generals: { 'seat-a': ['kingdomWars:zhang-ren', FILLER], 'seat-b': [PLAIN, MI] } });
      const faceDown = seated(start, 'seat-b', { generals: { ...of(start, 'seat-b').generals!, deputy: { generalDefinitionId: MI, revealed: false } } });
      const pierce = kw.pass(kw.play(faceDown, 's1', 'seat-b'));
      expect(askedAbout(pierce)).toBe('kingdomWars:pierce-the-heart');
      // The 1 card is the rounding draw of a seat with both Generals up.
      const s = kw.use(kw.use(kw.use(pierce)));
      expect([story(s), hp(s, 'seat-b')]).toEqual([['revealed', 'seat-b drew 1', 'seat-b drew 2', 'removed', 'healed'], 3]);
    });

    it('the other General’s removal does not ask', () => {
      const s = kw.run(withHer('main'), removeGeneral(withHer('main'), 'seat-a', 'deputy'));
      expect([of(s, 'seat-a').generals!.deputy!.removed, s.pendingChoice ?? null]).toEqual([FILLER, null]);
    });
  });

  describe('Bold Resolve', () => {
    // seat-b holds it; seat-a and seat-b show Wu, seat-c and seat-d Qun. seat-a's Play Phase.
    const boldTable = (cards: Cards = {}, o: TableOptions & { holders?: string[] } = {}) => {
      const t = table(
        { drawPile: pile, 'seat-a:hand': [card('s1', 'sha'), card('s2', 'sha'), card('w1', 'wine')], ...cards },
        { kingdoms: { 'seat-a': 'Wu', 'seat-b': 'Wu', 'seat-c': 'Qun', 'seat-d': 'Qun' }, ...o },
      );
      return (o.holders ?? ['seat-b']).reduce((s, id) => seated(s, id, { gainedSkills: [hers] }), t);
    };
    const asks = (s: GameState) => askedAbout(s) === bold;
    const shot = (s: GameState, id = 's1', ...targets: string[]) => kw.play(s, id, ...(targets.length ? targets : ['seat-d']));
    const hit = (s: GameState, id = 's1') => kw.pass(shot(s, id));

    it('asks the user once the Sha is resolved, and gives the Sha back', () => {
      const asked = hit(boldTable());
      expect([hp(asked, 'seat-d'), ids(asked, 'discardPile')]).toEqual([3, ['s1']]);
      expect(asked.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'use', reason: { abilityId: bold, owner: { seatId: 'seat-b' }, targetSeatId: 'seat-a', cardId: 'sha' } });
      const s = kw.use(asked);
      expect([handIds(s, 'seat-a').sort(), ids(s, 'discardPile'), s.phase]).toEqual([['s1', 's2', 'w1'], [], 'Play']);
      expect(abilityLog(s).filter((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === bold)).toMatchObject([{ owner: { seatId: 'seat-b' }, outcome: 'took-back', targetSeatId: 'seat-a' }]);
    });

    it('a Don’t leaves it in the discard pile', () => {
      const s = kw.decline(hit(boldTable()));
      expect([handIds(s, 'seat-a').sort(), ids(s, 'discardPile')]).toEqual([['s2', 'w1'], ['s1']]);
    });

    it('asks after a dodged Sha too', () => {
      const s = kw.respond(shot(boldTable({ 'seat-d:hand': [card('x', 'shan', 'heart')] })), 'x');
      expect(asks(s)).toBe(true);
    });

    it('the holder’s own Sha, whatever has become of the Generals', () => {
      const own = boldTable({}, { holders: ['seat-a'] });
      const slots = of(own, 'seat-a').generals!;
      const down = { main: { ...slots.main, revealed: false }, deputy: { ...slots.deputy!, revealed: false } };
      const soldier = { main: { generalDefinitionId: 'kingdomWars:soldier-shu-female', revealed: true, removed: MI }, deputy: slots.deputy };
      for (const over of [{}, { generals: down, kingdom: 'hidden' as const }, { allegiance: 'ambitionist' as const }, { silencedSlots: ['main' as const, 'deputy' as const] }, { generals: soldier }]) {
        const asked = hit(seated(own, 'seat-a', over));
        expect([asks(asked), asked.pendingChoice?.seatId]).toEqual([true, 'seat-a']);
        expect(asked.pendingChoice!.options[0].shows).toEqual({ kind: 'use' });
        expect(handIds(kw.use(asked), 'seat-a')).toContain('s1');
      }
    });

    it('another holder must show the same Kingdom as the user', () => {
      const down = (s: GameState, seatId: string) => seated(s, seatId, { generals: { main: { ...of(s, seatId).generals!.main, revealed: false }, deputy: { ...of(s, seatId).generals!.deputy!, revealed: false } } });
      expect(asks(hit(boldTable({}, { holders: ['seat-c'] })))).toBe(false);
      expect(asks(hit(down(boldTable(), 'seat-b')))).toBe(false);
      expect(asks(hit(down(boldTable(), 'seat-a')))).toBe(false);
      expect(asks(hit(down(down(boldTable(), 'seat-a'), 'seat-b')))).toBe(false);
      expect(asks(hit(seated(boldTable(), 'seat-b', { allegiance: 'ambitionist' })))).toBe(false);
      expect(asks(hit(seated(seated(boldTable(), 'seat-b', { allegiance: 'ambitionist' }), 'seat-a', { allegiance: 'ambitionist' })))).toBe(false);
    });

    it('a face-down player of the same Kingdom is not given away: nothing any seat is sent differs from a foe’s Sha, during it or after', () => {
      const down = (kingdom: 'Wu' | 'Wei', main: string) => shot(seated(boldTable({}, { generals: { 'seat-a': [main, FILLER, false] } }), 'seat-a', { kingdom }));
      const [mate, foe] = [down('Wu', 'kingdomWars:sun-ce'), down('Wei', 'kingdomWars:xu-chu')];
      expect(mate.pendingResponse?.respondingSeatId).toBe('seat-d');
      for (const viewer of ['seat-b', 'seat-c', 'seat-d']) {
        expect(sent(mate, viewer)).toBe(sent(foe, viewer));
        expect(sent(kw.pass(mate), viewer)).toBe(sent(kw.pass(foe), viewer));
      }
    });

    describe('only the Kingdoms shown once the Sha is resolved count', () => {
      // seat-a, face down, uses their first card, a Sha, which asks about `main`'s skill: using it reveals him, a Shu General.
      const hidden = (main: string, over: Partial<Record<string, 'Wei' | 'Shu' | 'Wu' | 'Qun'>> = {}) => {
        const kingdoms = { 'seat-a': 'Shu', 'seat-b': 'Shu', 'seat-c': 'Qun', 'seat-d': 'Qun', ...over } as TableOptions['kingdoms'];
        return boldTable({ drawPile: [card('j', 'shan', 'spade'), ...pile] }, { kingdoms, generals: { 'seat-a': [main, FILLER, false] } });
      };
      const rest = (s: GameState) => (s.pendingResponse ? kw.pass(s) : s);
      const GENERALS = [['kingdomWars:ma-chao', 'iron-cavalry'], ['kingdomWars:huang-zhong', 'strong-bow']] as const;

      it.each(GENERALS)('%s revealed during the Sha: the user is asked', (main, skillId) => {
        const during = shot(hidden(main));
        expect([askedAbout(during), of(during, 'seat-a').generals!.main.revealed]).toEqual([skillId, false]);
        const asked = rest(kw.use(during));
        expect([of(asked, 'seat-a').generals!.main.revealed, asks(asked), asked.pendingChoice?.seatId]).toEqual([true, true, 'seat-a']);
        expect(handIds(kw.use(asked), 'seat-a')).toContain('s1');
      });

      it.each(GENERALS)('%s kept face down: the user is not asked', (main) => {
        const s = rest(kw.decline(shot(hidden(main))));
        expect([s.pendingChoice ?? null, ids(s, 'discardPile')]).toEqual([null, ['s1']]);
      });

      it('a user who ends in another Kingdom, or as an Ambitionist, is not asked', () => {
        const other = rest(kw.use(shot(hidden('kingdomWars:ma-chao', { 'seat-b': 'Wu' }))));
        expect([of(other, 'seat-a').generals!.main.revealed, other.pendingChoice ?? null]).toEqual([true, null]);
        // Two players hold Shu's two places already.
        const full = ['seat-b', 'seat-c'].reduce((s, id) => seated(s, id, { allegiance: 'kingdom' }), hidden('kingdomWars:ma-chao', { 'seat-c': 'Shu' }));
        const ambitious = rest(kw.use(shot(full)));
        expect([of(ambitious, 'seat-a').allegiance, ambitious.pendingChoice ?? null]).toEqual(['ambitionist', null]);
      });

      it('with a holder and nobody asked, the Sha is the same as with no holder: every event, and the state it ends in', () => {
        const without = (s: GameState) => JSON.parse(JSON.stringify({ ...s, seats: s.seats.map(({ gainedSkills: _gained, ...x }) => x) }));
        const cards = { 'seat-d:hand': [card('x', 'shan', 'heart')] };
        for (const holders of [['seat-c'], ['seat-c', 'seat-d']]) {
          for (const end of [(s: GameState) => kw.pass(s), (s: GameState) => kw.respond(s, 'x')]) {
            expect(without(end(shot(boldTable(cards, { holders }))))).toEqual(without(end(shot(boldTable(cards, { holders: [] })))));
          }
        }
        // A Sha that kills, and one that Fire Fan makes a fire Sha.
        const kills = (names: string[]) => {
          let s = shot(boldTable({}, { holders: names, hp: { 'seat-d': 1 } }));
          for (let i = 0; i < 8 && s.pendingResponse; i++) s = kw.pass(s);
          expect([of(s, 'seat-d').eliminated, ids(s, 'discardPile')]).toEqual([true, ['s1']]);
          return s;
        };
        const fanned = (names: string[]) => {
          const asked = shot(boldTable({ 'seat-a:equip': [card('ff', 'fire-fan', 'diamond', 1)] }, { holders: names }));
          expect(askedAbout(asked)).toBe('fire-fan');
          const s = kw.pass(kw.use(asked));
          expect(s.log.some((e) => e.kind === 'DamageDealtEvent' && e.damage.nature === 'fire')).toBe(true);
          return s;
        };
        for (const play of [kills, fanned]) for (const holders of [['seat-c'], ['seat-c', 'seat-d']]) expect(without(play(holders))).toEqual(without(play([])));
      });
    });

    it('a holder lured away from the table is still in play, so the user is asked', () => {
      const t = boldTable();
      expect(asks(hit({ ...t, turn: { ...t.turn, away: ['seat-b'] } }))).toBe(true);
    });

    it('the holder’s own state does not matter: silenced, removed or turned down Generals, while a Kingdom shows', () => {
      const slots = of(boldTable(), 'seat-b').generals!;
      for (const over of [{ silencedSlots: ['main' as const] }, { generals: { ...slots, main: { ...slots.main, revealed: false } } }, { generals: { ...slots, main: { generalDefinitionId: 'kingdomWars:soldier-wu-female', revealed: true, removed: MI } } }]) {
        expect(asks(hit(seated(boldTable(), 'seat-b', over)))).toBe(true);
      }
    });

    it('only the first card used in the Play Phase: not after a Wine, an Equipment or a Sha', () => {
      const s = kw.play(boldTable(), 'w1');
      expect(asks(hit(s))).toBe(false);
      const worn = kw.play(boldTable({ 'seat-a:hand': [card('e', 'di-lu'), card('s1', 'sha')] }), 'e');
      expect(asks(hit(worn))).toBe(false);
      const second = { ...kw.use(hit(boldTable())) };
      expect(asks(hit({ ...second, turn: { ...second.turn, cardPlays: {} } }))).toBe(false); // the very Sha taken back
    });

    it('a card used before the Play Phase, by another player, or a card recast, does not count', () => {
      const used = (seatId: string, as: string, targets: string[], more = {}) => ({ kind: 'CardPlayedEvent', seatId, card: { as, physical: [card(`u-${as}`, as)] }, targets: targets.map((id) => ({ kind: 'seat', seatId: id })), ...more }) as unknown as GameState['log'][number];
      const play = { kind: 'PhaseChangedEvent', seatId: 'seat-a', phase: 'Play' } as unknown as GameState['log'][number];
      const t = boldTable();
      for (const log of [[used('seat-a', 'wine', ['seat-a']), play], [play, used('seat-c', 'wuxie', ['seat-a'])], [play, used('seat-a', 'chains', [])], [play, used('seat-a', 'sha', ['seat-c'], { inResponseTo: { kind: 'card-effect' } })]]) {
        expect(asks(hit({ ...t, log }))).toBe(true);
      }
      expect(asks(hit({ ...t, log: [play, used('seat-a', 'wine', ['seat-a'])] }))).toBe(false);
      // A second Play Phase counts anew.
      expect(asks(hit({ ...t, log: [play, used('seat-a', 'wine', ['seat-a']), play] }))).toBe(true);
    });

    it('not in another player’s Play Phase, nor in another phase', () => {
      const sha = (state: GameState, seatId: string) => kw.run(state, [{ kind: 'UseCardEffect', seatId, card: { as: 'sha', physical: [card('s1', 'sha')] }, targets: [{ kind: 'seat', seatId: 'seat-d' }] } as Effect]);
      const answer = (s: GameState) => (s.pendingResponse ? kw.pass(s) : s);
      expect(asks(answer(sha(boldTable(), 'seat-a')))).toBe(true);
      expect(asks(answer(sha({ ...boldTable(), turn: { ...boldTable().turn, ownerSeatId: 'seat-c' } }, 'seat-a')))).toBe(false);
      expect(asks(answer(sha({ ...boldTable(), phase: 'Discard' }, 'seat-a')))).toBe(false);
    });

    it('a Sha of two cards gives back both; a Sha of none asks nothing', () => {
      const spear = boldTable({ 'seat-a:hand': [card('x', 'shan'), card('y', 'peach', 'heart')], 'seat-a:equip': [card('sp', 'serpent-spear')] });
      const pick = kw.legal(spear, 'seat-a').find((a) => a.kind === 'UseConversionAction')!;
      const asked = kw.pass(kw.select(kw.act(spear, { ...pick, targets: [{ kind: 'seat', seatId: 'seat-d' }] } as Parameters<typeof kw.act>[1]), 'x', 'y'));
      expect(asked.pendingChoice).toMatchObject({ seatId: 'seat-a', reason: { abilityId: bold, cardId: 'sha' } });
      expect(handIds(kw.use(asked), 'seat-a').sort()).toEqual(['x', 'y']);
      const none = kw.pass(kw.run(boldTable(), [{ kind: 'UseCardEffect', seatId: 'seat-a', card: { as: 'sha', physical: [], colour: 'none' }, targets: [{ kind: 'seat', seatId: 'seat-d' }] }]));
      expect(asks(none)).toBe(false);
    });

    it('Cao Cao takes the Sha first: nothing is left to take back', () => {
      const s = hit(boldTable({}, { generals: { 'seat-d': ['kingdomWars:cao-cao', PLAIN] } }));
      expect(askedAbout(s)).toBe('evil-hero');
      const took = kw.use(s);
      expect([asks(took), handIds(took, 'seat-d')]).toEqual([false, ['s1']]);
      expect(asks(kw.decline(s))).toBe(true);
    });

    it('a Sha that kills asks after the death, and not when the user died', () => {
      let s = hit(boldTable({}, { hp: { 'seat-d': 1 } }));
      for (let i = 0; i < 12 && s.pendingResponse; i++) s = kw.pass(s);
      expect([of(s, 'seat-d').eliminated, asks(s)]).toEqual([true, true]);
      const dead = kw.settle(seated({ ...shot(boldTable()) }, 'seat-a', { eliminated: true }));
      expect(asks(dead.pendingResponse ? kw.pass(dead) : dead)).toBe(false);
    });

    it('a Sha that Fire Fan changes, either way, is asked about once', () => {
      const fan = shot(boldTable({ 'seat-a:equip': [card('ff', 'fire-fan')] }));
      expect(askedAbout(fan)).toBe('fire-fan');
      for (const next of [kw.use(fan), kw.decline(fan)]) {
        const asked = kw.pass(next);
        expect(asks(asked)).toBe(true);
        expect(asks(kw.decline(asked))).toBe(false);
      }
    });

    it('with two targets it waits for both', () => {
      const sha: Effect = { kind: 'UseCardEffect', seatId: 'seat-a', card: { as: 'sha', physical: [card('s1', 'sha')] }, targets: ['seat-c', 'seat-d'].map((seatId) => ({ kind: 'seat', seatId })) } as Effect;
      const first = kw.pass(kw.run(boldTable(), [sha]));
      expect([asks(first), first.pendingResponse?.respondingSeatId]).toEqual([false, 'seat-d']);
      expect(asks(kw.pass(first))).toBe(true);
    });

    it('two holders ask once, and the second stands in when the first dies during the Sha', () => {
      const both = boldTable({}, { holders: ['seat-a', 'seat-b'] });
      const asked = hit(both);
      expect(asks(asked)).toBe(true);
      expect(asks(kw.decline(asked))).toBe(false);
      const three = boldTable({}, { seats: 5, kingdoms: { 'seat-a': 'Wu', 'seat-b': 'Wu', 'seat-c': 'Wu', 'seat-d': 'Qun', 'seat-e': 'Qun' }, holders: ['seat-b', 'seat-c'] });
      const window = shot(three, 's1', 'seat-e');
      expect(kw.pass(seated(window, 'seat-b', { eliminated: true })).pendingChoice).toMatchObject({ seatId: 'seat-a', reason: { owner: { seatId: 'seat-c' } } });
      expect(asks(kw.pass(seated(seated(window, 'seat-b', { eliminated: true }), 'seat-c', { eliminated: true })))).toBe(false);
    });

    it('a holder who no longer shows the Kingdom at the end does not count', () => {
      const window = shot(boldTable());
      const turned = of(window, 'seat-b').generals!;
      expect(asks(kw.pass(seated(window, 'seat-b', { generals: { main: { ...turned.main, revealed: false }, deputy: { ...turned.deputy!, revealed: false } } })))).toBe(false);
    });
  });
});
