import type { CardMovedEvent, GameState, GeneralRevealedEvent, QueueItem, Seat } from 'engine';
import { defaultActionsFor, endFlagOf, getActiveSeatId, redactEventsForSeat, redactStateForSeat, skillsInPlay } from 'engine';
import { seatDistance } from '../shared/queries';
import { abilityLog, askedAbout, card, handIds, harness, hp, ids, kwMode, registry, table, TableOptions } from './skills.testing';
import { readyKingdomWarsSkills } from '../kingdomWarsSkills';
import { kingdomWarsGeneralRecords } from '../kingdomWarsGenerals';
import { areSynergisticPartners } from '../synergisticPartners';
import { ask, on } from '../shared/skills';
import { gainedSkillDisplayData } from '../generalDisplay';
import { FORMATION_CALL_OPTIONS, isFormationCallChoice } from '../shared/formation';

const h = harness();
const at = (seatId: string, general: string): TableOptions['generals'] => ({ [seatId]: [general, 'filler-jia-xu', true] });
const offered = (s: GameState, seatId: string, skillId: string) =>
  h.legal(s, seatId).some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === skillId);

describe('Kingdom Wars Diao Chan, Seed of Animosity', () => {
  const id = 'kingdomWars:seed-of-animosity';
  // Seat-a discards k; seat-c Duels seat-b. Wuxie and Wuxie Kingdom sit in the other seats' hands.
  const sow = (general: string) =>
    table(
      { 'seat-a:hand': [card('k', 'shan')], 'seat-c:hand': [card('wx', 'wuxie', 'spade')], 'seat-d:hand': [card('wg', 'wuxie-guo', 'spade')] },
      { generals: at('seat-a', general) }
    );
  const duelled = (general: string, skillId: string) => h.choose(h.choose(h.select(h.useSkill(sow(general), 'seat-a', skillId), 'k'), 'seat-b'), 'seat-c');

  it('the Duel it makes is never offered a Wuxie or Wuxie Kingdom answer and resolves', () => {
    const s = duelled('kingdomWars:diao-chan', id);
    expect(s.log.find((e) => e.kind === 'CardPlayedEvent')).toMatchObject({ card: { as: 'duel', noWuxie: true } });
    expect(s.pendingResponse?.reason?.kind).not.toBe('wuxie');
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
    expect(hp(h.pass(s), 'seat-b')).toBe(3);
  });

  it('Identity Diao Chan’s Duel is never offered a Wuxie either: a virtual Tool', () => {
    const s = duelled('diao-chan', 'sow-discord');
    expect(s.log.find((e) => e.kind === 'CardPlayedEvent')).toMatchObject({ card: { as: 'duel', noWuxie: true } });
    expect(s.pendingResponse?.reason?.kind).not.toBe('wuxie');
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
  });

  it('a Duel played normally still offers Wuxie', () => {
    const s = h.play(table({ 'seat-a:hand': [card('du', 'duel')], 'seat-c:hand': [card('wx', 'wuxie', 'spade')] }, { generals: at('seat-a', 'kingdomWars:diao-chan') }), 'du', 'seat-b');
    expect(s.pendingResponse?.reason).toMatchObject({ kind: 'wuxie' });
  });

  it('still needs two other male seats, discards a card, and is once per turn', () => {
    const girls = { 'seat-c': ['filler-zhu-rong', 'filler-sun-jian'], 'seat-d': ['filler-cai-wenji', 'filler-sun-jian'] } as NonNullable<TableOptions['generals']>;
    expect(offered(table({ 'seat-a:hand': [card('k', 'shan')] }, { generals: { ...at('seat-a', 'kingdomWars:diao-chan'), ...girls } }), 'seat-a', id)).toBe(false);
    const s = h.select(h.useSkill(sow('kingdomWars:diao-chan'), 'seat-a', id), 'k');
    expect(handIds(s, 'seat-a')).toEqual([]);
    const done = h.pass(h.choose(h.choose(s, 'seat-b'), 'seat-c'));
    expect(offered(done, 'seat-a', id)).toBe(false);
  });
});

describe('Kingdom Wars Diao Chan, Envious Moon', () => {
  const id = 'kingdomWars:envious-moon';
  const end = (general: string) => h.act(table({ drawPile: [card('d1', 'shan')] }, { generals: at('seat-a', general) }), { kind: 'EndPhaseAction', seatId: 'seat-a' });

  it('asks whether to draw 1; accepting draws 1', () => {
    const s = end('kingdomWars:diao-chan');
    expect(askedAbout(s)).toBe(id);
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(handIds(h.use(s), 'seat-a')).toEqual(['d1']);
  });

  it('declining draws nothing', () => {
    expect(handIds(h.decline(end('kingdomWars:diao-chan')), 'seat-a')).toEqual([]);
  });

  it('Identity Diao Chan draws 1 without asking', () => {
    const s = end('diao-chan');
    expect(askedAbout(s)).toBeNull();
    expect(handIds(s, 'seat-a')).toEqual(['d1']);
  });
});

describe('Kingdom Wars Jia Xu, Behind the Curtain', () => {
  const id = 'kingdomWars:behind-the-curtain';
  const zone = (s: GameState, zoneId: string) => s.zones.find((z) => z.id === zoneId)!.cards.map((c) => c.instanceId);
  const aimed = (s: GameState) =>
    h.legal(s, 'seat-b').flatMap((a) => (a.kind === 'PlayCardAction' && a.targets[0]?.seatId === 'seat-a' ? [a.cardInstanceId] : []));
  // Seat-b's turn: a black and a red Duel and a black Capture; seat-c holds a Wuxie; seat-a is Jia Xu.
  const tools = (general: string) =>
    table(
      {
        'seat-b:hand': [card('bl', 'duel', 'spade', 5), card('rd', 'duel', 'heart', 5), card('bc', 'capture', 'club', 6)],
        'seat-c:hand': [card('wx', 'wuxie', 'spade')],
      },
      { owner: 'seat-b', generals: at('seat-a', general) }
    );
  const noEffect = (s: GameState, cardId: string) =>
    s.log.filter((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === id && e.outcome === 'no-effect' && e.targetSeatId === 'seat-b' && e.cardId === cardId);

  it('can be chosen by black Tools (Identity: only by red ones)', () => {
    expect(aimed(tools('jia-xu'))).toEqual(['rd']);
    expect(aimed(tools('kingdomWars:jia-xu'))).toEqual(['bl', 'rd', 'bc']);
  });

  it('a black Duel at him is cancelled: no Wuxie asked for, no one damaged', () => {
    const s = h.play(tools('kingdomWars:jia-xu'), 'bl', 'seat-a');
    expect(s.pendingResponse).toBeNull();
    expect(hp(s, 'seat-a')).toBe(4);
    expect(hp(s, 'seat-b')).toBe(4);
    expect(noEffect(s, 'duel')).toHaveLength(1);
  });

  it('a black Capture at him is cancelled: not placed, discarded', () => {
    const s = h.play(tools('kingdomWars:jia-xu'), 'bc', 'seat-a');
    expect(zone(s, 'seat-a:judgment')).toEqual([]);
    expect(zone(s, 'discardPile')).toContain('bc');
    expect(noEffect(s, 'capture')).toHaveLength(1);
  });

  it('a red Duel at him goes ahead', () => {
    expect(h.play(tools('kingdomWars:jia-xu'), 'rd', 'seat-a').pendingResponse?.reason).toMatchObject({ kind: 'wuxie' });
  });
});

describe('Kingdom Wars Cai Wenji, Sorrow', () => {
  const hk = harness(kwMode);
  const shaDamage = (source: string | null) => ({
    kind: 'DamageEffect' as const,
    damage: {
      source: source ? { kind: 'seat' as const, seatId: source } : null, target: { kind: 'seat' as const, seatId: 'seat-a' }, amount: 1, nature: 'normal' as const,
      cause: { card: { as: 'sha', colour: 'black' as const, physical: [card('sx', 'sha')] } },
    },
  });
  // seat-a is Cai Wenji at 1 HP; `source`'s Slash kills her. The killer seat-c is Zhang He (Main) and Liu Shan (Deputy).
  const killed = (cai: string, o: { source?: string | null; revealed?: boolean; patch?: (s: GameState) => GameState } = {}) => {
    const base = table({}, {
      generals: { 'seat-a': [cai, 'filler-xu-huang', true], 'seat-c': ['zhang-he', 'liu-shan', o.revealed ?? true] },
      hp: { 'seat-a': 1 }, kingdoms: { 'seat-a': 'Qun' },
    });
    let s = hk.run((o.patch ?? ((x) => x))(base), [shaDamage(o.source === undefined ? 'seat-c' : o.source)]);
    for (let i = 0; i < 6 && s.pendingResponse; i++) s = hk.pass(s);
    return s;
  };
  const slots = (s: GameState, seatId = 'seat-c') => skillsInPlay(s, seatId, registry, true).map((x) => `${x.owner.slot}:${x.skill.id}`);
  const seat = (s: GameState, id: string) => s.seats.find((x) => x.id === id)!;
  const before = slots(table({}, { generals: { 'seat-c': ['zhang-he', 'liu-shan', true] } }));

  it('her player, though out, chooses Main or Deputy of the killer, secretly; the killer is asked nothing', () => {
    const s = killed('kingdomWars:cai-wenji');
    expect(seat(s, 'seat-a').eliminated).toBe(true);
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', secret: true, reason: { kind: 'ability', abilityId: 'kingdomWars:sorrow', targetSeatId: 'seat-c' } });
    expect(s.pendingChoice!.options.map((o) => [o.id, o.shows])).toEqual([
      ['main', { kind: 'label', text: 'Main General' }],
      ['deputy', { kind: 'label', text: 'Deputy General' }],
    ]);
    expect(getActiveSeatId(s)).toBe('seat-a');
    expect(hk.legal(s, 'seat-a').map((a) => a.kind)).toEqual(['ChooseOptionAction', 'ChooseOptionAction']);
    expect(hk.legal(s, 'seat-c')).toEqual([]);
    expect(seat(s, 'seat-c').silencedSlots).toBeUndefined();
  });

  it('picking Main removes the killer’s Main skills for good; the Deputy’s still work', () => {
    expect(before.some((x) => x.startsWith('main:'))).toBe(true);
    expect(before.some((x) => x.startsWith('deputy:'))).toBe(true);
    const s = hk.choose(killed('kingdomWars:cai-wenji'), 'main');
    expect(seat(s, 'seat-c').silencedSlots).toEqual(['main']);
    expect(seat(s, 'seat-c').silenced).toBeUndefined();
    expect(slots(s)).toEqual(before.filter((x) => x.startsWith('deputy:')));
    expect(s.log).toContainEqual({ kind: 'SeatSilencedEvent', seatId: 'seat-c', slot: 'main' });
    expect(s.log).toContainEqual(expect.objectContaining({ kind: 'AbilityUsedEvent', outcome: 'silenced-main', targetSeatId: 'seat-c' }));
  });

  it('picking Deputy removes the Deputy’s skills; the Main’s still work', () => {
    const s = hk.choose(killed('kingdomWars:cai-wenji'), 'deputy');
    expect(seat(s, 'seat-c').silencedSlots).toEqual(['deputy']);
    expect(slots(s)).toEqual(before.filter((x) => x.startsWith('main:')));
  });

  it('Identity Cai Wenji, in the same scene, asks nothing and silences the whole seat', () => {
    const s = killed('cai-wenji');
    expect(s.pendingChoice).toBeUndefined();
    expect(seat(s, 'seat-c').silenced).toBe(true);
    expect(seat(s, 'seat-c').silencedSlots).toBeUndefined();
    expect(slots(s)).toEqual([]);
  });

  it('with both of the killer’s Generals hidden, the choice names neither and reveals nothing', () => {
    const asked = killed('kingdomWars:cai-wenji', { revealed: false });
    expect(asked.pendingChoice!.options.map((o) => o.id)).toEqual(['main', 'deputy']);
    const names = /zhang-he|liu-shan/;
    expect(JSON.stringify(asked.pendingChoice)).not.toMatch(names);
    expect(JSON.stringify(redactStateForSeat(asked, 'seat-a').pendingChoice)).not.toMatch(names);
    for (const viewer of ['seat-b', 'seat-c']) expect(redactStateForSeat(asked, viewer).pendingChoice!.options).toEqual([]);
    const s = hk.choose(asked, 'deputy');
    expect(seat(s, 'seat-c').generals!.main.revealed).toBe(false);
    expect(seat(s, 'seat-c').generals!.deputy!.revealed).toBe(false);
    expect(s.log.some((e) => e.kind === 'GeneralRevealedEvent' && e.seatId === 'seat-c')).toBe(false);
    expect(s.log.find((e) => e.kind === 'ChoiceMadeEvent' && e.seatId === 'seat-a')).toMatchObject({ secret: true });
    for (const viewer of ['seat-b', 'seat-d']) expect(JSON.stringify(redactStateForSeat(s, viewer))).not.toMatch(names);
    // The hidden Deputy's skills are no longer offered (nor would they reveal it); the Main's are.
    expect(slots(s).every((x) => x.startsWith('main:'))).toBe(true);
    expect(slots(s).length).toBeGreaterThan(0);
  });

  it('no killer, her own hand, or a killer already out: no choice and no silencing', () => {
    const quiet = (s: GameState) => {
      expect(s.pendingChoice).toBeUndefined();
      expect(s.seats.some((x) => x.silenced || x.silencedSlots)).toBe(false);
    };
    quiet(killed('kingdomWars:cai-wenji', { source: null }));
    quiet(killed('kingdomWars:cai-wenji', { source: 'seat-a' }));
    quiet(killed('kingdomWars:cai-wenji', { patch: (b) => ({ ...b, seats: b.seats.map((x) => (x.id === 'seat-c' ? { ...x, eliminated: true } : x)) }) }));
  });

  it('a killer that already lost one General’s skills is offered only the other', () => {
    const s = killed('kingdomWars:cai-wenji', { patch: (b) => ({ ...b, seats: b.seats.map((x) => (x.id === 'seat-c' ? { ...x, silencedSlots: ['main' as const] } : x)) }) });
    expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['deputy']);
  });

  it('Dirge is Identity’s Lament', () => {
    expect(readyKingdomWarsSkills(kingdomWarsGeneralRecords().find((g) => g.id === 'cai-wenji')!).map((x) => x.id)).toEqual(['lament', 'kingdomWars:sorrow']);
  });
});

describe('Kingdom Wars Pan Feng, Insanity Axe', () => {
  const id = 'kingdomWars:insanity-axe';
  const zone = (s: GameState, zoneId: string) => s.zones.find((z) => z.id === zoneId)!.cards.map((c) => c.instanceId);
  // seat-a (Pan Feng) plays Sha s1 at seat-b, who has no Dodge; seat-b wears `worn`, seat-a `own`.
  const strike = (worn: ReturnType<typeof card>[], own: ReturnType<typeof card>[] = [], general = 'kingdomWars:pan-feng', revealed = true) =>
    h.pass(h.play(table({ 'seat-a:hand': [card('s1', 'sha', 'heart', 7)], 'seat-a:equip': own, 'seat-b:equip': worn }, { generals: { 'seat-a': [general, 'filler-jia-xu', revealed] } }), 's1', 'seat-b'));
  const crossbow = card('cb', 'crossbow', 'club', 1);
  const armor = card('bs', 'black-shield', 'spade', 2);
  const seatOf = (s: GameState, seatId: string) => s.seats.find((x) => x.id === seatId)!;
  const labelOf = (s: GameState, optionId: string) => s.pendingChoice!.options.find((o) => o.id === optionId)?.shows;

  it('is asked after her Sha damages a seat wearing a card, and declining changes nothing', () => {
    const s = strike([crossbow]);
    expect(askedAbout(s)).toBe(id);
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a' });
    const done = h.decline(s);
    expect(zone(done, 'seat-b:equip')).toEqual(['cb']);
    expect(zone(done, 'seat-a:equip')).toEqual([]);
  });

  it('moves the picked card into her empty slot', () => {
    let s = h.choose(h.use(strike([crossbow, armor])), 'cb');
    expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['move-card', 'discard-card']);
    expect(labelOf(s, 'move-card')).toMatchObject({ kind: 'label' });
    s = h.choose(s, 'move-card');
    expect(zone(s, 'seat-a:equip')).toEqual(['cb']);
    expect(zone(s, 'seat-b:equip')).toEqual(['bs']);
    expect(s.pendingChoice ?? null).toBeNull();
  });

  it('can instead discard the picked card', () => {
    const s = h.choose(h.choose(h.use(strike([crossbow, armor])), 'bs'), 'discard-card');
    expect(zone(s, 'seat-b:equip')).toEqual(['cb']);
    expect(zone(s, 'seat-a:equip')).toEqual([]);
    expect(zone(s, 'discardPile')).toContain('bs');
  });

  it('with her slot full, a move replaces it: her old card goes to the discard pile', () => {
    const old = card('ss', 'serpent-spear', 'spade', 12);
    const s = h.choose(h.choose(h.use(strike([crossbow], [old])), 'cb'), 'move-card');
    expect(zone(s, 'seat-a:equip')).toEqual(['cb']);
    expect(zone(s, 'discardPile')).toContain('ss');
    expect(zone(s, 'seat-b:equip')).toEqual([]);
  });

  it('only replaces a card in the matching slot', () => {
    const old = card('ss', 'serpent-spear', 'spade', 12);
    const s = h.choose(h.choose(h.use(strike([armor], [old])), 'bs'), 'move-card');
    expect(zone(s, 'seat-a:equip').sort()).toEqual(['bs', 'ss']);
    expect(zone(s, 'discardPile')).not.toContain('ss');
  });

  it('is not asked when the victim wears nothing', () => {
    expect(askedAbout(strike([]))).toBeNull();
  });

  it('is not asked for damage that is not from a Sha (a Duel)', () => {
    const t = table({ 'seat-a:hand': [card('du', 'duel')], 'seat-b:equip': [crossbow] }, { generals: at('seat-a', 'kingdomWars:pan-feng') });
    const s = h.pass(h.play(t, 'du', 'seat-b'));
    expect(hp(s, 'seat-b')).toBe(3);
    expect(askedAbout(s)).toBeNull();
  });

  it('is not asked for damage from a skill', () => {
    const t = table({ 'seat-b:equip': [crossbow] }, { generals: at('seat-a', 'kingdomWars:pan-feng') });
    const s = h.run(t, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-b' }, amount: 1, nature: 'normal', cause: { skillId: 'x' } } }]);
    expect(askedAbout(s)).toBeNull();
  });

  it('is not asked when another seat’s Sha does the damage', () => {
    const t = table({ 'seat-c:hand': [card('s1', 'sha', 'heart', 7)], 'seat-b:equip': [crossbow] }, { generals: at('seat-a', 'kingdomWars:pan-feng'), owner: 'seat-c' });
    expect(askedAbout(h.pass(h.play(t, 's1', 'seat-b')))).toBeNull();
  });

  // Real chains: a Fire Attack hits its target directly (Sha damage), then passes along the chain (chained, never Sha damage).
  it('a Fire Attack damaging its target directly asks; the damage it passes along the chain does not', () => {
    const t = table({ 'seat-a:hand': [card('s1', 'fire-attack', 'heart', 7)], 'seat-b:equip': [crossbow], 'seat-c:equip': [armor] }, { generals: at('seat-a', 'kingdomWars:pan-feng') });
    const chained = { ...t, seats: t.seats.map((x) => (x.id === 'seat-b' || x.id === 'seat-c' ? { ...x, chained: true as const } : x)) };
    const first = h.pass(h.play(chained, 's1', 'seat-b'));
    expect(askedAbout(first)).toBe(id);
    expect(first.pendingChoice).toMatchObject({ reason: { targetSeatId: 'seat-b' } });
    const s = h.decline(first);
    expect(s.log.filter((e) => e.kind === 'DamageDealtEvent')).toHaveLength(2);
    expect(hp(s, 'seat-c')).toBeLessThan(4);
    expect(askedAbout(s)).toBeNull();
  });

  it('a plain Fire Attack on a seat asks', () => {
    const t = table({ 'seat-a:hand': [card('s1', 'fire-attack', 'heart', 7)], 'seat-b:equip': [crossbow] }, { generals: at('seat-a', 'kingdomWars:pan-feng') });
    expect(askedAbout(h.pass(h.play(t, 's1', 'seat-b')))).toBe(id);
  });

  // A hand-built chained hit that still carries the Sha cause.
  it('is not asked for a chained hit carrying the Sha’s cause', () => {
    const t = table({ 'seat-c:equip': [crossbow] }, { generals: at('seat-a', 'kingdomWars:pan-feng') });
    const used = { as: 'sha', colour: 'black' as const, physical: [{ definitionId: 'sha', instanceId: 's1', suit: 'spade' as const, rank: 7 }] };
    const s = h.run(t, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-c' }, amount: 1, nature: 'normal', chained: true, cause: { card: used, cardInstanceId: 's1', aimedAt: 'seat-b' } } }]);
    expect(askedAbout(s)).toBeNull();
  });

  // The ask is a step run after the damage settles, so a dying round (Guozhan mode) comes first.
  const hk = harness(kwMode);
  const dying = (hand: ReturnType<typeof card>[] = []) =>
    hk.pass(hk.play(table({ 'seat-a:hand': [card('s1', 'sha', 'heart', 7)], 'seat-b:equip': [crossbow], 'seat-b:hand': hand }, { generals: at('seat-a', 'kingdomWars:pan-feng'), hp: { 'seat-b': 1 } }), 's1', 'seat-b'));
  const finish = (s: GameState) => {
    for (let i = 0; i < 8 && s.pendingResponse; i++) s = hk.pass(s);
    return s;
  };

  it('a victim left at 0 HP goes through its dying round first; saved by a Peach, it is then asked and can lose its card', () => {
    const dyingNow = dying([card('pc', 'peach', 'heart', 3)]);
    expect(dyingNow.pendingResponse?.reason).toMatchObject({ kind: 'dying', seatId: 'seat-b' });
    expect(askedAbout(dyingNow)).toBeNull();
    const asked = hk.respond(dyingNow, 'pc');
    expect(hp(asked, 'seat-b')).toBe(1);
    expect(askedAbout(asked)).toBe(id);
    const s = hk.choose(hk.choose(hk.use(asked), 'cb'), 'move-card');
    expect(zone(s, 'seat-a:equip')).toEqual(['cb']);
    expect(zone(s, 'seat-b:equip')).toEqual([]);
  });

  it('a victim who then dies is not asked, and nothing breaks', () => {
    const s = finish(dying());
    expect(seatOf(s, 'seat-b').eliminated).toBe(true);
    expect(askedAbout(s)).toBeNull();
    expect(s.pendingChoice ?? null).toBeNull();
    expect(zone(s, 'seat-a:equip')).toEqual([]);
  });

  it('a Sha with two targets (Sky Scorcher) asks once for each damaged seat', () => {
    const t = table({ 'seat-a:hand': [card('s1', 'sha', 'heart', 7)], 'seat-a:equip': [card('sk', 'sky-scorcher', 'diamond', 12)], 'seat-b:equip': [crossbow], 'seat-c:equip': [armor] }, { generals: at('seat-a', 'kingdomWars:pan-feng') });
    let s = h.pass(h.play(t, 's1', 'seat-b', 'seat-c'));
    expect(s.pendingChoice).toMatchObject({ reason: { targetSeatId: 'seat-b' } });
    s = h.pass(h.decline(s));
    expect(s.pendingChoice).toMatchObject({ reason: { targetSeatId: 'seat-c' } });
    expect(askedAbout(h.decline(s))).toBeNull();
  });

  it('a hidden Pan Feng is asked once: using it reveals her and goes straight to the pick', () => {
    const s = strike([crossbow], [], 'kingdomWars:pan-feng', false);
    expect(askedAbout(s)).toBe(id);
    const used = h.use(s);
    expect(seatOf(used, 'seat-a').generals!.main.revealed).toBe(true);
    expect(used.pendingChoice).toMatchObject({ verb: 'pick', reason: { targetSeatId: 'seat-b' } });
    expect(used.pendingChoice!.options.map((o) => o.id)).toEqual(['cb']);
    const done = h.choose(h.choose(used, 'cb'), 'move-card');
    expect(zone(done, 'seat-a:equip')).toEqual(['cb']);
    expect(done.pendingChoice ?? null).toBeNull();
  });

  it('a hidden Pan Feng declining stays hidden and changes nothing', () => {
    const done = h.decline(strike([crossbow], [], 'kingdomWars:pan-feng', false));
    expect(seatOf(done, 'seat-a').generals!.main.revealed).toBe(false);
    expect(zone(done, 'seat-b:equip')).toEqual(['cb']);
    expect(done.pendingChoice ?? null).toBeNull();
  });

  it('a hidden Pan Feng whose victim dies in its dying round is not asked, and stays hidden', () => {
    const t = table({ 'seat-a:hand': [card('s1', 'sha', 'heart', 7)], 'seat-b:equip': [crossbow] }, { generals: { 'seat-a': ['kingdomWars:pan-feng', 'filler-jia-xu', false] }, hp: { 'seat-b': 1 } });
    const s = finish(hk.pass(hk.play(t, 's1', 'seat-b')));
    expect(seatOf(s, 'seat-b').eliminated).toBe(true);
    expect(askedAbout(s)).toBeNull();
    expect(seatOf(s, 'seat-a').generals!.main.revealed).toBe(false);
  });

  it('a hidden Pan Feng whose victim is saved is asked once, after the dying round', () => {
    const t = table({ 'seat-a:hand': [card('s1', 'sha', 'heart', 7)], 'seat-b:equip': [crossbow], 'seat-b:hand': [card('pc', 'peach', 'heart', 3)] }, { generals: { 'seat-a': ['kingdomWars:pan-feng', 'filler-jia-xu', false] }, hp: { 'seat-b': 1 } });
    const dyingNow = hk.pass(hk.play(t, 's1', 'seat-b'));
    expect(askedAbout(dyingNow)).toBeNull();
    const asked = hk.respond(dyingNow, 'pc');
    expect(askedAbout(asked)).toBe(id);
    const used = hk.use(asked);
    expect(seatOf(used, 'seat-a').generals!.main.revealed).toBe(true);
    expect(used.pendingChoice).toMatchObject({ verb: 'pick', reason: { targetSeatId: 'seat-b' } });
    expect(used.pendingChoice!.options.map((o) => o.id)).toEqual(['cb']);
  });

  it('an Identity General has no such skill', () => {
    expect(askedAbout(strike([crossbow], [], 'filler-xu-huang'))).toBeNull();
  });
});

describe('Kingdom Wars Tian Feng, Deathly Counsel', () => {
  const id = 'kingdomWars:deathly-counsel';
  const zone = (s: GameState, zoneId: string) => s.zones.find((z) => z.id === zoneId)!.cards.map((c) => c.instanceId);
  const lose = (extra: Record<string, ReturnType<typeof card>[]> = {}, revealed = true) =>
    h.run(table({ 'seat-a:hand': [card('x1', 'shan')], ...extra }, { generals: { 'seat-a': ['kingdomWars:tian-feng', 'filler-jia-xu', revealed] } }), [
      { kind: 'MoveCardEffect', cardInstanceId: 'x1', toZoneId: 'discardPile' },
    ]);

  it('is asked when his last hand card leaves; declining changes nothing', () => {
    const s = lose({ 'seat-b:hand': [card('b1', 'sha')] });
    expect(askedAbout(s)).toBe(id);
    const done = h.decline(s);
    expect(zone(done, 'seat-b:hand')).toEqual(['b1']);
  });

  it('discards a card from another seat’s hand', () => {
    let s = h.choose(h.use(lose({ 'seat-b:hand': [card('b1', 'sha')] })), 'seat-b');
    expect(s.pendingChoice!.options.map((o) => o.shows.kind)).toEqual(['hidden-hand']);
    s = h.choose(s, 'hand');
    expect(zone(s, 'seat-b:hand')).toEqual([]);
    expect(zone(s, 'discardPile')).toContain('b1');
    expect(s.pendingChoice ?? null).toBeNull();
  });

  it('discards a card from another seat’s equipment area, and never offers the judgment area', () => {
    let s = h.choose(h.use(lose({ 'seat-b:equip': [card('cb', 'crossbow', 'club', 1)], 'seat-b:judgment': [card('le', 'indulgence', 'heart', 6)] })), 'seat-b');
    expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['cb']);
    s = h.choose(s, 'cb');
    expect(zone(s, 'discardPile')).toContain('cb');
    expect(zone(s, 'seat-b:judgment')).toEqual(['le']);
  });

  it('only offers seats that have a hand or equipment card', () => {
    const s = h.use(lose({ 'seat-b:hand': [card('b1', 'sha')], 'seat-c:judgment': [card('le', 'indulgence', 'heart', 6)] }));
    expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['seat-b']);
  });

  it('is not asked when no other seat has such a card (a judgment card does not count, nor his own)', () => {
    expect(askedAbout(lose({ 'seat-c:judgment': [card('le', 'indulgence', 'heart', 6)] }))).toBeNull();
  });

  it('is not asked while he still has hand cards', () => {
    const t = table({ 'seat-a:hand': [card('x1', 'shan'), card('x2', 'shan')], 'seat-b:hand': [card('b1', 'sha')] }, { generals: at('seat-a', 'kingdomWars:tian-feng') });
    expect(askedAbout(h.run(t, [{ kind: 'MoveCardEffect', cardInstanceId: 'x1', toZoneId: 'discardPile' }]))).toBeNull();
  });

  it('a hidden Tian Feng is asked too, and using it reveals him', () => {
    const s = lose({ 'seat-b:hand': [card('b1', 'sha')] }, false);
    expect(askedAbout(s)).toBe(id);
    const used = h.use(s);
    expect(used.seats.find((x) => x.id === 'seat-a')!.generals!.main.revealed).toBe(true);
  });

  // One effect can take the whole hand in one step (the kill penalty's DiscardZoneEffect): one ask.
  const wholeHand = () =>
    h.run(
      table(
        { 'seat-a:hand': [card('x1', 'shan'), card('x2', 'shan'), card('x3', 'shan')], 'seat-b:hand': [card('b1', 'sha')], 'seat-c:hand': [card('c1', 'sha')], 'seat-d:hand': [card('d1', 'sha')] },
        { generals: at('seat-a', 'kingdomWars:tian-feng') }
      ),
      [{ kind: 'DiscardZoneEffect', zoneId: 'seat-a:hand' }]
    );

  it('asks once when one effect discards his whole hand; declining ends it', () => {
    const s = wholeHand();
    expect(askedAbout(s)).toBe(id);
    const done = h.decline(s);
    expect(askedAbout(done)).toBeNull();
    expect(done.pendingChoice ?? null).toBeNull();
    expect(['seat-b', 'seat-c', 'seat-d'].map((x) => zone(done, `${x}:hand`).length)).toEqual([1, 1, 1]);
  });

  it('asks once when one effect discards his whole hand; using it discards one card only', () => {
    const done = h.choose(h.choose(h.use(wholeHand()), 'seat-b'), 'hand');
    expect(askedAbout(done)).toBeNull();
    expect(done.pendingChoice ?? null).toBeNull();
    expect(['seat-b', 'seat-c', 'seat-d'].map((x) => zone(done, `${x}:hand`).length)).toEqual([0, 1, 1]);
  });

  it('is asked when the last card is played (a Sha)', () => {
    const t = table({ 'seat-a:hand': [card('s1', 'sha', 'heart', 7)], 'seat-c:hand': [card('c1', 'sha')] }, { generals: at('seat-a', 'kingdomWars:tian-feng') });
    const s = h.play(t, 's1', 'seat-b');
    expect(askedAbout(s.pendingResponse ? h.pass(s) : s)).toBe(id);
  });
});

describe('Kingdom Wars Tian Feng, With the Tide', () => {
  const id = 'kingdomWars:with-the-tide';
  const hk = harness(kwMode);
  // seat-a is Tian Feng (Qun). Kingdoms: seat-a and seat-c Qun, seat-b Wei, seat-d Shu, by default.
  const setup = (o: TableOptions = {}, cards: Record<string, ReturnType<typeof card>[]> = {}) =>
    table({ 'drawPile': Array.from({ length: 8 }, (_, i) => card(`d${i + 1}`, 'shan')), ...cards }, {
      generals: { 'seat-a': ['kingdomWars:tian-feng', 'filler-jia-xu', true], ...o.generals },
      kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Wei', 'seat-c': 'Qun', 'seat-d': 'Shu', ...o.kingdoms },
      hp: { 'seat-b': 1, 'seat-c': 1, ...o.hp },
    });
  const hit = (source: string, target: string): QueueItem => ({ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: source }, target: { kind: 'seat', seatId: target }, amount: 1, nature: 'normal', cause: { skillId: 'x' } } });
  const settle = (s: GameState) => {
    for (let i = 0; i < 12 && (s.pendingResponse || (s.pendingChoice && askedAbout(s) === id)); i++) s = s.pendingResponse ? hk.pass(s) : hk.use(s);
    return s;
  };
  const dyingFrom = (source: string, target: string, o: TableOptions = {}) => hk.run(setup(o), [hit(source, target)]);
  // The draw comes as the seat enters dying, before anyone is asked to rescue it.
  // (Guozhan's own kill reward gives the killer 3 more.)
  const drewD1 = (s: GameState) => handIds(settle(s), 'seat-a').length === 1;

  it('a seat of his Kingdom brings another seat to dying: he draws 1 before any rescue ask', () => {
    const s = dyingFrom('seat-c', 'seat-b');
    expect(s.pendingResponse?.reason).toMatchObject({ kind: 'dying', seatId: 'seat-b' });
    expect(handIds(s, 'seat-a')).toEqual(['d1']);
    expect(drewD1(s)).toBe(true);
  });

  it('as an Ambitionist he draws for no one but himself', () => {
    const t = setup();
    const amb = { ...t, seats: t.seats.map((x) => (x.id === 'seat-a' ? { ...x, allegiance: 'ambitionist' as const } : x)) };
    expect(handIds(hk.run(amb, [hit('seat-c', 'seat-b')]), 'seat-a')).toEqual([]);
    expect(handIds(hk.run(amb, [hit('seat-a', 'seat-b')]), 'seat-a')).toEqual(['d1']);
  });

  it('the card he draws can be the Peach he rescues with', () => {
    const s = hk.run(setup({}, { drawPile: [card('pc', 'peach', 'heart', 3)] }), [hit('seat-c', 'seat-b')]);
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-a', reason: { kind: 'dying', seatId: 'seat-b' } });
    expect(handIds(s, 'seat-a')).toEqual(['pc']);
    const saved = hk.respond(s, 'pc');
    expect(hp(saved, 'seat-b')).toBe(1);
    expect(saved.seats.find((x) => x.id === 'seat-b')!.eliminated).toBeFalsy();
  });

  it('himself bringing another seat to dying also draws', () => {
    // One more than the same kill by a seat without the skill (Guozhan's own kill reward is the same).
    const base = handIds(settle(dyingFrom('seat-a', 'seat-b', { generals: { 'seat-a': ['filler-xu-huang', 'filler-dong-zhuo', true] } })), 'seat-a').length;
    expect(handIds(settle(dyingFrom('seat-a', 'seat-b')), 'seat-a')).toHaveLength(base + 1);
  });

  it('draws even when the dying seat is an ally of his Kingdom', () => {
    // Checked as the dying round opens: if the ally dies, Guozhan's penalty for killing one's own
    // Kingdom then discards his whole hand, the drawn card included.
    const s = dyingFrom('seat-a', 'seat-c');
    expect(s.pendingResponse?.reason).toMatchObject({ kind: 'dying', seatId: 'seat-c' });
    expect(handIds(s, 'seat-a')).toEqual(['d1']);
  });

  it('killing an ally of his Kingdom discards his whole hand in one step: Deathly Counsel asks once', () => {
    let s = hk.run(setup({}, { 'seat-a:hand': [card('x1', 'shan'), card('x2', 'shan')], 'seat-b:hand': [card('b1', 'sha')] }), [hit('seat-a', 'seat-c')]);
    while (s.pendingResponse) s = hk.pass(s);
    expect(s.seats.find((x) => x.id === 'seat-c')!.eliminated).toBe(true);
    expect(handIds(s, 'seat-a')).toEqual([]);
    expect(askedAbout(s)).toBe('kingdomWars:deathly-counsel');
    const done = hk.decline(s);
    expect(askedAbout(done)).toBeNull();
    expect(handIds(done, 'seat-b')).toEqual(['b1']);
  });

  it('damage from another Kingdom does not draw', () => {
    expect(handIds(settle(dyingFrom('seat-d', 'seat-b')), 'seat-a')).toEqual([]);
  });

  it('a source with both Generals hidden does not count', () => {
    const s = settle(dyingFrom('seat-c', 'seat-b', { generals: { 'seat-c': ['filler-xu-huang', 'filler-dong-zhuo', false] } }));
    expect(handIds(s, 'seat-a')).toEqual([]);
  });

  it('damage with no source does not draw', () => {
    const s = hk.run(setup(), [{ kind: 'DamageEffect', damage: { source: null, target: { kind: 'seat', seatId: 'seat-b' }, amount: 1, nature: 'normal', cause: { skillId: 'x' } } }]);
    expect(handIds(settle(s), 'seat-a')).toEqual([]);
  });

  it('he himself entering dying draws nothing', () => {
    const s = hk.run(setup({ hp: { 'seat-a': 1 } }), [hit('seat-c', 'seat-a')]);
    expect(handIds(settle(s), 'seat-a')).toEqual([]);
  });

  it('an ally of his Kingdom dying costs him 1 HP; its death reveals it first', () => {
    const s = settle(dyingFrom('seat-b', 'seat-c', { kingdoms: { 'seat-b': 'Qun' } }));
    expect(s.seats.find((x) => x.id === 'seat-c')!.eliminated).toBe(true);
    expect(hp(s, 'seat-a')).toBe(3);
  });

  it('losing his last HP to an ally’s death eliminates him without an engine error', () => {
    const s = settle(dyingFrom('seat-b', 'seat-c', { kingdoms: { 'seat-b': 'Qun' }, hp: { 'seat-a': 1 } }));
    expect(s.seats.filter((x) => x.eliminated).map((x) => x.id).sort()).toEqual(['seat-a', 'seat-c']);
  });

  it('a seat of another Kingdom dying costs him nothing', () => {
    const s = settle(dyingFrom('seat-c', 'seat-b'));
    expect(s.seats.find((x) => x.id === 'seat-b')!.eliminated).toBe(true);
    expect(hp(s, 'seat-a')).toBe(4);
  });

  it('he dying himself costs nothing extra', () => {
    const s = settle(hk.run(setup({ hp: { 'seat-a': 1 } }), [hit('seat-d', 'seat-a')]));
    expect(s.seats.find((x) => x.id === 'seat-a')!.eliminated).toBe(true);
    expect(s.seats.filter((x) => x.eliminated).map((x) => x.id)).toEqual(['seat-a']);
  });

  it('a hidden ally of his Kingdom dying costs him 1 HP once revealed at death', () => {
    const s = settle(dyingFrom('seat-d', 'seat-c', { generals: { 'seat-c': ['filler-xu-huang', 'filler-dong-zhuo', false] } }));
    expect(s.seats.find((x) => x.id === 'seat-c')!.eliminated).toBe(true);
    expect(s.seats.find((x) => x.id === 'seat-c')!.generals!.main.revealed).toBe(true);
    expect(hp(s, 'seat-a')).toBe(3);
  });

  it('a hidden Tian Feng is asked only to reveal, before the rescue asks; using it reveals him and he draws', () => {
    const t = setup({ generals: { 'seat-a': ['kingdomWars:tian-feng', 'filler-jia-xu', false] } });
    const at = hk.run(t, [hit('seat-c', 'seat-b')]);
    expect(askedAbout(at)).toBe(id);
    expect(at.pendingResponse ?? null).toBeNull();
    expect(at.seats[0].generals!.main.revealed).toBe(false);
    expect(handIds(at, 'seat-a')).toEqual([]);
    const done = hk.use(at);
    expect(done.seats[0].generals!.main.revealed).toBe(true);
    expect(handIds(done, 'seat-a')).toEqual(['d1']);
    expect(done.pendingResponse?.reason).toMatchObject({ kind: 'dying', seatId: 'seat-b' });
  });

  it('a hidden Tian Feng who is himself the source is of his own Kingdom: asked to reveal, then draws', () => {
    const t = setup({ generals: { 'seat-a': ['kingdomWars:tian-feng', 'filler-jia-xu', false] } });
    const at = hk.run(t, [hit('seat-a', 'seat-b')]);
    expect(askedAbout(at)).toBe(id);
    expect(at.seats[0].generals!.main.revealed).toBe(false);
    const done = hk.use(at);
    expect(done.seats[0].generals!.main.revealed).toBe(true);
    expect(handIds(done, 'seat-a')).toEqual(['d1']);
  });

  it('a hidden Tian Feng declining stays hidden, draws nothing, and the dying round goes on', () => {
    const t = setup({ generals: { 'seat-a': ['kingdomWars:tian-feng', 'filler-jia-xu', false] } });
    const done = hk.decline(hk.run(t, [hit('seat-c', 'seat-b')]));
    expect(done.seats[0].generals!.main.revealed).toBe(false);
    expect(handIds(done, 'seat-a')).toEqual([]);
    expect(done.pendingResponse?.reason).toMatchObject({ kind: 'dying', seatId: 'seat-b' });
  });
});

describe('Kingdom Wars Kong Rong, Celebrity', () => {
  const hk = harness(kwMode);
  const hit = (source: string | null, target = 'seat-a', amount = 2): QueueItem => ({
    kind: 'DamageEffect',
    damage: { source: source ? { kind: 'seat' as const, seatId: source } : null, target: { kind: 'seat', seatId: target }, amount, nature: 'normal', cause: { skillId: 'x' } },
  });
  // Seat-a is Kong Rong; seat-b's Main is revealed, its Deputy is hidden unless told otherwise.
  const setup = (o: { revealed?: boolean; ownRevealed?: boolean; hp?: number } = {}) => {
    const t = table({ drawPile: [card('d1', 'shan')] }, { generals: { 'seat-a': ['kingdomWars:kong-rong', 'filler-jia-xu', o.ownRevealed ?? true] }, hp: { 'seat-a': o.hp ?? 4 }, maxHp: { 'seat-a': 4 } });
    return { ...t, seats: t.seats.map((x) => (x.id === 'seat-b' ? { ...x, generals: { main: x.generals!.main, deputy: { ...x.generals!.deputy!, revealed: o.revealed ?? false } } } : x)) };
  };

  it('reduces damage by 1 when the source has a hidden General', () => {
    expect(hp(hk.run(setup(), [hit('seat-b', 'seat-a', 2)]), 'seat-a')).toBe(3);
  });

  it('reduces 1 damage to 0', () => {
    const s = hk.run(setup(), [hit('seat-b', 'seat-a', 1)]);
    expect(hp(s, 'seat-a')).toBe(4);
    expect(s.pendingChoice ?? null).toBeNull();
    expect(s.log.some((e) => e.kind === 'DamageDealtEvent')).toBe(false);
  });

  it('a reduction from 2 to 1 still deals 1 damage', () => {
    const s = hk.run(setup(), [hit('seat-b', 'seat-a', 2)]);
    expect(s.log.filter((e) => e.kind === 'DamageDealtEvent')).toMatchObject([{ damage: { amount: 1 } }]);
  });

  it('a chained hit reduced to 0 does not pass along the chain', () => {
    const t = setup();
    const chained = { ...t, seats: t.seats.map((x) => (x.id === 'seat-a' || x.id === 'seat-c' ? { ...x, chained: true as const } : x)) };
    const fire = { ...hit('seat-b', 'seat-a', 1), damage: { ...(hit('seat-b', 'seat-a', 1) as { damage: object }).damage, nature: 'fire' as const } } as QueueItem;
    const s = hk.run(chained, [fire]);
    expect(hp(s, 'seat-a')).toBe(4);
    expect(hp(s, 'seat-c')).toBe(4);
    expect(s.log.some((e) => e.kind === 'DamageDealtEvent')).toBe(false);
  });

  it('a Sha reduced to 0 does not trigger Pan Feng’s Insanity Axe', () => {
    const t = table(
      { 'seat-b:hand': [card('s1', 'sha', 'heart', 7)], 'seat-a:equip': [card('e1', 'crossbow', 'club', 1)] },
      { generals: { 'seat-a': ['kingdomWars:kong-rong', 'filler-jia-xu', true], 'seat-b': ['kingdomWars:pan-feng', 'filler-dong-zhuo', true] }, owner: 'seat-b' }
    );
    const hidden = { ...t, seats: t.seats.map((x) => (x.id === 'seat-b' ? { ...x, generals: { main: x.generals!.main, deputy: { ...x.generals!.deputy!, revealed: false } } } : x)) };
    const s = hk.pass(hk.play(hidden, 's1', 'seat-a'));
    expect(hp(s, 'seat-a')).toBe(4);
    expect(askedAbout(s)).toBeNull();
  });

  it('leaves damage from a fully revealed seat unchanged', () => {
    expect(hp(hk.run(setup({ revealed: true }), [hit('seat-b', 'seat-a', 2)]), 'seat-a')).toBe(2);
  });

  it('leaves damage with no source unchanged', () => {
    expect(hp(hk.run(setup(), [hit(null, 'seat-a', 2)]), 'seat-a')).toBe(2);
  });

  it('does not reduce damage to other seats, and the source seat’s own hidden state is irrelevant', () => {
    expect(hp(hk.run(setup(), [hit('seat-b', 'seat-c', 2)]), 'seat-c')).toBe(2);
    // Kong Rong damaging himself while he is the one hidden: his source is revealed, so no change.
    expect(hp(hk.run(setup({ revealed: true }), [hit('seat-a', 'seat-a', 2)]), 'seat-a')).toBe(2);
  });

  it('a Sha from a seat with a hidden General deals 1 less', () => {
    const t = { ...setup(), turn: { ...setup().turn, ownerSeatId: 'seat-b' } };
    const s = hk.play({ ...t, zones: t.zones.map((z) => (z.id === 'seat-b:hand' ? { ...z, cards: [card('s1', 'sha', 'heart', 7)] } : z)) }, 's1', 'seat-a');
    expect(hp(hk.pass(s), 'seat-a')).toBe(4);
  });

  it('a hidden Kong Rong is asked to reveal; using it reveals him and reduces the damage', () => {
    const s = hk.run(setup({ ownRevealed: false }), [hit('seat-b', 'seat-a', 2)]);
    expect(askedAbout(s)).toBe('kingdomWars:celebrity');
    const done = hk.use(s);
    expect(done.seats[0].generals!.main.revealed).toBe(true);
    expect(hp(done, 'seat-a')).toBe(3);
  });
});

describe('Kingdom Wars Kong Rong, Comity', () => {
  const id = 'kingdomWars:comity';
  const zone = (s: GameState, zoneId: string) => s.zones.find((z) => z.id === zoneId)!.cards.map((c) => c.instanceId);
  const kong = (cards: Record<string, ReturnType<typeof card>[]>, o: TableOptions = {}) =>
    table(cards, { generals: { 'seat-a': ['kingdomWars:kong-rong', 'filler-jia-xu', true] }, ...o });
  const discard = (s: GameState, cardInstanceId: string) => h.act(s, { kind: 'DiscardCardAction', seatId: 'seat-a', cardInstanceId });
  const five = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6'].map((n) => card(n, 'shan', 'heart'));

  it('asks once for a Discard Phase discard of 2 cards, and giving puts both in the chosen seat’s hand', () => {
    let s = discard(kong({ 'seat-a:hand': five }, { phase: 'Discard' }), 'x1');
    expect(askedAbout(s)).toBeNull();
    s = discard(s, 'x2');
    expect(askedAbout(s)).toBe(id);
    s = h.choose(h.use(s), 'seat-c');
    expect(zone(s, 'seat-c:hand')).toEqual(['x1', 'x2']);
    expect(zone(s, 'discardPile')).toEqual([]);
    expect(zone(s, 'seat-a:hand')).toHaveLength(4);
    expect(s.pendingChoice ?? null).toBeNull();
  });

  it('declining leaves them in the discard pile', () => {
    const s = h.decline(discard(discard(kong({ 'seat-a:hand': five }, { phase: 'Discard' }), 'x1'), 'x2'));
    expect(zone(s, 'discardPile')).toEqual(['x1', 'x2']);
    expect(zone(s, 'seat-c:hand')).toEqual([]);
  });

  it('does not offer himself as the receiver', () => {
    const s = h.use(discard(discard(kong({ 'seat-a:hand': five }, { phase: 'Discard' }), 'x1'), 'x2'));
    expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['seat-b', 'seat-c', 'seat-d']);
  });

  it('a Sha he plays is not asked', () => {
    const s = h.play(kong({ 'seat-a:hand': [card('s1', 'sha', 'heart', 7)] }), 's1', 'seat-b');
    expect(askedAbout(s.pendingResponse ? h.pass(s) : s)).toBeNull();
  });

  it('asks when a worn card is lost to Dismantle, and giving it puts it in the seat’s hand', () => {
    const t = kong({ 'seat-a:equip': [card('e1', 'crossbow', 'club', 1)], 'seat-b:hand': [card('t1', 'break', 'spade')] }, { owner: 'seat-b' });
    let s = h.play(t, 't1', 'seat-a');
    while (s.pendingResponse) s = h.pass(s);
    expect(s.pendingChoice!.seatId).toBe('seat-b');
    s = h.choose(s, 'e1');
    expect(askedAbout(s)).toBe(id);
    s = h.choose(h.use(s), 'seat-d');
    expect(zone(s, 'seat-d:hand')).toEqual(['e1']);
    expect(zone(s, 'discardPile')).toContain('t1');
    expect(zone(s, 'discardPile')).not.toContain('e1');
  });

  it('asks when a worn card is replaced by new Equipment, and giving it puts it in the seat’s hand', () => {
    const t = kong({ 'seat-a:equip': [card('e1', 'crossbow', 'club', 1)], 'seat-a:hand': [card('e2', 'ice-sword', 'spade', 2)] });
    const s = h.play(t, 'e2');
    expect(askedAbout(s)).toBe(id);
    const done = h.choose(h.use(s), 'seat-c');
    expect(zone(done, 'seat-c:hand')).toEqual(['e1']);
    expect(zone(done, 'seat-a:equip')).toEqual(['e2']);
  });

  it('asks only once when one effect discards the whole hand', () => {
    const run = () => h.run(kong({ 'seat-a:hand': five.slice(0, 3) }), [{ kind: 'DiscardZoneEffect', zoneId: 'seat-a:hand' }]);
    const declined = h.decline(run());
    expect(askedAbout(declined)).toBeNull();
    expect(zone(declined, 'discardPile')).toEqual(['x1', 'x2', 'x3']);
    const given = h.choose(h.use(run()), 'seat-b');
    expect(askedAbout(given)).toBeNull();
    expect(zone(given, 'seat-b:hand')).toEqual(['x1', 'x2', 'x3']);
  });

  it('asks once for a skill-cost discard of several cards', () => {
    const s = h.run(kong({ 'seat-a:hand': five }), [
      { kind: 'MoveCardEffect', cardInstanceId: 'x1', toZoneId: 'discardPile' },
      { kind: 'MoveCardEffect', cardInstanceId: 'x2', toZoneId: 'discardPile' },
      { kind: 'MoveCardEffect', cardInstanceId: 'x3', toZoneId: 'discardPile' },
    ]);
    expect(askedAbout(s)).toBe(id);
    const done = h.choose(h.use(s), 'seat-b');
    expect(zone(done, 'seat-b:hand')).toEqual(['x1', 'x2', 'x3']);
    expect(done.pendingChoice ?? null).toBeNull();
  });

  it('is not asked for cards another seat discards', () => {
    const s = h.run(kong({ 'seat-b:hand': five }), [{ kind: 'MoveCardEffect', cardInstanceId: 'x1', toZoneId: 'discardPile' }]);
    expect(askedAbout(s)).toBeNull();
  });

  it('with every other seat dead, nothing is asked', () => {
    const t = kong({ 'seat-a:hand': five });
    const dead = { ...t, seats: t.seats.map((x) => (x.id === 'seat-a' ? x : { ...x, eliminated: true })) };
    const s = h.run(dead, [{ kind: 'MoveCardEffect', cardInstanceId: 'x1', toZoneId: 'discardPile' }]);
    expect(askedAbout(s)).toBeNull();
    expect(zone(s, 'discardPile')).toEqual(['x1']);
  });

  it('a hidden Kong Rong is asked too, and using it reveals him', () => {
    const t = table({ 'seat-a:hand': five }, { generals: { 'seat-a': ['kingdomWars:kong-rong', 'filler-jia-xu', false] } });
    const s = h.run(t, [{ kind: 'MoveCardEffect', cardInstanceId: 'x1', toZoneId: 'discardPile' }]);
    expect(askedAbout(s)).toBe(id);
    expect(h.use(s).seats[0].generals!.main.revealed).toBe(true);
  });
});

describe('Kingdom Wars Ma Teng', () => {
  const horse = 'kingdomWars:horsemanship';
  const id = 'kingdomWars:call-of-valour';
  const six = (o: TableOptions = {}, cards: Record<string, ReturnType<typeof card>[]> = {}) =>
    table({ drawPile: Array.from({ length: 30 }, (_, i) => card(`d${i}`, 'shan')), ...cards }, { seats: 6, generals: at('seat-a', 'kingdomWars:ma-teng'), ...o });
  const hands = (s: GameState) => Object.fromEntries(s.seats.map((x) => [x.id, handIds(s, x.id).length]));

  it('Horsemanship: his distance to others is 1 less, never below 1', () => {
    const s = six();
    expect(skillsInPlay(s, 'seat-a', registry, true).map((x) => x.skill.id)).toContain(horse);
    expect(seatDistance(s, 'seat-a', 'seat-b', registry)).toBe(1);
    expect(seatDistance(s, 'seat-a', 'seat-d', registry)).toBe(2);
    expect(seatDistance(s, 'seat-d', 'seat-a', registry)).toBe(3);
  });

  it('Call of Valour: every exposed seat of his Kingdom draws 3; a hidden seat does not', () => {
    const kingdoms = { 'seat-a': 'Qun', 'seat-b': 'Qun', 'seat-c': 'Qun', 'seat-d': 'Qun', 'seat-e': 'Wei', 'seat-f': 'Shu' } as const;
    const s = h.useSkill(six({ kingdoms, generals: { ...at('seat-a', 'kingdomWars:ma-teng'), 'seat-d': ['filler-xu-huang', 'filler-dong-zhuo', false] } }), 'seat-a', id);
    expect(hands(s)).toEqual({ 'seat-a': 3, 'seat-b': 3, 'seat-c': 3, 'seat-d': 0, 'seat-e': 0, 'seat-f': 0 });
    expect(handIds(s, 'seat-a')).toEqual(['d0', 'd1', 'd2']);
  });

  const healed = (kingdoms: NonNullable<TableOptions['kingdoms']>, hp = 3) => hp_(h.useSkill(six({ kingdoms, hp: { 'seat-a': hp } }), 'seat-a', id));
  const hp_ = (s: GameState) => hp(s, 'seat-a');
  const qun = (n: number) => Object.fromEntries(['seat-a', 'seat-b', 'seat-c', 'seat-d', 'seat-e', 'seat-f'].map((x, i) => [x, i < n ? 'Qun' : i < n + 2 ? 'Wei' : 'Shu'])) as NonNullable<TableOptions['kingdoms']>;

  it('as an Ambitionist he is a group of one: only he draws 3, and he heals', () => {
    const kingdoms = { 'seat-a': 'Qun', 'seat-b': 'Qun', 'seat-c': 'Qun', 'seat-d': 'Qun', 'seat-e': 'Wei', 'seat-f': 'Shu' } as const;
    const t = six({ kingdoms, hp: { 'seat-a': 3 }, generals: at('seat-a', 'kingdomWars:ma-teng') });
    const s = h.useSkill({ ...t, seats: t.seats.map((x) => (x.id === 'seat-a' ? { ...x, allegiance: 'ambitionist' as const } : x)) }, 'seat-a', id);
    expect(hands(s)).toEqual({ 'seat-a': 3, 'seat-b': 0, 'seat-c': 0, 'seat-d': 0, 'seat-e': 0, 'seat-f': 0 });
    expect(hp_(s)).toBe(4);
  });

  it('heals 1 when his Kingdom is the smallest, a tie included; not when larger', () => {
    expect(healed({ ...qun(1), 'seat-b': 'Wei', 'seat-c': 'Wei', 'seat-d': 'Shu', 'seat-e': 'Shu', 'seat-f': 'Shu' })).toBe(4);
    expect(healed({ ...qun(2), 'seat-c': 'Wei', 'seat-d': 'Wei', 'seat-e': 'Shu', 'seat-f': 'Shu' })).toBe(4);
    expect(healed({ ...qun(3), 'seat-d': 'Wei', 'seat-e': 'Wei', 'seat-f': 'Shu' })).toBe(3);
  });

  it('at full HP healing does nothing and does not error', () => {
    const s = h.useSkill(six({ kingdoms: qun(1) }), 'seat-a', id);
    expect(hp_(s)).toBe(4);
    expect(handIds(s, 'seat-a')).toHaveLength(3);
  });

  it('is once per game, including on a later turn, and only in the Play Phase', () => {
    const s = h.useSkill(six({ kingdoms: qun(1) }), 'seat-a', id);
    expect(offered(s, 'seat-a', id)).toBe(false);
    expect(offered({ ...s, turn: { ...s.turn, turnNumber: 9 } }, 'seat-a', id)).toBe(false);
    expect(offered(six({ phase: 'Draw' }), 'seat-a', id)).toBe(false);
    expect(offered(six({ owner: 'seat-b' }), 'seat-a', id)).toBe(false);
    expect(offered(six(), 'seat-a', id)).toBe(true);
  });

  it('a hidden Ma Teng may use it, which reveals him, and counts as his Kingdom', () => {
    const t = six({ kingdoms: { 'seat-a': 'hidden' as never, 'seat-b': 'Wei', 'seat-c': 'Wei', 'seat-d': 'Shu', 'seat-e': 'Shu', 'seat-f': 'Shu' }, generals: { 'seat-a': ['kingdomWars:ma-teng', 'filler-jia-xu', false] } });
    const s = h.useSkill(t, 'seat-a', id);
    expect(s.seats[0].generals!.main.revealed).toBe(true);
    expect(handIds(s, 'seat-a')).toHaveLength(3);
  });
});

describe('Kingdom Wars Ji Ling, Double Edged', () => {
  const id = 'kingdomWars:double-edged';
  // Six seats; seat-a (Ji Ling) enters his Play Phase (no Draw). Seat-d is 3 away. He competes with 'k' (K).
  const start = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: TableOptions = {}) =>
    h.settle(table({ 'seat-a:hand': [card('k', 'shan', 'spade', 13)], 'seat-d:hand': [card('x', 'peach', 'heart', 5)], ...cards }, { seats: 6, phase: 'Draw', flags: { skipDraw: true }, generals: at('seat-a', 'kingdomWars:ji-ling'), ...o }));
  // Use it, pick `foe`, show `mine` then the foe's `theirs`.
  const compete = (s: GameState, foe = 'seat-d', mine = 'k', theirs = 'x') => h.select(h.select(h.select(h.use(s), foe), mine), theirs);
  const pile = (s: GameState) => s.zones.find((z) => z.id === 'discardPile')!.cards.map((c) => c.instanceId);

  it('at the start of his Play Phase he is asked; he picks a seat with a hand card to compete with', () => {
    const s = start({ 'seat-b:hand': [card('y', 'shan')] });
    expect(askedAbout(s)).toBe(id);
    expect(h.use(s).pendingSelection).toMatchObject({ of: 'seats', eligibleIds: ['seat-b', 'seat-d'] });
  });

  it('a win against a seat 3 away: Sha at it with no range limit, damage when it has no Shan', () => {
    const s = compete(start());
    expect(seatDistance(s, 'seat-a', 'seat-d', registry)).toBe(3);
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-d', allowedCardIds: ['shan'] });
    expect(s.log.find((e) => e.kind === 'CardPlayedEvent')).toMatchObject({ seatId: 'seat-a', card: { as: 'sha', physical: [] }, targets: [{ seatId: 'seat-d' }] });
    const done = h.pass(s);
    expect(hp(done, 'seat-d')).toBe(3);
    expect(done.phase).toBe('Play');
    expect(done.turn.ownerSeatId).toBe('seat-a');
  });

  it('both competing cards are discarded', () => {
    expect(pile(compete(start()))).toEqual(expect.arrayContaining(['k', 'x']));
  });

  it('a Shan answers it', () => {
    const s = compete(start({ 'seat-d:hand': [card('x', 'peach', 'heart', 5), card('n', 'shan')] }));
    const done = h.respond(s, 'n');
    expect(hp(done, 'seat-d')).toBe(4);
  });

  it('Armor applies: Eight Trigrams dodges it on red; Wood Armor stops it; Black Shield does not stop a Sha with no colour', () => {
    const trigrams = compete(start({ 'seat-d:equip': [card('et', 'eight-trigrams', 'spade', 2)], drawPile: [card('j', 'peach', 'heart', 9)] }));
    expect(askedAbout(trigrams)).toBe('eight-trigrams');
    expect(hp(h.use(trigrams), 'seat-d')).toBe(4);
    const wood = compete(start({ 'seat-d:equip': [card('wa', 'wood-armor', 'spade', 2)] }));
    expect(wood.pendingResponse).toBeNull();
    expect(hp(wood, 'seat-d')).toBe(4);
    const shield = compete(start({ 'seat-d:equip': [card('bs', 'black-shield', 'spade', 2)] }));
    expect(hp(h.pass(shield), 'seat-d')).toBe(3);
  });

  it('Wine does not apply to it and is not spent', () => {
    const s = h.pass(compete(start({}, { flags: { skipDraw: true, wine: true } })));
    expect(hp(s, 'seat-d')).toBe(3);
    expect(s.turn.flags?.['wine']).toBe(true);
  });

  it('it does not count toward his one-Sha limit: he then plays his own Sha, and only one', () => {
    let s = h.pass(compete(start({ 'seat-a:hand': [card('k', 'shan', 'spade', 13), card('s1', 'sha'), card('s2', 'sha')] })));
    expect(s.turn.cardPlays?.['sha'] ?? 0).toBe(0);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 's1')).toBe(true);
    s = h.pass(h.play(s, 's1', 'seat-b'));
    expect(hp(s, 'seat-b')).toBe(3);
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 's2')).toBe(false);
  });

  it('a win against an exposed seat offers the loser and the living exposed seats of its Kingdom, never himself', () => {
    const kingdoms = { 'seat-a': 'Qun', 'seat-b': 'Qun', 'seat-c': 'Wu', 'seat-d': 'Qun', 'seat-e': 'Wei', 'seat-f': 'Qun' } as const;
    const generals = { ...at('seat-a', 'kingdomWars:ji-ling'), 'seat-f': ['filler-xu-huang', 'filler-dong-zhuo', false] } as NonNullable<TableOptions['generals']>;
    const s = compete(start({}, { seats: 6, phase: 'Draw', flags: { skipDraw: true }, kingdoms, generals }));
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['seat-d', 'seat-b']);
    const shot = h.choose(s, 'seat-b');
    expect(shot.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b' });
    expect(hp(h.pass(shot), 'seat-b')).toBe(3);
  });

  it('a hidden loser has no Kingdom: the Sha goes at the loser with no pick', () => {
    const kingdoms = { 'seat-a': 'Qun', 'seat-b': 'Qun', 'seat-c': 'Wu', 'seat-d': 'Qun', 'seat-e': 'Wei', 'seat-f': 'Qun' } as const;
    const generals = { ...at('seat-a', 'kingdomWars:ji-ling'), 'seat-d': ['filler-xu-huang', 'filler-dong-zhuo', false] } as NonNullable<TableOptions['generals']>;
    const s = compete(start({}, { seats: 6, phase: 'Draw', flags: { skipDraw: true }, kingdoms, generals }));
    expect(s.pendingChoice).toBeFalsy();
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-d' });
  });

  it('a tie ends his Play Phase', () => {
    const s = compete(start({ 'seat-d:hand': [card('x', 'peach', 'heart', 13)] }));
    expect(s.log.some((e) => e.kind === 'PhaseChangedEvent' && e.seatId === 'seat-a' && e.phase === 'Discard')).toBe(true);
    expect(s.turn.ownerSeatId).toBe('seat-b');
    expect(s.log.some((e) => e.kind === 'CardPlayedEvent')).toBe(false);
  });

  it('a loss ends his Play Phase', () => {
    const s = compete(start({ 'seat-a:hand': [card('k', 'shan', 'spade', 2)] }));
    expect(s.turn.ownerSeatId).toBe('seat-b');
    expect(hp(s, 'seat-d')).toBe(4);
    expect(pile(s)).toEqual(expect.arrayContaining(['k', 'x']));
  });

  it('declining leaves his Play Phase as it is', () => {
    const s = h.decline(start());
    expect(s.phase).toBe('Play');
    expect(s.turn.ownerSeatId).toBe('seat-a');
  });

  it('is not asked when no other seat has a hand card, or when he has none', () => {
    expect(askedAbout(start({ 'seat-d:hand': [] }))).toBeNull();
    expect(askedAbout(start({ 'seat-a:hand': [] }))).toBeNull();
  });

  it('a hidden Ji Ling is asked, and using it reveals him', () => {
    const s = start({}, { seats: 6, phase: 'Draw', flags: { skipDraw: true }, generals: { 'seat-a': ['kingdomWars:ji-ling', 'filler-jia-xu', false] } });
    expect(askedAbout(s)).toBe(id);
    expect(h.use(s).seats[0].generals!.main.revealed).toBe(true);
  });

  it('a loser gone before the Sha is picked: the Sha goes at a living seat of its Kingdom, or nowhere, with no error', () => {
    const kingdoms = { 'seat-a': 'Wei', 'seat-b': 'Qun', 'seat-c': 'Wu', 'seat-d': 'Qun', 'seat-e': 'Wei', 'seat-f': 'Shu' } as const;
    const before = h.select(h.select(h.use(start({}, { seats: 6, phase: 'Draw', flags: { skipDraw: true }, kingdoms })), 'seat-d'), 'k');
    const gone = (s: GameState): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === 'seat-d' ? { ...x, eliminated: true } : x)) });
    const s = h.select(gone(before), 'x');
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b' });
    const alone = h.select(gone(h.select(h.select(h.use(start()), 'seat-d'), 'k')), 'x');
    expect(alone.pendingResponse).toBeNull();
    expect(alone.phase).toBe('Play');
  });
});

describe('Kingdom Wars Zou Shi, Femme Fatale', () => {
  const id = 'kingdomWars:femme-fatale';
  const seatOf = (s: GameState, seatId: string) => s.seats.find((x) => x.id === seatId)!;
  // `seatId`'s General in `slot` turned face down (or up).
  const setRevealed = (s: GameState, seatId: string, slot: 'main' | 'deputy', revealed: boolean): GameState => ({
    ...s,
    seats: s.seats.map((x) => (x.id === seatId ? { ...x, generals: { ...x.generals!, [slot]: { ...x.generals![slot], revealed } } } : x)),
  });
  // Seat-a is Zou Shi (exposed unless said); seat-b is a hidden Zhao Yun (Main) and Sima Yi (Deputy), with a Sha in hand.
  // `owner` takes the turn: seat-a's Sha (or seat-c's) at seat-b.
  const scene = (o: { zouShi?: boolean; owner?: string } = {}) =>
    table(
      { 'seat-a:hand': [card('sa', 'sha'), card('xa', 'shan')], 'seat-c:hand': [card('sc', 'sha'), card('xc', 'shan')], 'seat-b:hand': [card('sb', 'sha')] },
      { generals: { 'seat-a': ['kingdomWars:zou-shi', 'filler-jia-xu', o.zouShi ?? true], 'seat-b': ['zhao-yun', 'sima-yi', false] }, owner: o.owner ?? 'seat-a' }
    );
  const shaAtB = (s: GameState) => h.play(s, s.turn.ownerSeatId === 'seat-a' ? 'sa' : 'sc', 'seat-b');
  const conversions = (s: GameState) => h.legal(s, 'seat-b').filter((a) => a.kind === 'UseConversionAction');

  it('a hidden Zou Shi may use it in her Play Phase to expose her General, at no other cost', () => {
    const s0 = scene({ zouShi: false });
    expect(offered(s0, 'seat-a', id)).toBe(true);
    const s = h.useSkill(s0, 'seat-a', id);
    expect(seatOf(s, 'seat-a').generals!.main.revealed).toBe(true);
    expect(seatOf(s, 'seat-a').generals!.deputy!.revealed).toBe(false);
    expect(handIds(s, 'seat-a')).toEqual(['sa', 'xa']);
    expect(hp(s, 'seat-a')).toBe(4);
    expect(s.pendingChoice ?? s.pendingSelection ?? s.pendingResponse ?? null).toBeNull();
    expect(s.log.some((e) => e.kind === 'GeneralRevealedEvent' && e.seatId === 'seat-a' && e.slot === 'main')).toBe(true);
    expect(offered(s, 'seat-a', id)).toBe(false);
  });

  it('is not offered once exposed, nor outside her Play Phase', () => {
    expect(offered(scene(), 'seat-a', id)).toBe(false);
    expect(offered({ ...scene({ zouShi: false }), phase: 'Discard' }, 'seat-a', id)).toBe(false);
    expect(offered(scene({ zouShi: false, owner: 'seat-c' }), 'seat-a', id)).toBe(false);
  });

  it('during her turn another seat may not expose by a conversion (skill use) or a trigger ask', () => {
    const s = shaAtB(scene());
    expect(s.pendingResponse?.respondingSeatId).toBe('seat-b');
    expect(conversions(s)).toEqual([]);
    const hit = h.pass(s);
    expect(hp(hit, 'seat-b')).toBe(3);
    expect(askedAbout(hit)).toBeNull();
    expect(seatOf(hit, 'seat-b').generals!.deputy!.revealed).toBe(false);
  });

  it('in another seat’s turn the same seat may expose by a conversion or a trigger ask', () => {
    const s = shaAtB(scene({ owner: 'seat-c' }));
    expect(conversions(s).length).toBeGreaterThan(0);
    const hit = h.pass(s);
    expect(askedAbout(hit)).toBe('feedback');
    expect(seatOf(h.use(hit), 'seat-b').generals!.deputy!.revealed).toBe(true);
  });

  it('in another seat’s turn, its Start-window reveal and a Roar reveal-on-use go ahead', () => {
    const start = setRevealed(
      { ...table({}, { generals: { 'seat-a': ['kingdomWars:zou-shi', 'filler-jia-xu', true], 'seat-b': ['zhang-fei', 'filler-dong-zhuo', false] }, owner: 'seat-b', phase: 'Start' }) },
      'seat-b', 'main', false
    );
    const windowOpen: GameState = { ...start, turn: { ...start.turn, startWindow: true } };
    const revealed = h.act(windowOpen, { kind: 'ConfirmRevealsAction', seatId: 'seat-b', slots: ['main'] });
    expect(seatOf(revealed, 'seat-b').generals!.main.revealed).toBe(true);
    // Seat-b's Play Phase: a second Sha is played through the hidden Roar, which reveals Zhang Fei.
    const play = table({ 'seat-b:hand': [card('s1', 'sha'), card('s2', 'sha')] }, { generals: { 'seat-a': ['kingdomWars:zou-shi', 'filler-jia-xu', true], 'seat-b': ['zhang-fei', 'filler-dong-zhuo', false] }, owner: 'seat-b' });
    const once = h.pass(h.play(play, 's1', 'seat-c'));
    const twice = h.play(once, 's2', 'seat-c');
    expect(seatOf(twice, 'seat-b').generals!.main.revealed).toBe(true);
  });

  it('during her turn another seat’s hidden Roar is not in play, even to be revealed on use', () => {
    const s = table({}, { generals: { 'seat-a': ['kingdomWars:zou-shi', 'filler-jia-xu', true], 'seat-b': ['zhang-fei', 'filler-dong-zhuo', false] } });
    expect(skillsInPlay(s, 'seat-b', registry, true).map((x) => x.skill.id)).toEqual([]);
    expect(skillsInPlay(setRevealed(s, 'seat-a', 'main', false), 'seat-b', registry, true).map((x) => x.skill.id)).toEqual(['roar']);
  });

  it('hidden at her turn start, she blocks nothing until she exposes; then the block holds', () => {
    const hidden = scene({ zouShi: false });
    expect(conversions(shaAtB(hidden)).length).toBeGreaterThan(0);
    const exposed = shaAtB(h.useSkill(hidden, 'seat-a', id));
    expect(conversions(exposed)).toEqual([]);
    expect(askedAbout(h.pass(exposed))).toBeNull();
  });

  it('does not block her own seat: her hidden Deputy’s Roar reveals on use during her turn', () => {
    const s0 = setRevealed(
      table({ 'seat-a:hand': [card('s1', 'sha'), card('s2', 'sha')] }, { generals: { 'seat-a': ['kingdomWars:zou-shi', 'zhang-fei', true] } }),
      'seat-a', 'deputy', false
    );
    const twice = h.play(h.pass(h.play(s0, 's1', 'seat-b')), 's2', 'seat-b');
    expect(seatOf(twice, 'seat-a').generals!.deputy!.revealed).toBe(true);
  });
});

describe('Kingdom Wars Zou Shi, Impetus for Conflicts', () => {
  const id = 'kingdomWars:impetus-for-conflicts';
  const seatOf = (s: GameState, seatId: string) => s.seats.find((x) => x.id === seatId)!;
  // Seat-a is Zou Shi with two Equipment cards in hand; seat-b is Zhang Fei (Main) and Ma Chao (Deputy), both exposed;
  // seat-c has its Deputy hidden.
  const scene = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: { zouShi?: boolean } = {}): GameState => {
    const s = table(
      { 'seat-a:hand': [card('e1', 'red-hare'), card('e2', 'eight-trigrams'), card('k', 'shan')], ...cards },
      { generals: { 'seat-a': ['kingdomWars:zou-shi', 'filler-jia-xu', o.zouShi ?? true], 'seat-b': ['zhang-fei', 'ma-chao', true], 'seat-c': ['sima-yi', 'filler-dong-zhuo', true] } }
    );
    return { ...s, seats: s.seats.map((x) => (x.id === 'seat-c' ? { ...x, generals: { ...x.generals!, deputy: { ...x.generals!.deputy!, revealed: false } } } : x)) };
  };
  const hide = (s: GameState, cardId: string, seatId: string, slot: 'main' | 'deputy') => h.choose(h.select(h.select(h.useSkill(s, 'seat-a', id), cardId), seatId), slot);
  const inPlay = (s: GameState, seatId: string) => skillsInPlay(s, seatId, registry).map((x) => x.skill.id);
  const pile = (s: GameState) => s.zones.find((z) => z.id === 'discardPile')!.cards.map((c) => c.instanceId);

  it("offers only a Lord's Deputy General, and does not reach a Lord with no other General to turn down", () => {
    const asLord = (s: GameState, deputy = true): GameState => ({
      ...s, seats: s.seats.map((x) => (x.id === 'seat-b' ? { ...x, generals: { main: { ...x.generals!.main, lord: true as const }, ...(deputy ? { deputy: x.generals!.deputy } : {}) } } : x)),
    });
    const s = h.select(h.useSkill(asLord(scene()), 'seat-a', id), 'e1');
    expect(s.pendingSelection!.eligibleIds).toContain('seat-b');
    const asked = h.select(s, 'seat-b');
    expect(asked.pendingChoice!.options.map((o) => o.id)).toEqual(['deputy']);
    expect(seatOf(h.choose(asked, 'deputy'), 'seat-b').generals).toMatchObject({ main: { revealed: true }, deputy: { revealed: false } });
    expect(h.select(h.useSkill(asLord(scene(), false), 'seat-a', id), 'e1').pendingSelection!.eligibleIds).not.toContain('seat-b');
  });

  const soldierDeputy = (s: GameState, main: { lord?: true } = {}): GameState => ({
    ...s, seats: s.seats.map((x) => (x.id === 'seat-b' ? { ...x, generals: { main: { ...x.generals!.main, ...main }, deputy: { generalDefinitionId: 'kingdomWars:soldier-shu-male', revealed: true, removed: 'ma-chao' } } } : x)),
  });

  it('offers only the Main General of a seat whose Deputy is a Soldier', () => {
    const asked = h.select(h.select(h.useSkill(soldierDeputy(scene()), 'seat-a', id), 'e1'), 'seat-b');
    expect(asked.pendingChoice!.options.map((o) => o.id)).toEqual(['main']);
  });

  it('does not reach a Lord whose Deputy is a Soldier', () => {
    const s = h.select(h.useSkill(soldierDeputy(scene(), { lord: true }), 'seat-a', id), 'e1');
    expect(s.pendingSelection!.eligibleIds).not.toContain('seat-b');
  });

  it('needs an Equipment card, in hand or worn', () => {
    expect(offered(scene({ 'seat-a:hand': [card('k', 'shan')] }), 'seat-a', id)).toBe(false);
    expect(offered(scene(), 'seat-a', id)).toBe(true);
    expect(offered(scene({ 'seat-a:hand': [], 'seat-a:equip': [card('w', 'red-hare')] }), 'seat-a', id)).toBe(true);
  });

  it('offers only her Equipment cards, then only other seats with both Generals exposed', () => {
    const s = h.useSkill(scene({ 'seat-a:equip': [card('w', 'axe')] }), 'seat-a', id);
    expect(s.pendingSelection).toMatchObject({ of: 'cards', min: 1, max: 1 });
    expect([...s.pendingSelection!.eligibleIds].sort()).toEqual(['e1', 'e2', 'w']);
    const seats = h.select(s, 'e1');
    expect(seats.pendingSelection).toMatchObject({ of: 'seats' });
    expect(seats.pendingSelection!.eligibleIds).toEqual(['seat-b', 'seat-d']);
  });

  it('is not offered when no other seat has both Generals exposed', () => {
    const s = scene();
    const hidden: GameState = { ...s, seats: s.seats.map((x) => (x.id === 'seat-a' ? x : { ...x, generals: { ...x.generals!, main: { ...x.generals!.main, revealed: false } } })) };
    expect(offered(hidden, 'seat-a', id)).toBe(false);
  });

  it('discards the card and hides the picked General, which names both Generals to pick from', () => {
    const picking = h.select(h.select(h.useSkill(scene(), 'seat-a', id), 'e1'), 'seat-b');
    expect(picking.pendingChoice?.options.map((o) => [o.id, o.shows])).toEqual([
      ['main', { kind: 'general', generalId: 'zhang-fei' }],
      ['deputy', { kind: 'general', generalId: 'ma-chao' }],
    ]);
    const s = h.choose(picking, 'main');
    expect(pile(s)).toEqual(['e1']);
    expect(seatOf(s, 'seat-b').generals!.main.revealed).toBe(false);
    expect(seatOf(s, 'seat-b').generals!.deputy!.revealed).toBe(true);
    expect(s.log.filter((e) => e.kind === 'GeneralHiddenEvent')).toEqual([{ kind: 'GeneralHiddenEvent', seatId: 'seat-b', slot: 'main' }]);
    expect(s.log.some((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === id && e.targetSeatId === 'seat-b')).toBe(true);
  });

  it('cancelling the first pick costs nothing and does not count a use', () => {
    const s = h.cancel(h.useSkill(scene(), 'seat-a', id));
    expect(handIds(s, 'seat-a')).toEqual(['e1', 'e2', 'k']);
    expect(s.log.some((e) => e.kind === 'AbilityUsedEvent')).toBe(false);
    expect(offered(s, 'seat-a', id)).toBe(true);
  });

  it('hiding the Main: the Deputy’s skills keep working, the Main’s are gone, and the Kingdom stays the Deputy’s', () => {
    expect(inPlay(scene(), 'seat-b')).toEqual(['roar', 'horsemanship', 'iron-cavalry']);
    const s = hide(scene(), 'e1', 'seat-b', 'main');
    expect(inPlay(s, 'seat-b')).toEqual(['horsemanship', 'iron-cavalry']);
    expect(seatDistance(s, 'seat-b', 'seat-d', registry)).toBe(1);
    expect(redactStateForSeat(s, 'seat-c').seats.find((x) => x.id === 'seat-b')!.kingdom).toBe('Shu');
  });

  it('can be used twice in one phase, on two seats; a seat with a General hidden is not offered again', () => {
    const once = hide(scene(), 'e1', 'seat-b', 'main');
    expect(offered(once, 'seat-a', id)).toBe(true);
    expect(h.select(h.useSkill(once, 'seat-a', id), 'e2').pendingSelection!.eligibleIds).toEqual(['seat-d']);
    const s = hide(once, 'e2', 'seat-d', 'deputy');
    expect(pile(s)).toEqual(['e1', 'e2']);
    expect(seatOf(s, 'seat-d').generals!.deputy!.revealed).toBe(false);
    expect(s.log.flatMap((e) => (e.kind === 'AbilityUsedEvent' && e.abilityId === id && e.targetSeatId ? [e.targetSeatId] : []))).toEqual(['seat-b', 'seat-d']);
  });

  it('a seat with both Generals hidden again shows no General to others, and has no skill in play', () => {
    // Impetus always leaves the target one exposed General (it needs both exposed): the second hiding is applied directly.
    const once = hide(scene(), 'e1', 'seat-b', 'main');
    const s = h.run(once, [{ kind: 'HideGeneralEffect', seatId: 'seat-b', slot: 'deputy' }]);
    const view = redactStateForSeat(s, 'seat-c');
    const seen = view.seats.find((x) => x.id === 'seat-b')!;
    expect(seen.kingdom).toBe('hidden');
    expect(seen.generals).toEqual({ main: { generalDefinitionId: 'hidden', revealed: false }, deputy: { generalDefinitionId: 'hidden', revealed: false } });
    expect(JSON.stringify(view)).not.toMatch(/zhang-fei|ma-chao/);
    expect(inPlay(s, 'seat-b')).toEqual([]);
  });

  it('never tells the others which hand card she is discarding, while she picks the seat', () => {
    const s = h.select(h.useSkill(scene(), 'seat-a', id), 'e1');
    expect(JSON.stringify(s.pendingSelection)).toContain('"e1"');
    expect(JSON.stringify(redactStateForSeat(s, 'seat-b').pendingSelection)).not.toContain('"e1"');
    expect(redactStateForSeat(s, 'seat-a').pendingSelection).toEqual(s.pendingSelection);
  });

  it('a hidden Zou Shi may use it, which exposes her', () => {
    const s = hide(scene({}, { zouShi: false }), 'e1', 'seat-b', 'deputy');
    expect(seatOf(s, 'seat-a').generals!.main.revealed).toBe(true);
    expect(seatOf(s, 'seat-b').generals!.deputy!.revealed).toBe(false);
  });

  it('the hidden General can be exposed again outside her turn, not during it', () => {
    // Seat-c is Sima Yi (Main) and exposed; Zou Shi hides Sima Yi, then her Sha damages seat-c.
    const base = table(
      { 'seat-a:hand': [card('e1', 'axe'), card('sa', 'sha'), card('k', 'shan')], 'seat-a:equip': [card('m', 'red-hare')], 'seat-d:hand': [card('sd', 'sha'), card('xd', 'shan')] },
      { generals: { 'seat-a': ['kingdomWars:zou-shi', 'filler-jia-xu', true], 'seat-c': ['sima-yi', 'filler-dong-zhuo', true] } }
    );
    const hidden = hide(base, 'e1', 'seat-c', 'main');
    expect(seatOf(hidden, 'seat-c').generals!.main.revealed).toBe(false);
    const hit = h.pass(h.play(hidden, 'sa', 'seat-c'));
    expect(hp(hit, 'seat-c')).toBe(3);
    expect(askedAbout(hit)).toBeNull();
    // Seat-d's turn: its Sha damages seat-c, whose hidden Sima Yi is asked for Feedback and exposed again.
    const dTurn: GameState = { ...hidden, turn: { ...hidden.turn, ownerSeatId: 'seat-d' } };
    const asked = h.pass(h.play(dTurn, 'sd', 'seat-c'));
    expect(askedAbout(asked)).toBe('feedback');
    expect(seatOf(h.use(asked), 'seat-c').generals!.main.revealed).toBe(true);
    // Or seat-c's own Start window.
    const start: GameState = { ...hidden, phase: 'Start', turn: { ...hidden.turn, ownerSeatId: 'seat-c', startWindow: true } };
    const shown = h.act(start, { kind: 'ConfirmRevealsAction', seatId: 'seat-c', slots: ['main'] });
    expect(seatOf(shown, 'seat-c').generals!.main.revealed).toBe(true);
  });

  it('during her turn, an ask already queued for a General she hid is skipped by the reveal block (no engine error, the skill does nothing)', () => {
    const s = hide(scene(), 'e1', 'seat-b', 'main');
    const owner = { kind: 'general' as const, seatId: 'seat-b', slot: 'main' as const, skillId: 'roar' };
    const next = h.run(s, [{ kind: 'AskUseEffect', owner, abilityId: 'roar', effects: [{ kind: 'DrawCardsEffect', seatId: 'seat-b', count: 5 }] }]);
    expect(next.pendingChoice).toBeFalsy();
    expect(handIds(next, 'seat-b')).toEqual([]);
  });

  it('Zou Shi holds both skills', () => {
    expect(registry.generals.get('kingdomWars:zou-shi')!.skills.map((x) => x.id)).toEqual(['kingdomWars:femme-fatale', id]);
  });
});

describe('Kingdom Wars Jia Xu, Descend into Chaos', () => {
  const id = 'kingdomWars:descend-into-chaos';
  const mount = [...registry.cards.values()].find((c) => c.equipSlot === 'defensiveMount')!.id;
  const start = (general: string, skillId: string, cards: Parameters<typeof table>[0] = {}, o: TableOptions = {}) =>
    h.useSkill(table(cards, { generals: at('seat-a', general), ...o }), 'seat-a', skillId);
  const optionsOfB = (s: GameState) => s.pendingChoice!.options.map((o) => o.id);
  // Five seats; seat-b wears a Trident Glaive (range 3): seat-c and seat-a are at distance 1, seat-d and seat-e at 2.
  const five = { 'seat-b:equip': [card('tg', 'trident-glaive')] };

  it('offers only the nearest seats, however far the attack range reaches, and a tie offers both', () => {
    const s = start('kingdomWars:jia-xu', id, five, { seats: 5 });
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-b' });
    expect(optionsOfB(s)).toEqual(['seat-c', 'seat-a', 'pass']);
    expect(s.seats[0].marks).toEqual({ 'upheaval-used': 1 });
  });

  it('Identity Jia Xu offers every seat in range on the same table', () => {
    const s = start('jia-xu', 'upheaval', five, { seats: 5 });
    expect(optionsOfB(s)).toEqual(['seat-c', 'seat-d', 'seat-e', 'seat-a', 'pass']);
  });

  it('opens the pick even when only one seat is nearest', () => {
    const s = start('kingdomWars:jia-xu', id, {}, { seats: 2 });
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-b' });
    expect(optionsOfB(s)).toEqual(['seat-a', 'pass']);
  });

  it('skips a nearest seat a Sha cannot target (empty-handed Identity Zhuge Liang) for the next nearest', () => {
    // seat-a rides a defensive mount (distance 2 from seat-b); seat-c is the one nearest seat, but untargetable.
    const s = start('kingdomWars:jia-xu', id, { 'seat-a:equip': [card('m', mount)] }, { generals: { ...at('seat-a', 'kingdomWars:jia-xu'), 'seat-c': ['zhuge-liang', 'filler-jia-xu', true] } });
    expect(optionsOfB(s)).toEqual(['seat-d', 'seat-a', 'pass']);
  });

  it('a seat whose nearest seat is beyond its attack range may still pick it, and a Sha at it is played as any Sha', () => {
    // Four seats; seat-a and seat-c ride defensive mounts, so every other seat is at distance 2: all three tie, none within range 1.
    let s = start('kingdomWars:jia-xu', id, { 'seat-a:equip': [card('m1', mount)], 'seat-c:equip': [card('m2', mount)], 'seat-b:hand': [card('s1', 'sha')] });
    expect(optionsOfB(s)).toEqual(['seat-c', 'seat-d', 'seat-a', 'pass']);
    s = h.respond(h.choose(s, 'seat-c'), 's1');
    expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c', allowedCardIds: ['shan'] });
  });

  it('passing loses 1 HP and moves on; it is once per game', () => {
    const s = h.choose(start('kingdomWars:jia-xu', id), 'pass');
    expect(hp(s, 'seat-b')).toBe(3);
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-c' });
    const t = table({}, { generals: at('seat-a', 'kingdomWars:jia-xu') });
    const used = { ...t, seats: t.seats.map((x) => (x.id === 'seat-a' ? { ...x, marks: { 'upheaval-used': 1 } } : x)) };
    expect(offered(t, 'seat-a', id)).toBe(true);
    expect(offered(used, 'seat-a', id)).toBe(false);
  });

  it('is what Kingdom Wars Jia Xu plays for 乱武', () => {
    expect(readyKingdomWarsSkills(kingdomWarsGeneralRecords().find((g) => g.id === 'jia-xu')!).map((x) => x.id)).toContain(id);
  });
});

describe('Kingdom Wars Zhang Jiao, Lightning Strike', () => {
  const id = 'kingdomWars:lightning-strike';
  const general = (name: string): TableOptions['generals'] => ({ 'seat-a': [name, 'filler-zuo-ci'] });
  // Seat-b Slashes seat-a, who plays a Dodge; the pick is the next thing asked.
  const dodged = (name: string, judged = card('j', 'sha', 'spade', 5)) => {
    const s = h.play(table({ 'seat-b:hand': [card('s1', 'sha')], 'seat-a:hand': [card('n1', 'shan')], drawPile: [judged] }, { owner: 'seat-b', generals: general(name) }), 's1', 'seat-a');
    return h.use(h.respond(s, 'n1'));
  };

  it('is asked after he plays a Dodge, and he can pick any living seat except himself', () => {
    const s = dodged('kingdomWars:zhang-jiao');
    expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['seat-b', 'seat-c', 'seat-d']);
  });

  it('a spade on the seat he picks deals it 2 thunder damage with no source; anything else does nothing', () => {
    const struck = h.choose(dodged('kingdomWars:zhang-jiao'), 'seat-b');
    expect(hp(struck, 'seat-b')).toBe(2);
    expect(struck.log.filter((e) => e.kind === 'DamageDealtEvent').at(-1)).toMatchObject({ damage: { source: null, amount: 2, nature: 'thunder' } });
    expect(hp(h.choose(dodged('kingdomWars:zhang-jiao', card('j', 'sha', 'heart', 5)), 'seat-b'), 'seat-b')).toBe(4);
  });

  it('Identity Zhang Jiao may still pick himself', () => {
    expect(dodged('zhang-jiao').pendingChoice!.options.map((o) => o.id)).toContain('seat-a');
  });

  it('is what Kingdom Wars Zhang Jiao plays for 雷击, beside Identity Dark Magic', () => {
    expect(readyKingdomWarsSkills(kingdomWarsGeneralRecords().find((g) => g.id === 'zhang-jiao')!).map((x) => x.id)).toEqual([id, 'dark-magic']);
  });
});

describe('Kingdom Wars Yu Ji, Thousand Illusions', () => {
  const YU = 'kingdomWars:yu-ji';
  const id = 'kingdomWars:thousand-illusions';
  type Cards = Record<string, ReturnType<typeof card>[]>;
  const k = harness(kwMode);
  const i1 = card('i1', 'shan', 'heart');
  const i2 = card('i2', 'sha', 'spade');
  const seated = (s: GameState, seatId: string, over: Partial<GameState['seats'][number]>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });
  const faceDown = (s: GameState, seatId = 'seat-a'): GameState => {
    const g = s.seats.find((x) => x.id === seatId)!.generals!;
    return seated(s, seatId, { generals: { main: { ...g.main, revealed: false }, deputy: { ...g.deputy!, revealed: false } } });
  };
  // seat-a is Yu Ji (Qun), seat-c of his Kingdom; seat-b (Shu) and seat-d (Wu) are not. seat-b's turn.
  const at = (cards: Cards = {}, o: TableOptions = {}) =>
    table({ 'seat-a:stash': [i1], ...cards }, { owner: 'seat-b', generals: { 'seat-a': [YU, 'filler-jia-xu'] }, kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Shu', 'seat-c': 'Qun', 'seat-d': 'Wu' }, ...o });
  const illusions = (s: GameState) => ids(s, 'seat-a:stash');
  const cancelling = (s: GameState) => askedAbout(s) === id && !!s.pendingChoice && s.pendingChoice.reason.kind === 'ability' && !!s.pendingChoice.reason.cardId;
  // He is asked about `cardId` at `target`; the two ways on.
  const expectAsked = (s: GameState, target: string, cardId: string) =>
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'use', reason: { abilityId: id, targetSeatId: target, cardId } });
  const cancelledLog = (s: GameState) => abilityLog(s).filter((e) => e.outcome === 'cancelled');

  it('is one skill, in both slots, at 3 HP, with Zuo Ci as Synergistic Partner', () => {
    const record = kingdomWarsGeneralRecords().find((g) => g.id === 'yu-ji')!;
    expect(record).toMatchObject({ maxHp: 3, gender: 'male', force: 'qun', pack: 'formation' });
    expect(readyKingdomWarsSkills(record).map((s) => s.id)).toEqual([id]);
    expect(areSynergisticPartners('yu-ji', 'zuo-ci')).toBe(true);
    for (const generals of [[YU, 'filler-jia-xu'], ['filler-jia-xu', YU]] as [string, string][]) {
      expect(skillsInPlay(at({}, { generals: { 'seat-a': generals } }), 'seat-a', registry).map((x) => x.skill.id)).toContain(id);
    }
  });

  describe('storing', () => {
    const damage = (seatId: string, amount = 1, nature: 'normal' | 'fire' = 'normal') => ({ kind: 'DamageEffect' as const, damage: { source: null, target: { kind: 'seat' as const, seatId }, amount, nature, cause: {} } });
    const top = (...suits: ('heart' | 'spade' | 'club' | 'diamond')[]) => suits.map((suit, i) => card(`t${i + 1}`, 'sha', suit));
    const bare = (cards: Cards = {}, o: TableOptions = {}) => at({ 'seat-a:stash': [], drawPile: top('heart', 'spade', 'club', 'diamond', 'heart'), ...cards }, o);

    it('after a player of his Kingdom takes damage, he may put the top card face up on his General', () => {
      const s = h.run(bare(), [damage('seat-c')]);
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'use', reason: { abilityId: id, targetSeatId: 'seat-c' } });
      const stored = h.use(s);
      expect(illusions(stored)).toEqual(['t1']);
      expect(abilityLog(stored)).toMatchObject([{ outcome: 'stored-illusion' }]);
      expect(redactStateForSeat(stored, 'seat-d').zones.find((z) => z.id === 'seat-a:stash')!.cards).toEqual([card('t1', 'sha', 'heart')]);
      expect(illusions(h.decline(s))).toEqual([]);
      expect(ids(h.decline(s), 'drawPile')).toHaveLength(5);
    });

    it('his own damage too; not a foe’s, HP loss, an unshown player’s or an Ambitionist’s', () => {
      expect(askedAbout(h.run(bare(), [damage('seat-a')]))).toBe(id);
      expect(askedAbout(h.run(bare(), [damage('seat-b')]))).toBeNull();
      expect(askedAbout(h.run(bare(), [{ kind: 'LoseHpEffect', seatId: 'seat-c', amount: 1 }]))).toBeNull();
      expect(askedAbout(h.run(faceDown(bare(), 'seat-c'), [damage('seat-c')]))).toBeNull();
      expect(askedAbout(h.run(seated(bare(), 'seat-c', { allegiance: 'ambitionist' }), [damage('seat-c')]))).toBeNull();
      const lone = seated(bare(), 'seat-a', { allegiance: 'ambitionist' });
      expect(askedAbout(h.run(lone, [damage('seat-c')]))).toBeNull();
      expect(askedAbout(h.run(lone, [damage('seat-a')]))).toBe(id);
    });

    it('stores once for 2 damage', () => {
      const s = h.use(h.run(bare(), [damage('seat-c', 2)]));
      expect(illusions(s)).toEqual(['t1']);
      expect(s.pendingChoice).toBeUndefined();
    });

    it('holds one of each suit: a fourth suit is kept, a fifth card repeats one and is discarded', () => {
      let s = bare();
      for (const hurt of ['seat-a', 'seat-c', 'seat-a', 'seat-c']) s = h.use(h.run(s, [damage(hurt)]));
      expect(illusions(s)).toEqual(['t1', 't2', 't3', 't4']);
      s = h.use(h.run(s, [damage('seat-c')]));
      expect(illusions(s)).toEqual(['t1', 't2', 't3', 't4']);
      expect(ids(s, 'discardPile')).toEqual(['t5']);
      expect(ids(s, 'processing')).toEqual([]);
      expect(abilityLog(s).at(-1)).toMatchObject({ outcome: 'repeated-suit' });
    });

    it('damage that kills stores none', () => {
      const s = k.pass(k.run(bare({}, { hp: { 'seat-c': 1 } }), [damage('seat-c')]));
      expect(s.seats[2].eliminated).toBe(true);
      expect(askedAbout(s)).toBeNull();
      expect(illusions(s)).toEqual([]);
    });

    it('asks after the rescue, once, when he himself is saved', () => {
      let s = k.run(bare({ 'seat-a:hand': [card('p', 'peach', 'heart')] }, { hp: { 'seat-a': 1 } }), [damage('seat-a')]);
      expect(s.pendingResponse?.reason).toMatchObject({ kind: 'dying', seatId: 'seat-a' });
      expect(s.pendingChoice).toBeUndefined();
      s = k.respond(s, 'p');
      expect(hp(s, 'seat-a')).toBe(1);
      expect(askedAbout(s)).toBe(id);
      s = k.use(s);
      expect(illusions(s)).toEqual(['t1']);
      expect(askedAbout(s)).toBeNull();
    });

    it('a chain that hits two players of his Kingdom asks once for each', () => {
      let s = seated(seated(bare(), 'seat-a', { chained: true }), 'seat-c', { chained: true });
      s = h.run(s, [damage('seat-c', 1, 'fire')]);
      expect(s.pendingChoice!.reason).toMatchObject({ abilityId: id, targetSeatId: 'seat-c' });
      s = h.use(s);
      expect(s.pendingChoice!.reason).toMatchObject({ abilityId: id, targetSeatId: 'seat-a' });
      s = h.use(s);
      expect(illusions(s)).toEqual(['t1', 't2']);
      expect(s.pendingChoice).toBeUndefined();
    });

    it('an area Tool that hits two players of his Kingdom asks once for each', () => {
      let s = h.play(bare({ 'seat-b:hand': [card('ba', 'barbarians', 'spade')] }), 'ba');
      const asked: string[] = [];
      for (let i = 0; i < 9 && (s.pendingResponse || s.pendingChoice); i++) {
        const reason = s.pendingChoice?.reason;
        if (reason?.kind === 'ability') asked.push(reason.targetSeatId!);
        s = s.pendingChoice ? h.use(s) : h.pass(s);
      }
      expect(asked).toEqual(['seat-c', 'seat-a']);
      expect(illusions(s)).toEqual(['t1', 't2']);
    });

    it('damage that brings to dying, then a second damage in the same resolution, asks once for each', () => {
      let s = k.run(bare({ 'seat-c:hand': [card('p', 'peach', 'heart')] }, { hp: { 'seat-c': 1 }, maxHp: { 'seat-c': 4 } }), [damage('seat-c'), { kind: 'HealEffect', target: { kind: 'seat', seatId: 'seat-c' }, amount: 1 }, damage('seat-c')]);
      expect(s.pendingResponse?.reason).toMatchObject({ kind: 'dying', seatId: 'seat-c' });
      s = k.use(k.respond(s, 'p')); // saved at 1 HP: the first damage
      expect(illusions(s)).toEqual(['t1']);
      expect(hp(s, 'seat-c')).toBe(1); // healed to 2, hit again
      expect(s.pendingChoice!.reason).toMatchObject({ abilityId: id, targetSeatId: 'seat-c' });
      s = k.use(s);
      expect(illusions(s)).toEqual(['t1', 't2']);
      expect(askedAbout(s)).toBeNull();
    });

    it('a face-down Yu Ji is asked, and using it reveals him; one who turns out an Ambitionist stores for himself only', () => {
      const s = h.run(faceDown(bare()), [damage('seat-c')]);
      expect(s.pendingChoice!.options[0].shows).toEqual({ kind: 'use', reveals: 'main' });
      const shown = h.use(s);
      expect(shown.seats[0].generals!.main.revealed).toBe(true);
      expect(illusions(shown)).toEqual(['t1']);
      const late: GameState = seated(s, 'seat-a', { allegiance: 'ambitionist' });
      expect(illusions(h.use(late))).toEqual([]);
    });

    it('his death discards the Illusions', () => {
      const s = k.pass(k.run(at({ 'seat-a:stash': [i1, i2] }, { hp: { 'seat-a': 1 } }), [damage('seat-a')]));
      expect(s.seats[0].eliminated).toBe(true);
      expect(illusions(s)).toEqual([]);
      expect(ids(s, 'discardPile')).toEqual(expect.arrayContaining(['i1', 'i2']));
    });
  });

  describe('cancelling a Sha', () => {
    const sha = card('s', 'sha', 'spade');
    const aimed = (target: string, cards: Cards = {}, o: TableOptions = {}) => h.play(at({ 'seat-b:hand': [sha, card('s2', 'sha')], 'seat-b:equip': [card('lb', 'longbow', 'heart', 5)], ...cards }, o), 's', target);

    it('at a player of his Kingdom or himself: he may discard an Illusion, and it has no effect', () => {
      for (const target of ['seat-c', 'seat-a']) {
        const s = aimed(target);
        expectAsked(s, target, 'sha');
        const done = h.use(s);
        expect(done.pendingResponse).toBeNull();
        expect(hp(done, target)).toBe(4);
        expect(illusions(done)).toEqual([]);
        expect(ids(done, 'discardPile')).toEqual(['s', 'i1']);
        expect(cancelledLog(done)).toMatchObject([{ targetSeatId: target, cardId: 'sha' }]);
        expect(done.resolutionQueue).toBeUndefined();
        // It still counts toward the limit.
        expect(done.turn.cardPlays).toEqual({ sha: 1 });
        expect(h.legal(done, 'seat-b').some((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 's2')).toBe(false);
      }
    });

    it('Don’t: the Sha goes on, and he is not asked again for it', () => {
      const s = h.decline(aimed('seat-c'));
      expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c', allowedCardIds: ['shan'] });
      const hit = h.pass(s);
      expect(hp(hit, 'seat-c')).toBe(3);
      expect(cancelling(hit)).toBe(false);
      expect(illusions(hit)).toEqual(['i1']);
    });

    it('lets him choose which Illusion', () => {
      const s = h.use(aimed('seat-c', { 'seat-a:stash': [i1, i2] }));
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'discard' });
      expect(s.pendingChoice!.options.map((o) => o.id)).toEqual(['i1', 'i2']);
      const done = h.choose(s, 'i2');
      expect(illusions(done)).toEqual(['i1']);
      expect(done.pendingResponse).toBeNull();
      expect(done.pendingChoice).toBeUndefined();
    });

    it('is not offered for a foe, with no Illusion, for a player with no Kingdom shown, or for another player as an Ambitionist', () => {
      expect(askedAbout(aimed('seat-d'))).toBeNull();
      expect(askedAbout(aimed('seat-c', { 'seat-a:stash': [] }))).toBeNull();
      const play = (s: GameState, target: string) => h.play(s, 's', target);
      const base = at({ 'seat-b:hand': [sha], 'seat-b:equip': [card('lb', 'longbow', 'heart', 5)] });
      expect(askedAbout(play(faceDown(base, 'seat-c'), 'seat-c'))).toBeNull();
      const lone = seated(base, 'seat-a', { allegiance: 'ambitionist' });
      expect(askedAbout(play(lone, 'seat-c'))).toBeNull();
      expect(askedAbout(play(lone, 'seat-a'))).toBe(id);
    });

    it('a friend’s and his own card can be cancelled', () => {
      const mate = h.play(at({ 'seat-c:hand': [card('du', 'duel', 'heart')] }, { owner: 'seat-c' }), 'du', 'seat-a');
      expectAsked(mate, 'seat-a', 'duel');
      const own = h.play(at({ 'seat-a:hand': [card('st', 'steal', 'spade')], 'seat-c:hand': [card('c', 'sha')], 'seat-b:hand': [] }, { owner: 'seat-a', seats: 3, kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Shu', 'seat-c': 'Qun' } }), 'st', 'seat-c');
      expectAsked(own, 'seat-c', 'steal');
      expect(handIds(h.use(own), 'seat-c')).toEqual(['c']);
    });

    it('Wine spent on it stays spent, and the next Sha has no extra damage', () => {
      const s = h.use(aimed('seat-c', {}, { flags: { wine: true } }));
      expect(s.turn.flags?.['wine']).toBeUndefined();
    });

    it('a Sha at 2 targets is not offered at either, even once one is out', () => {
      const two = h.play(at({ 'seat-b:hand': [sha], 'seat-b:equip': [card('ss', 'sky-scorcher', 'diamond', 12)] }), 's', 'seat-c', 'seat-a');
      expect(two.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c' });
      const one = h.pass(seated(two, 'seat-c', { eliminated: true }));
      expect(one.pendingResponse).toMatchObject({ respondingSeatId: 'seat-a' });
      expect(cancelling(one)).toBe(false);
    });

    it('a converted Sha and one a skill uses with no card are offered too', () => {
      const guan = h.select(h.convert(at({ 'seat-b:hand': [card('r', 'peach', 'heart')] }, { generals: { 'seat-a': [YU, 'filler-jia-xu'], 'seat-b': ['kingdomWars:guan-yu', 'filler-meng-huo'] } }), 'seat-b', 'fighting-saint', 'seat-c'), 'r');
      expectAsked(guan, 'seat-c', 'sha');
      expect(h.use(guan).pendingResponse).toBeNull();
      const bare = h.run(at(), [{ kind: 'UseCardEffect', seatId: 'seat-b', card: { as: 'sha', colour: 'none', physical: [] }, targets: [{ kind: 'seat', seatId: 'seat-c' }] }]);
      expectAsked(bare, 'seat-c', 'sha');
      expect(h.use(bare).pendingResponse).toBeNull();
    });

    describe('moved by Da Qiao', () => {
      // seat-d is Da Qiao, in reach of seat-c and seat-a. seat-b's Sha at her.
      const daQiao: TableOptions = { generals: { 'seat-a': [YU, 'filler-jia-xu'], 'seat-d': ['kingdomWars:da-qiao', 'filler-sun-jian'] } };
      const move = (s: GameState, to: string) => h.choose(h.select(h.use(s), 'x'), to);
      const hand = { 'seat-d:hand': [card('x', 'shan')] };

      it('its new target is its only target: he may cancel it there', () => {
        const s = aimed('seat-d', hand, daQiao);
        expect(askedAbout(s)).toBe('displace');
        const moved = move(s, 'seat-c');
        expectAsked(moved, 'seat-c', 'sha');
        const done = h.use(moved);
        expect(hp(done, 'seat-c')).toBe(4);
        expect(done.pendingResponse).toBeNull();
        expect(h.decline(moved).pendingResponse).toMatchObject({ respondingSeatId: 'seat-c' });
      });

      it('a Sha at 2 targets that is moved still has no only target', () => {
        const s = h.play(at({ 'seat-b:hand': [sha], 'seat-b:equip': [card('ss', 'sky-scorcher', 'diamond', 12)], ...hand }, daQiao), 's', 'seat-d', 'seat-a');
        let next = s;
        for (let i = 0; i < 4 && askedAbout(next) !== 'displace'; i++) next = h.pass(next);
        const moved = move(next, 'seat-c');
        expect(cancelling(moved)).toBe(false);
        expect(moved.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c' });
      });
    });

    it('the Sha a Coerce asks for is offered at its target, and the Coerce at its holder', () => {
      const cards: Cards = { 'seat-b:hand': [card('co', 'coerce', 'club')], 'seat-d:hand': [sha], 'seat-d:equip': [card('lb', 'longbow', 'heart', 5)] };
      const s = h.respond(h.play(at(cards), 'co', 'seat-d', 'seat-c'), 's');
      expectAsked(s, 'seat-c', 'sha');
      expect(h.use(s).pendingResponse).toBeNull();
      const held = h.play(at({ 'seat-b:hand': [card('co', 'coerce', 'club')], 'seat-c:equip': [card('lb', 'longbow', 'heart', 5)] }), 'co', 'seat-c', 'seat-d');
      expectAsked(held, 'seat-c', 'coerce');
      const done = h.use(held);
      expect(ids(done, 'seat-c:equip')).toEqual(['lb']);
      expect(done.pendingResponse).toBeNull();
    });
  });

  describe('cancelling a Tool', () => {
    const wuxie = card('wx', 'wuxie', 'club');
    const duelled = (target: string, cards: Cards = {}, o: TableOptions = {}) => h.play(at({ 'seat-b:hand': [card('du', 'duel', 'spade')], ...cards }, o), 'du', target);

    it('is asked before Wuxie; the Tool is used and has no effect', () => {
      const s = duelled('seat-c', { 'seat-d:hand': [wuxie] });
      expectAsked(s, 'seat-c', 'duel');
      const done = h.use(s);
      expect(done.pendingResponse).toBeNull();
      expect(hp(done, 'seat-c')).toBe(4);
      expect(ids(done, 'discardPile')).toEqual(['du', 'i1']);
      expect(h.decline(s).pendingResponse?.reason).toMatchObject({ kind: 'wuxie' });
    });

    it('Don’t: the Tool goes on, and he is not asked again for it', () => {
      const s = h.decline(duelled('seat-c'));
      expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c', allowedCardIds: ['sha'] });
      expect(cancelling(h.pass(s))).toBe(false);
    });

    it('a Tool at 2 targets is not offered at either, even once one is out', () => {
      const cards: Cards = { 'seat-b:hand': [card('ch', 'chains', 'club')], 'seat-d:hand': [wuxie] };
      let s = h.play(at(cards), 'ch', 'seat-c', 'seat-a');
      expect(s.pendingResponse?.reason).toMatchObject({ kind: 'wuxie', target: { seatId: 'seat-c' } });
      s = h.pass(seated(s, 'seat-c', { eliminated: true }));
      expect(cancelling(s)).toBe(false);
      expect(s.pendingResponse?.reason).toMatchObject({ kind: 'wuxie', target: { seatId: 'seat-a' } });
      expect(cancelling(h.play(at({ 'seat-b:hand': [card('ch', 'chains', 'club')] }), 'ch', 'seat-c'))).toBe(true);
    });

    it('Draw Two targets its user', () => {
      const s = h.play(at({ 'seat-c:hand': [card('dt', 'draw-two', 'heart')], drawPile: [card('d1', 'sha'), card('d2', 'sha')] }, { owner: 'seat-c' }), 'dt');
      expectAsked(s, 'seat-c', 'draw-two');
      expect(handIds(h.use(s), 'seat-c')).toEqual([]);
      expect(handIds(h.decline(s), 'seat-c')).toEqual(['d1', 'd2']);
    });

    it('a Tool at everyone is offered only when it had one target as it was used', () => {
      const garden = (hurt: Record<string, number>) => h.play(at({ 'seat-b:hand': [card('pg', 'peach-garden', 'heart')] }, { hp: hurt }), 'pg');
      const one = garden({ 'seat-c': 2 });
      expectAsked(one, 'seat-c', 'peach-garden');
      expect(hp(h.use(one), 'seat-c')).toBe(2);
      expect(hp(h.decline(one), 'seat-c')).toBe(3);
      expect(askedAbout(garden({ 'seat-c': 2, 'seat-a': 2 }))).toBeNull();
      // 3 alive, 2 targets; the first is out before the second is reached.
      const barbarians = { 'seat-b:hand': [card('ba', 'barbarians', 'spade')] };
      const three = h.play(seated(at(barbarians), 'seat-d', { eliminated: true }), 'ba');
      const last = h.pass(seated(three, 'seat-c', { eliminated: true }));
      expect(cancelling(last)).toBe(false);
      const duel = seated(seated(at(barbarians), 'seat-d', { eliminated: true }), 'seat-c', { eliminated: true });
      const two = h.play(duel, 'ba');
      expectAsked(two, 'seat-a', 'barbarians');
      expect(h.use(two).pendingResponse).toBeNull();
    });

    it('Strategic Advantage: Lure Tiger at one player is cancelled for them, and its user still draws', () => {
      const s = h.play(at({ 'seat-b:hand': [card('lt', 'lure-tiger', 'heart')], drawPile: [card('d1', 'sha')] }), 'lt', 'seat-c');
      expectAsked(s, 'seat-c', 'lure-tiger');
      const done = h.use(s);
      expect(done.turn.away).toBeUndefined();
      expect(handIds(done, 'seat-b')).toEqual(['d1']);
    });

    it('a Tool a skill makes with no card is offered too, though no Wuxie can stop it', () => {
      const s = h.run(at(), [{ kind: 'UseCardEffect', seatId: 'seat-b', card: { as: 'duel', colour: 'none', physical: [], noWuxie: true }, targets: [{ kind: 'seat', seatId: 'seat-c' }] }]);
      expectAsked(s, 'seat-c', 'duel');
      expect(h.use(s).pendingResponse).toBeNull();
    });

    it('a Recast, an Equipment, a Shan and a Wuxie have no target he could guard', () => {
      const recast = h.play(at({ 'seat-c:hand': [card('ch', 'chains', 'club')] }, { owner: 'seat-c' }), 'ch');
      expect(askedAbout(recast)).toBeNull();
      const horse = h.play(at({ 'seat-c:hand': [card('ho', 'red-hare', 'heart')] }, { owner: 'seat-c' }), 'ho');
      expect(askedAbout(horse)).toBeNull();
      const shan = h.respond(h.decline(h.play(at({ 'seat-b:hand': [card('s', 'sha')], 'seat-a:hand': [card('sh', 'shan', 'heart')] }), 's', 'seat-a')), 'sh');
      expect(askedAbout(shan)).toBeNull();
      const countered = h.respond(h.decline(duelled('seat-c', { 'seat-c:hand': [wuxie] })), 'wx');
      expect(askedAbout(countered)).toBeNull();
    });

    describe('beside Kong Rong, who may give away what he discards', () => {
      const comity = 'kingdomWars:comity';
      const kong = (cards: Cards, general = YU, o: TableOptions = {}) => at(cards, { owner: 'seat-c', generals: { 'seat-a': [general, 'filler-meng-huo'], 'seat-c': ['kingdomWars:kong-rong', 'filler-zhu-rong'] }, ...o });
      const lightning = card('l', 'lightning', 'spade', 1);
      const capture = card('t', 'capture', 'club');
      const spare = card('x1', 'shan', 'heart');
      const discardSpare = { kind: 'MoveCardEffect' as const, cardInstanceId: 'x1', toZoneId: 'discardPile' };

      it.each([['Lightning', lightning, undefined], ['Capture', capture, 'seat-a']] as const)('his cancelled %s was used, not discarded: he is not asked about it', (_name, tool, target) => {
        for (const stash of [[i1], [i1, i2]]) {
          const s = h.use(h.play(kong({ 'seat-c:hand': [tool], 'seat-a:stash': stash }), tool.instanceId, ...(target ? [target] : [])));
          const done = stash.length > 1 ? h.choose(s, 'i2') : s;
          expect(done.pendingChoice).toBeUndefined();
          expect(ids(done, 'discardPile')).toContain(tool.instanceId);
        }
      });

      it('a card he then discards is offered, alone, and so is the same card once he holds it again', () => {
        const used = h.play(kong({ 'seat-c:hand': [lightning, spare] }), 'l');
        // Right behind the cancelled card, in one run of moves to the pile.
        const s = h.use({ ...used, resolutionQueue: [...(used.resolutionQueue ?? []), discardSpare] });
        expect(askedAbout(s)).toBe(comity);
        const given = h.choose(h.use(s), 'seat-d');
        expect(handIds(given, 'seat-d')).toEqual(['x1']);
        expect(ids(given, 'discardPile')).toContain('l');
        const again = h.run(given, [{ kind: 'MoveCardEffect', cardInstanceId: 'l', toZoneId: 'seat-c:hand' }, { kind: 'MoveCardEffect', cardInstanceId: 'l', toZoneId: 'discardPile' }]);
        expect(askedAbout(again)).toBe(comity);
      });

      // Known, and left as it is: docs/deferrals.md, "Comity offers a black Capture that Jia Xu cancelled".
      it('his Capture that Jia Xu cancels is still offered', () => {
        expect(askedAbout(h.play(kong({ 'seat-c:hand': [capture], 'seat-a:stash': [] }, 'kingdomWars:jia-xu'), 't', 'seat-a'))).toBe(comity);
      });
    });

    describe('beside Jia Xu, who cancels black Tools at himself', () => {
      const jia: TableOptions['generals'] = { 'seat-a': [YU, 'filler-jia-xu'], 'seat-c': ['kingdomWars:jia-xu', 'filler-zhu-rong'] };
      const both: TableOptions['generals'] = { 'seat-a': ['kingdomWars:jia-xu', YU] };

      it('it is cancelled once: by an Illusion, or after Don’t by Jia Xu', () => {
        for (const [generals, target] of [[jia, 'seat-c'], [both, 'seat-a']] as const) {
          const s = duelled(target, {}, { generals });
          const byIllusion = h.use(s);
          expect(abilityLog(byIllusion).map((e) => e.outcome)).toEqual(['cancelled']);
          expect(byIllusion.resolutionQueue).toBeUndefined();
          const byJia = h.decline(s);
          expect(abilityLog(byJia).map((e) => e.outcome)).toEqual(['no-effect']);
          expect(illusions(byJia)).toEqual(['i1']);
          expect(byJia.pendingChoice).toBeUndefined();
        }
      });
    });
  });

  describe('cancelling a delayed Tool', () => {
    it.each(['capture', 'starvation'])('%s goes to the discard pile, or is placed', (tool) => {
      const s = h.play(at({ 'seat-b:hand': [card('t', tool, 'club')] }), 't', 'seat-c');
      expectAsked(s, 'seat-c', tool);
      const done = h.use(s);
      expect(ids(done, 'seat-c:judgment')).toEqual([]);
      expect(ids(done, 'discardPile')).toEqual(['i1', 't']);
      const placed = h.decline(s);
      expect(ids(placed, 'seat-c:judgment')).toEqual(['t']);
      expect(askedAbout(placed)).toBeNull();
    });

    it('a card used as Capture', () => {
      const s = h.select(h.convert(at({ 'seat-b:hand': [card('r', 'peach', 'diamond')] }, { generals: { 'seat-a': [YU, 'filler-jia-xu'], 'seat-b': ['kingdomWars:da-qiao', 'filler-sun-jian'] } }), 'seat-b', 'country-scene', 'seat-c'), 'r');
      expectAsked(s, 'seat-c', 'capture');
      expect(ids(h.use(s), 'discardPile')).toEqual(['i1', 'r']);
    });

    it('its judgment asks nothing', () => {
      const s = k.run(at({ 'seat-c:judgment': [card('t', 'capture', 'club')], drawPile: Array.from({ length: 6 }, (_, i) => card(`d${i}`, 'sha', 'spade')) }, { owner: 'seat-c', phase: 'Judgment' }), []);
      const judged = k.run({ ...s, log: [] }, [{ kind: 'ToolOnTargetEffect', tool: { as: 'capture', colour: 'black', physical: [card('t', 'capture', 'club')] }, userSeatId: 'seat-c', target: { kind: 'seat', seatId: 'seat-c' }, counterCardIds: ['wuxie'] }]);
      expect(judged.log.some((e) => e.kind === 'ChoiceMadeEvent') || cancelling(judged)).toBe(false);
    });

    it('Lightning targets its user when used, and is placed or discarded', () => {
      const s = h.play(at({ 'seat-c:hand': [card('l', 'lightning', 'spade', 1)] }, { owner: 'seat-c' }), 'l');
      expectAsked(s, 'seat-c', 'lightning');
      expect(ids(h.decline(s), 'seat-c:judgment')).toEqual(['l']);
      const done = h.use(s);
      expect(ids(done, 'seat-c:judgment')).toEqual([]);
      expect(ids(done, 'discardPile')).toEqual(['i1', 'l']);
    });

    it('Lightning that moves on to a player of his Kingdom asks nothing', () => {
      const l = card('l', 'lightning', 'spade', 1);
      const s = h.run(at({ 'seat-b:judgment': [l] }), [{ kind: 'DelayedCleanupEffect', tool: { as: 'lightning', colour: 'black', physical: [l] }, ownerSeatId: 'seat-b' }]);
      expect(ids(s, 'seat-c:judgment')).toEqual(['l']);
      expect(askedAbout(s)).toBeNull();
    });
  });

  describe('cancelling a Peach or a Wine', () => {
    it('a Peach on oneself', () => {
      const s = h.play(at({ 'seat-c:hand': [card('p', 'peach', 'heart')] }, { owner: 'seat-c', hp: { 'seat-c': 2 } }), 'p');
      expectAsked(s, 'seat-c', 'peach');
      expect(hp(h.decline(s), 'seat-c')).toBe(3);
      const done = h.use(s);
      expect(hp(done, 'seat-c')).toBe(2);
      expect(ids(done, 'discardPile')).toEqual(['p', 'i1']);
      expect(done.resolutionQueue).toBeUndefined();
    });

    it('a Wine on oneself: no boost, and the use of the turn is spent', () => {
      const s = h.play(at({ 'seat-c:hand': [card('w', 'wine', 'spade'), card('w2', 'wine', 'spade')] }, { owner: 'seat-c' }), 'w');
      expectAsked(s, 'seat-c', 'wine');
      expect(h.decline(s).turn.flags).toEqual({ wine: true });
      const done = h.use(s);
      expect(done.turn.flags).toBeUndefined();
      expect(done.turn.cardPlays).toEqual({ wine: 1 });
      expect(h.legal(done, 'seat-c').some((a) => a.kind === 'PlayCardAction')).toBe(false);
    });

    describe('that rescues', () => {
      const dying = (cards: Cards, o: TableOptions = {}) => k.run(at(cards, { hp: { 'seat-c': 1 }, ...o }), [{ kind: 'LoseHpEffect', seatId: 'seat-c', amount: 1 }]);

      it('targets the dying player; cancelled, it does not heal and the round asks the same player, then the next', () => {
        const s = k.respond(dying({ 'seat-c:hand': [card('p1', 'peach', 'heart'), card('p2', 'peach', 'heart')], 'seat-d:hand': [card('p3', 'peach', 'heart')] }), 'p1');
        expectAsked(s, 'seat-c', 'peach');
        expect(hp(k.decline(s), 'seat-c')).toBe(1);
        const done = k.use(s);
        expect(hp(done, 'seat-c')).toBe(0);
        expect(ids(done, 'discardPile')).toEqual(['p1', 'i1']);
        expect(done.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c', reason: { kind: 'dying', seatId: 'seat-c' } });
        // The second Peach is not offered: no Illusion is left.
        expect(hp(k.respond(done, 'p2'), 'seat-c')).toBe(1);
        const next = k.pass(done);
        expect(next.pendingResponse).toMatchObject({ respondingSeatId: 'seat-d', reason: { kind: 'dying', seatId: 'seat-c' } });
        expect(k.pass(next).seats[2].eliminated).toBe(true);
      });

      it('from another player, and a Wine on oneself', () => {
        const other = k.respond(k.pass(dying({ 'seat-d:hand': [card('p3', 'peach', 'heart')] })), 'p3');
        expectAsked(other, 'seat-c', 'peach');
        expect(k.use(other).seats[2].eliminated).toBe(true);
        const wine = k.respond(dying({ 'seat-c:hand': [card('w', 'wine', 'spade')] }), 'w');
        expectAsked(wine, 'seat-c', 'wine');
        expect(hp(k.decline(wine), 'seat-c')).toBe(1);
        expect(hp(k.use(wine), 'seat-c')).toBe(0);
      });

      it('a foe who dies is not his to guard', () => {
        const s = k.run(at({ 'seat-d:hand': [card('p', 'peach', 'heart')] }, { hp: { 'seat-d': 1 } }), [{ kind: 'LoseHpEffect', seatId: 'seat-d', amount: 1 }]);
        expect(askedAbout(k.respond(s, 'p'))).toBeNull();
      });
    });
  });

  describe('while he is face down', () => {
    const hidden = () => h.play(faceDown(at({ 'seat-b:hand': [card('du', 'duel', 'spade')] })), 'du', 'seat-c');

    it('cancelling reveals him', () => {
      const s = hidden();
      expect(s.pendingChoice!.options[0].shows).toEqual({ kind: 'use', reveals: 'main' });
      const done = h.use(s);
      expect(done.seats[0].generals!.main.revealed).toBe(true);
      expect(done.seats[0].generals!.deputy!.revealed).toBe(false);
      expect(illusions(done)).toEqual([]);
      expect(done.pendingResponse).toBeNull();
    });

    it('revealed as an Ambitionist, he spends no Illusion and the card goes on', () => {
      const done = h.use(seated(hidden(), 'seat-a', { allegiance: 'ambitionist' }));
      expect(illusions(done)).toEqual(['i1']);
      expect(done.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c', allowedCardIds: ['sha'] });
    });

    it('nobody else reads the skill or the General, asked or after Don’t', () => {
      const sha = h.play(faceDown(at({ 'seat-b:hand': [card('s', 'sha')] })), 's', 'seat-a');
      for (const s of [hidden(), h.decline(hidden()), sha, h.decline(sha)]) {
        for (const viewer of ['seat-b', 'seat-c', 'seat-d']) expect(JSON.stringify(redactStateForSeat(s, viewer))).not.toMatch(/thousand-illusions|yu-ji/);
      }
    });
  });
});

describe('Kingdom Wars Empress He', () => {
  const HE = 'kingdomWars:empress-he';
  const wineId = 'kingdomWars:poisoned-wine';
  const revoltId = 'kingdomWars:palace-revolt';
  type Cards = Record<string, ReturnType<typeof card>[]>;
  const k = harness(kwMode);
  const seated = (s: GameState, seatId: string, over: Partial<GameState['seats'][number]>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });
  const faceDown = (s: GameState, seatId = 'seat-a'): GameState => {
    const g = s.seats.find((x) => x.id === seatId)!.generals!;
    return seated(s, seatId, { generals: { main: { ...g.main, revealed: false }, deputy: { ...g.deputy!, revealed: false } } });
  };
  const pile = Array.from({ length: 30 }, (_, i) => card(`d${i + 1}`, 'shan', 'heart', 2));
  // seat-a is Empress He (Qun, 3 HP); seat-b's turn, about to enter the Play Phase.
  const at = (cards: Cards = {}, o: TableOptions = {}) =>
    table({ 'seat-a:hand': [card('h1', 'shan', 'heart'), card('h2', 'sha', 'club')], drawPile: pile, ...cards }, {
      owner: 'seat-b', phase: 'Draw', generals: { 'seat-a': [HE, 'filler-jia-xu'] }, kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Shu', 'seat-c': 'Wei', 'seat-d': 'Wu' }, ...o,
    });
  const eliminated = (s: GameState, seatId: string) => s.seats.find((x) => x.id === seatId)!.eliminated;
  const plays = (s: GameState) => s.log.filter((e) => e.kind === 'CardPlayedEvent');
  const outcomes = (s: GameState) => abilityLog(s).map((e) => [e.abilityId, e.outcome]);

  it('is one General of 3 HP with two skills, in both slots, with no Synergistic Partner', () => {
    const record = kingdomWarsGeneralRecords().find((g) => g.id === 'empress-he')!;
    expect(record).toMatchObject({ maxHp: 3, gender: 'female', force: 'qun', pack: 'formation', synergisticPartners: [] });
    expect(readyKingdomWarsSkills(record).map((s) => s.id)).toEqual([wineId, revoltId]);
    for (const generals of [[HE, 'filler-jia-xu'], ['filler-jia-xu', HE]] as [string, string][]) {
      expect(skillsInPlay(at({}, { generals: { 'seat-a': generals } }), 'seat-a', registry).map((x) => x.skill.id)).toEqual([wineId, revoltId]);
    }
  });

  describe('Poisoned Wine', () => {
    const begun = (cards: Cards = {}, o: TableOptions = {}) => h.settle(at(cards, o));
    const poisoned = (s: GameState, cardId = 'h1') => h.select(h.use(s), cardId);

    it('as another player’s Play Phase starts, a hand card makes them use Wine, then she deals them 1 damage', () => {
      const s = begun({ 'seat-a:equip': [card('w', 'axe', 'diamond', 5)] });
      expect(s.phase).toBe('Play');
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'use', reason: { abilityId: wineId, targetSeatId: 'seat-b' } });
      const pick = h.use(s);
      expect(pick.pendingSelection).toMatchObject({ seatId: 'seat-a', eligibleIds: ['h1', 'h2'], min: 1, max: 1 });
      const done = h.select(pick, 'h1');
      expect(handIds(done, 'seat-a')).toEqual(['h2']);
      expect(ids(done, 'discardPile')).toEqual(['h1']);
      expect(plays(done)).toMatchObject([{ seatId: 'seat-b', card: { as: 'wine', physical: [] }, targets: [] }]);
      expect(hp(done, 'seat-b')).toBe(3);
      expect(done.log.find((e) => e.kind === 'DamageDealtEvent')).toMatchObject({ damage: { source: { seatId: 'seat-a' }, target: { seatId: 'seat-b' }, amount: 1, nature: 'normal' } });
      expect(done.log.findIndex((e) => e.kind === 'CardPlayedEvent')).toBeLessThan(done.log.findIndex((e) => e.kind === 'DamageDealtEvent'));
      expect(getActiveSeatId(done)).toBe('seat-b');
    });

    it('Don’t, and cancelling the pick, do nothing', () => {
      for (const s of [h.decline(begun()), h.cancel(h.use(begun()))]) {
        expect(handIds(s, 'seat-a')).toEqual(['h1', 'h2']);
        expect(plays(s)).toEqual([]);
        expect(hp(s, 'seat-b')).toBe(4);
        expect(s.pendingChoice).toBeUndefined();
      }
    });

    it('is not asked with no hand card, nor in her own Play Phase', () => {
      expect(askedAbout(begun({ 'seat-a:hand': [], 'seat-a:equip': [card('w', 'axe', 'diamond', 5)] }))).toBeNull();
      expect(askedAbout(begun({}, { owner: 'seat-a' }))).toBeNull();
    });

    it('their next Sha deals 2, the one after it 1', () => {
      const s = poisoned(begun({ 'seat-b:hand': [card('s1', 'sha'), card('s2', 'sha')], 'seat-b:equip': [card('x', 'crossbow', 'club', 1)] }));
      const hit = h.pass(h.play(s, 's1', 'seat-c'));
      expect(hp(hit, 'seat-c')).toBe(2);
      expect(hp(h.pass(h.play(hit, 's2', 'seat-c')), 'seat-c')).toBe(1);
    });

    it('it is their one Wine of the turn', () => {
      const s = begun({ 'seat-b:hand': [card('w1', 'wine', 'spade')] });
      const drinks = (x: GameState) => h.legal(x, 'seat-b').some((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 'w1');
      expect(drinks(h.decline(s))).toBe(true);
      expect(drinks(poisoned(s))).toBe(false);
    });

    it('who has used their Wine already, or may use no Basic card, still takes the Wine and the damage', () => {
      const start = at();
      const drunk = poisoned(h.settle({ ...start, turn: { ...start.turn, cardPlays: { wine: 1 } } }));
      expect(plays(drunk)).toHaveLength(1);
      expect(drunk.turn.flags).toMatchObject({ wine: true });
      expect(hp(drunk, 'seat-b')).toBe(3);
      // Gao Shun may not use Wine as Wine.
      const barred = poisoned(begun({}, { generals: { 'seat-a': [HE, 'filler-jia-xu'], 'seat-b': ['gao-shun', 'filler-dong-zhuo'] } }));
      expect(plays(barred)).toMatchObject([{ seatId: 'seat-b', card: { as: 'wine' } }]);
      expect(barred.turn.flags).toMatchObject({ wine: true });
      expect(hp(barred, 'seat-b')).toBe(3);
    });

    it('a Play Phase skipped by Capture asks nothing', () => {
      const s = h.settle(at({ 'seat-b:hand': [] }, { flags: { skipPlay: true } }));
      expect(s.log).toContainEqual({ kind: 'PhaseSkippedEvent', seatId: 'seat-b', phase: 'Play' });
      expect(s.log.some((e) => e.kind === 'ChoiceMadeEvent')).toBe(false);
      // The next ask is about the player after them.
      expect(s.pendingChoice!.reason).toMatchObject({ abilityId: wineId, targetSeatId: 'seat-c' });
    });

    it('a player who may skip the Play Phase as it begins decides first, and a skipped one asks nothing', () => {
      const s = begun({}, { generals: { 'seat-a': [HE, 'filler-jia-xu'], 'seat-b': ['kingdomWars:liu-shan', 'filler-dong-zhuo'] } });
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-b', reason: { abilityId: 'decentralization' } });
      expect(h.decline(s).pendingChoice).toMatchObject({ seatId: 'seat-a', reason: { abilityId: wineId, targetSeatId: 'seat-b' } });
      const skipped = h.use(s);
      expect(skipped.phase).not.toBe('Play');
      expect(skipped.pendingChoice?.reason).not.toMatchObject({ abilityId: wineId, targetSeatId: 'seat-b' });
      expect(outcomes(skipped)).not.toContainEqual([wineId, 'used']);
    });

    it('hidden behind that decision, she stays unread', () => {
      const s = h.settle(faceDown(at({}, { generals: { 'seat-a': [HE, 'filler-jia-xu'], 'seat-b': ['kingdomWars:liu-shan', 'filler-dong-zhuo'] } })));
      expect(askedAbout(s)).toBe('decentralization');
      for (const viewer of ['seat-b', 'seat-c', 'seat-d']) expect(JSON.stringify(redactStateForSeat(s, viewer))).not.toMatch(/poisoned-wine|palace-revolt|empress-he/);
    });

    it('losing the last hand card in a competition as the phase begins leaves nothing to ask', () => {
      let s = begun({ 'seat-a:hand': [card('h1', 'shan', 'heart', 2)], 'seat-b:hand': [card('b1', 'shan', 'heart', 1)] }, { generals: { 'seat-a': [HE, 'filler-jia-xu'], 'seat-b': ['kingdomWars:ji-ling', 'filler-dong-zhuo'] } });
      expect(askedAbout(s)).toBe('kingdomWars:double-edged');
      s = h.select(h.use(s), 'seat-a');
      while (s.pendingSelection) s = h.select(s, s.pendingSelection.eligibleIds[0]);
      expect(handIds(s, 'seat-a')).toEqual([]);
      expect(askedAbout(s)).toBeNull();
    });

    it('with no hand card nothing of hers waits behind the skills of the phase’s owner', () => {
      const withLiuShan = (cards: Cards) => begun(cards, { generals: { 'seat-a': [HE, 'filler-jia-xu'], 'seat-b': ['kingdomWars:liu-shan', 'filler-dong-zhuo'] } });
      const waits = (s: GameState) => JSON.stringify(s.resolutionQueue ?? []).includes(wineId);
      expect(waits(withLiuShan({}))).toBe(true);
      expect(askedAbout(withLiuShan({ 'seat-a:hand': [] }))).toBe('decentralization');
      expect(waits(withLiuShan({ 'seat-a:hand': [] }))).toBe(false);
    });

    it('a General who has lost her skills poisons nobody, asked or picking already', () => {
      const silenced = (s: GameState) => seated(s, 'seat-a', { silencedSlots: ['main'] });
      const asked = h.use(silenced(begun()));
      expect(asked.pendingSelection ?? null).toBeNull();
      const picked = h.select(silenced(h.use(begun())), 'h1');
      for (const s of [asked, picked]) {
        expect(handIds(s, 'seat-a')).toEqual(['h1', 'h2']);
        expect(plays(s)).toEqual([]);
        expect(hp(s, 'seat-b')).toBe(4);
      }
      // The other slot's skills are not hers.
      expect(hp(poisoned(seated(begun(), 'seat-a', { silencedSlots: ['deputy'] })), 'seat-b')).toBe(3);
    });

    describe('when it brings them to 0 HP', () => {
      const low = (cards: Cards = {}) => k.select(k.use(k.settle(at(cards, { hp: { 'seat-b': 1 } }))), 'h1');

      it('they may save themselves with a Wine, and the turn goes on', () => {
        const s = low({ 'seat-b:hand': [card('w1', 'wine', 'spade')] });
        expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b', reason: { kind: 'dying', seatId: 'seat-b' } });
        const saved = k.respond(s, 'w1');
        expect(hp(saved, 'seat-b')).toBe(1);
        expect([saved.phase, getActiveSeatId(saved)]).toEqual(['Play', 'seat-b']);
      });

      it('unsaved, she is the killer, the rest of the turn is lost, and Palace Revolt follows', () => {
        const s = k.pass(low());
        expect(s.log.find((e) => e.kind === 'SeatEliminatedEvent')).toEqual({ kind: 'SeatEliminatedEvent', seatId: 'seat-b', killerSeatId: 'seat-a' });
        expect(s.log.some((e) => e.kind === 'PhaseChangedEvent' && e.phase === 'Discard')).toBe(false);
        expect(s.turn.ownerSeatId).toBe('seat-c');
        expect(askedAbout(s)).toBe(revoltId);
      });
    });

    describe('with Yu Ji', () => {
      const withYuJi = (cards: Cards = {}) =>
        begun({ 'seat-c:stash': [card('i1', 'shan', 'heart')], ...cards }, {
          generals: { 'seat-a': [HE, 'filler-jia-xu'], 'seat-c': ['kingdomWars:yu-ji', 'filler-dong-zhuo'] }, kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Wei', 'seat-c': 'Wei', 'seat-d': 'Wu' },
        });

      it('an Illusion cancels the Wine, and the damage still lands', () => {
        const s = poisoned(withYuJi());
        expect(s.pendingChoice).toMatchObject({ seatId: 'seat-c', reason: { abilityId: 'kingdomWars:thousand-illusions', targetSeatId: 'seat-b', cardId: 'wine' } });
        expect(hp(s, 'seat-b')).toBe(4);
        const cancelled = h.use(s);
        expect(ids(cancelled, 'seat-c:stash')).toEqual([]);
        expect(cancelled.turn.flags?.['wine']).toBeUndefined();
        expect(hp(cancelled, 'seat-b')).toBe(3);
        const kept = h.decline(s);
        expect(kept.turn.flags).toMatchObject({ wine: true });
        expect(hp(kept, 'seat-b')).toBe(3);
      });

      it('he is not asked for a player of another Kingdom', () => {
        const s = h.settle(at({ 'seat-c:stash': [card('i1', 'shan', 'heart')] }, { generals: { 'seat-a': [HE, 'filler-jia-xu'], 'seat-c': ['kingdomWars:yu-ji', 'filler-dong-zhuo'] } }));
        const done = poisoned(s);
        expect(done.pendingChoice).toBeUndefined();
        expect(hp(done, 'seat-b')).toBe(3);
      });
    });

    it('hidden, using it reveals her, as an Ambitionist too; the others read nothing of it before', () => {
      const s = h.settle(faceDown(at()));
      expect(s.pendingChoice!.options[0].shows).toEqual({ kind: 'use', reveals: 'main' });
      for (const x of [s, h.decline(s)]) {
        for (const viewer of ['seat-b', 'seat-c', 'seat-d']) expect(JSON.stringify(redactStateForSeat(x, viewer))).not.toMatch(/poisoned-wine|palace-revolt|empress-he/);
      }
      for (const x of [s, seated(s, 'seat-a', { allegiance: 'ambitionist' })]) {
        const done = poisoned(x);
        expect(done.seats[0].generals!.main.revealed).toBe(true);
        expect(done.seats[0].generals!.deputy!.revealed).toBe(false);
        expect(hp(done, 'seat-b')).toBe(3);
      }
    });
  });

  describe('Palace Revolt', () => {
    const blow = (target: string, source: string | null = 'seat-a') => ({ kind: 'DamageEffect' as const, damage: { source: source ? { kind: 'seat' as const, seatId: source } : null, target: { kind: 'seat' as const, seatId: target }, amount: 9, nature: 'normal' as const, cause: {} } });
    // Nobody is saved.
    const unsaved = (s: GameState): GameState => (s.pendingResponse ? unsaved(k.pass(s)) : s);
    // Without her other skill, asked once she holds cards (a kill has its own reward).
    const calm = (s: GameState): GameState => (askedAbout(s) === wineId ? calm(k.decline(s)) : s);
    // `queue` in the Play Phase of the turn, then the turn ends.
    const ended = (s: GameState, ...queue: QueueItem[]): GameState => {
      const played = calm(unsaved(k.run(calm(s), queue)));
      return played.phase === 'Play' && !played.pendingChoice ? k.act(played, { kind: 'EndPhaseAction', seatId: played.turn.ownerSeatId }) : played;
    };
    const turnOf = (owner: string, o: TableOptions = {}, cards: Cards = {}) => at({ 'seat-a:hand': [], ...cards }, { owner, phase: 'Play', seats: 5, ...o });
    const drawn = (s: GameState) => s.log.filter((e) => e.kind === 'CardsDrawnEvent' && e.seatId === 'seat-a').map((e) => (e as { cardInstanceIds: string[] }).cardInstanceIds.length);
    // A kill has a reward of its own in Guozhan; this counts the draws after the turn's end.
    const drawsAfter = (before: GameState, after: GameState) => drawn(after).slice(drawn(before).length);

    it('after another player’s turn in which she killed, before anything of the next turn, she may draw 3', () => {
      const s = ended(turnOf('seat-b'), blow('seat-c'));
      expect(eliminated(s, 'seat-c')).toBe(true);
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'use', reason: { abilityId: revoltId } });
      expect(s.turn.ownerSeatId).toBe('seat-d');
      expect(ids(s, 'seat-d:hand')).toEqual([]);
      expect(drawsAfter(s, k.use(s))).toEqual([3]);
      expect(outcomes(k.use(s))).toEqual([[revoltId, 'used']]);
      expect(drawsAfter(s, k.decline(s))).toEqual([]);
    });

    it('after her own turn too; two kills draw 3 once', () => {
      const s = ended(turnOf('seat-a'), blow('seat-c'), blow('seat-d'));
      expect(askedAbout(s)).toBe(revoltId);
      const done = k.use(s);
      expect(drawsAfter(s, done)).toEqual([3]);
      expect(askedAbout(done)).not.toBe(revoltId);
    });

    it('not after a turn in which somebody else killed, or a death nobody caused, or no death', () => {
      expect(askedAbout(ended(turnOf('seat-b'), blow('seat-c', 'seat-b')))).toBeNull();
      expect(askedAbout(ended(turnOf('seat-b'), blow('seat-c', null)))).toBeNull();
      expect(askedAbout(ended(turnOf('seat-b')))).toBeNull();
    });

    it('a kill counts for its own turn only', () => {
      const next = k.decline(ended(turnOf('seat-b'), blow('seat-c')));
      expect(next.turn.ownerSeatId).toBe('seat-d');
      const later = calm(ended(next));
      expect([later.turn.ownerSeatId, askedAbout(later)]).toEqual(['seat-e', null]);
    });

    it('counts a kill in the first turn of the game, and one as the turn ends', () => {
      const atEnd = unsaved(k.run(turnOf('seat-b', { phase: 'End' }), [blow('seat-c')]));
      expect([atEnd.turn.turnNumber, askedAbout(atEnd)]).toEqual([2, revoltId]);
    });

    it('a kill in an extra turn counts for that turn, not for the one before or after', () => {
      const s = turnOf('seat-b');
      const extra = ended({ ...s, turn: { ...s.turn, extraTurnStack: ['seat-d'] } });
      expect([extra.turn.ownerSeatId, askedAbout(extra)]).toEqual(['seat-d', null]);
      const after = ended(extra, blow('seat-c'));
      expect(askedAbout(after)).toBe(revoltId);
      const later = calm(ended(k.use(after)));
      expect([later.turn.turnNumber, askedAbout(later)]).toEqual([4, null]);
    });

    it('a turn whose owner she killed counts', () => {
      const s = ended(turnOf('seat-b'), blow('seat-b'));
      expect(eliminated(s, 'seat-b')).toBe(true);
      expect([s.turn.ownerSeatId, askedAbout(s)]).toEqual(['seat-c', revoltId]);
    });

    it('a player lying face down, whose turn is passed over, does not hide the kill or repeat it', () => {
      const s = ended(seated(turnOf('seat-b'), 'seat-c', { faceDown: true }), blow('seat-e'));
      expect(s.turn.ownerSeatId).toBe('seat-d');
      expect(askedAbout(s)).toBe(revoltId);
      expect(askedAbout(calm(k.use(s)))).toBeNull();
    });

    it('she died in that turn: nothing', () => {
      const s = ended(turnOf('seat-b'), blow('seat-c'), blow('seat-a', 'seat-b'));
      expect(eliminated(s, 'seat-a')).toBe(true);
      expect(askedAbout(s)).toBeNull();
      expect(outcomes(s)).toEqual([]);
    });

    it('comes before the judgment of the next player’s turn', () => {
      const s = ended(turnOf('seat-b', {}, { 'seat-d:judgment': [card('l', 'lightning', 'spade', 1)] }), blow('seat-c'));
      expect([s.turn.ownerSeatId, askedAbout(s)]).toEqual(['seat-d', revoltId]);
      expect(ids(s, 'seat-d:judgment')).toEqual(['l']);
      expect(s.log.some((e) => e.kind === 'PhaseChangedEvent' && e.phase === 'Judgment')).toBe(false);
    });

    it('nothing is asked once the kill has ended the game', () => {
      const over = harness({ ...kwMode, checkWinCondition: (s) => (s.seats.some((x) => x.eliminated) ? { winners: [{ seatId: 'seat-a' }], reason: 'over' } : null) as never });
      let s = over.run(turnOf('seat-b'), [blow('seat-c')]);
      while (s.pendingResponse) s = over.pass(s);
      expect(s.result).toBeTruthy();
      expect(askedAbout(s)).toBeNull();
    });

    it('a kill made while hidden counts; using it reveals her, and the others read nothing of it before', () => {
      const s = ended(faceDown(turnOf('seat-b')), blow('seat-c'));
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', reason: { abilityId: revoltId } });
      expect(s.pendingChoice!.options[0].shows).toEqual({ kind: 'use', reveals: 'main' });
      for (const x of [s, k.decline(s)]) {
        for (const viewer of ['seat-b', 'seat-d', 'seat-e']) expect(JSON.stringify(redactStateForSeat(x, viewer))).not.toMatch(/poisoned-wine|palace-revolt|empress-he/);
      }
      const done = k.use(s);
      expect(done.seats[0].generals!.main.revealed).toBe(true);
      expect(drawsAfter(s, done)).toEqual([3]);
    });

    describe('when the next player is a person with a hidden General', () => {
      const people = (s: GameState): GameState => ({ ...s, players: s.seats.map((x) => ({ id: `p-${x.id}`, seatId: x.id, kind: 'human' as const, name: x.id })) });

      it('is asked before they choose what to reveal', () => {
        const s = ended(people(faceDown(turnOf('seat-b'), 'seat-d')), blow('seat-c'));
        expect(askedAbout(s)).toBe(revoltId);
        expect(k.legal(s, 'seat-d')).toEqual([]);
        const done = k.use(s);
        expect(handIds(done, 'seat-a').length).toBeGreaterThanOrEqual(3);
        expect(k.legal(done, 'seat-d')).toEqual([{ kind: 'ConfirmRevealsAction', seatId: 'seat-d', slots: [] }]);
      });

      it('her own turn begins at once when it revealed her last hidden General', () => {
        const start = people(turnOf('seat-e'));
        const g = start.seats[0].generals!;
        const s = ended(seated(start, 'seat-a', { generals: { main: { ...g.main, revealed: false }, deputy: g.deputy } }), blow('seat-c'));
        expect([s.turn.ownerSeatId, askedAbout(s)]).toEqual(['seat-a', revoltId]);
        expect(k.legal(k.decline(s), 'seat-a')).toEqual([{ kind: 'ConfirmRevealsAction', seatId: 'seat-a', slots: [] }]);
        const done = k.use(s);
        expect(done.turn.startWindow).toBeUndefined();
        expect(done.phase).toBe('Play');
        expect(drawsAfter(s, done)).toEqual([3, 2]);
      });
    });
  });
});

// Stand-in Deputies: one is asked something as he is revealed, one draws a card at once, and one must lose 1 HP for a card taken from him.
registry.generals.set('t-greeter', {
  id: 't-greeter', kingdom: 'Qun', maxHp: 4, gender: 'female',
  skills: [{ id: 't-greets', triggers: [on<GeneralRevealedEvent>('after:GeneralRevealedEvent', { condition: (_s, e, owner) => e.seatId === owner.seatId && e.slot === owner.slot, effect: (_s, _e, owner) => [ask(owner, [{ kind: 'DrawCardsEffect', seatId: owner.seatId, count: 1 }])] })] }],
});
registry.generals.set('t-brittle', {
  id: 't-brittle', kingdom: 'Shu', maxHp: 4, gender: 'male',
  skills: [{ id: 't-brittle', compulsory: true, triggers: [on<CardMovedEvent>('after:CardMovedEvent', {
    condition: (_s, e, owner) => e.fromZoneId.startsWith(`${owner.seatId}:`) && e.toZoneId === 'seat-a:hand',
    effect: (_s, _e, owner) => [{ kind: 'LoseHpEffect', seatId: owner.seatId, amount: 1, abilityId: 't-brittle' }],
  })] }],
});

describe('Kingdom Wars Dong Zhuo', () => {
  const DONG = 'kingdomWars:dong-zhuo';
  const extortion = 'kingdomWars:extortion';
  const brutality = 'kingdomWars:brutality';
  const collapse = 'kingdomWars:collapse';
  const FILLER = 'filler-meng-huo';
  type Cards = Record<string, ReturnType<typeof card>[]>;
  const k = harness(kwMode);
  const pile = Array.from({ length: 12 }, (_, i) => card(`d${i}`, 'shan', 'diamond', 2));
  const bow = (id: string) => card(id, 'crossbow', 'diamond', 1);
  const seated = (s: GameState, seatId: string, over: Partial<Seat>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });
  const dong = (cards: Cards = {}, o: TableOptions = {}) =>
    table({ drawPile: pile, ...cards }, { ...o, generals: { 'seat-a': [DONG, FILLER], ...o.generals }, kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Wu', ...o.kingdoms } });
  const shown = (s: GameState, main: boolean, deputy: boolean): GameState => {
    const g = s.seats[0].generals!;
    return seated(s, 'seat-a', { generals: { main: { ...g.main, revealed: main }, deputy: { ...g.deputy!, revealed: deputy } } });
  };
  const me = (s: GameState) => s.seats[0];
  const life = (s: GameState) => [me(s).combinedHp, me(s).maxCombinedHp];
  const sent = (s: GameState, viewer: string) => JSON.parse(JSON.stringify([redactStateForSeat(s, viewer), redactEventsForSeat(s, s.log, viewer)]));

  it('is a Qun General of 4 HP, nobody’s partner, with Brutality only as Main General', () => {
    expect(registry.generals.get(DONG)).toMatchObject({ kingdom: 'Qun', maxHp: 4, gender: 'male', pack: 'momentum' });
    expect(registry.generals.get(DONG)!.skills.map((x) => [x.id, x.slotOnly, x.halfHpCost, x.compulsory])).toEqual([[extortion, undefined, undefined, undefined], [brutality, 'main', undefined, true]]);
    const inPlay = (pair: [string, string]) => skillsInPlay(dong({}, { generals: { 'seat-a': pair } }), 'seat-a', registry).map((x) => x.skill.id);
    expect([inPlay([DONG, FILLER]), inPlay([FILLER, DONG])]).toEqual([[extortion, brutality], [extortion]]);
  });

  describe('Extortion', () => {
    const drawing = (cards: Cards = {}, o: TableOptions = {}, change: (s: GameState) => GameState = (s) => s) =>
      k.run(change(dong(cards, { phase: 'Draw', ...o })), [{ kind: 'DrawPhaseEffect', seatId: 'seat-a', count: 2 }]);
    const theirs = { 'seat-b:hand': [card('b1', 'sha'), card('b2', 'shan')], 'seat-b:equip': [bow('b3')], 'seat-b:judgment': [card('b4', 'capture')], 'seat-c:hand': [card('c1', 'peach')], 'seat-d:judgment': [card('e1', 'lightning')] };
    const drew = (s: GameState) => s.log.some((e) => e.kind === 'CardsDrawnEvent');

    it('instead of drawing he takes 1 card from everyone else in turn order: unseen from the hand, worn, or in the Judgment slot', () => {
      let s = k.use(drawing(theirs));
      expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'take', reason: { abilityId: extortion, targetSeatId: 'seat-b' } });
      expect(s.pendingChoice!.options.map((o) => o.shows)).toEqual([{ kind: 'hidden-hand', seatId: 'seat-b', count: 2 }, { kind: 'card', card: bow('b3') }, { kind: 'card', card: card('b4', 'capture') }]);
      s = k.choose(s, 'b4');
      // Seat-c has nothing but an unseen hand: no question.
      expect(handIds(s, 'seat-a')).toEqual(['b4', 'c1']);
      expect(s.pendingChoice).toMatchObject({ reason: { targetSeatId: 'seat-d' }, options: [{ id: 'e1' }] });
      s = k.choose(s, 'e1');
      expect(handIds(s, 'seat-a')).toEqual(['b4', 'c1', 'e1']);
      expect([drew(s), askedAbout(s)]).toEqual([false, null]);
      expect(abilityLog(s)).toMatchObject([{ abilityId: extortion, outcome: 'used' }]);
    });

    it('Don’t draws as usual', () => {
      const s = k.decline(drawing(theirs));
      expect(handIds(s, 'seat-a')).toEqual(['d0', 'd1']);
      expect([askedAbout(s), abilityLog(s)]).toEqual([null, []]);
    });

    it('is asked only at 1 HP or with no hand cards, and only while somebody holds a card', () => {
      const hand = { 'seat-a:hand': [card('a1', 'shan')] };
      expect(askedAbout(drawing({ ...theirs, ...hand }))).toBeNull();
      expect(askedAbout(drawing({ ...theirs, ...hand }, { hp: { 'seat-a': 2 } }))).toBeNull();
      expect(askedAbout(drawing({ ...theirs, ...hand }, { hp: { 'seat-a': 1 } }))).toBe(extortion);
      // His own worn cards are no hand cards, and nobody else's.
      expect(askedAbout(drawing({ ...theirs, 'seat-a:equip': [bow('a2')] }))).toBe(extortion);
      expect(askedAbout(drawing({ 'seat-a:equip': [bow('a2')] }))).toBeNull();
      expect(askedAbout(drawing({ 'seat-b:hand': [card('b1', 'sha')] }, {}, (s) => seated(s, 'seat-b', { eliminated: true })))).toBeNull();
      expect(askedAbout(k.run(dong(theirs, { owner: 'seat-b', phase: 'Draw' }), [{ kind: 'DrawPhaseEffect', seatId: 'seat-b', count: 2 }]))).toBeNull();
    });

    it('takes from allies too, skips a player without cards, and works as Deputy General', () => {
      const s = k.use(drawing({ 'seat-b:equip': [bow('b1')], 'seat-d:equip': [bow('e1')] }, { kingdoms: { 'seat-b': 'Qun' }, generals: { 'seat-a': [FILLER, DONG] } }));
      expect(s.pendingChoice).toMatchObject({ reason: { targetSeatId: 'seat-b' }, options: [{ id: 'b1' }] });
      const next = k.choose(s, 'b1');
      expect(next.pendingChoice).toMatchObject({ reason: { targetSeatId: 'seat-d' } });
      expect(handIds(k.choose(next, 'e1'), 'seat-a')).toEqual(['b1', 'e1']);
    });

    it('one who dies on losing a card, or before their turn, stops nothing', () => {
      const cards = { 'seat-b:equip': [bow('b1')], 'seat-c:equip': [bow('c1')], 'seat-d:equip': [bow('e1')] };
      let s = k.choose(k.use(drawing(cards, { hp: { 'seat-b': 1 }, generals: { 'seat-b': ['t-brittle', FILLER] } })), 'b1');
      for (let i = 0; i < 4 && s.pendingResponse; i++) s = k.pass(s);
      expect(s.seats[1].eliminated).toBe(true);
      expect(s.pendingChoice).toMatchObject({ reason: { abilityId: extortion, targetSeatId: 'seat-c' } });
      const gone = k.choose(seated(k.use(drawing(cards)), 'seat-c', { eliminated: true }), 'b1');
      expect(gone.pendingChoice).toMatchObject({ reason: { targetSeatId: 'seat-d' } });
    });

    it('face down, the ask reveals him alone; if the reveal takes his reason away, he draws after all', () => {
      const asked = drawing(theirs, {}, (s) => shown(s, false, false));
      expect(askedAbout(asked)).toBe(extortion);
      for (const s of [asked, k.decline(asked)]) {
        for (const viewer of ['seat-b', 'seat-c', 'seat-d']) expect(JSON.stringify(sent(s, viewer))).not.toMatch(/extortion|kingdomWars:dong-zhuo/);
      }
      const used = k.use(asked);
      expect(me(used).generals).toMatchObject({ main: { revealed: true }, deputy: { revealed: false } });
      expect(used.pendingChoice).toMatchObject({ reason: { targetSeatId: 'seat-b' } });
      // The reveal gave him a hand card, and he has more than 1 HP.
      const { effects } = asked.pendingChoice!.options.find((o) => o.id === 'use')!;
      const late = k.run(dong({ ...theirs, 'seat-a:hand': [card('a1', 'shan')] }, { phase: 'Draw' }), effects);
      expect([askedAbout(late), handIds(late, 'seat-a')]).toEqual([null, ['a1', 'd0', 'd1']]);
    });

    it('nobody learns a hand card he takes, in any step', () => {
      const steps = (other: boolean) => {
        const face = (id: string) => (other ? card(id, 'duel', 'spade', 1) : card(id, 'peach', 'heart'));
        const first = k.use(drawing({ 'seat-b:hand': [face('b1')], 'seat-b:equip': [bow('b2')], 'seat-c:hand': [face('c1')], 'seat-c:equip': [bow('c2')] }));
        const second = k.choose(first, 'hand');
        return [first, second, k.choose(second, 'hand')];
      };
      const others = steps(true);
      steps(false).forEach((s, i) => expect(sent(s, 'seat-d')).toEqual(sent(others[i], 'seat-d')));
      expect(JSON.stringify(sent(steps(false)[0], 'seat-a')[0].pendingChoice)).not.toMatch(/"b1"|peach/);
    });
  });

  describe('Brutality', () => {
    const endPlay = (s: GameState) => k.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
    const kinds = (s: GameState) => s.log.flatMap((e) => (e.kind === 'AbilityUsedEvent' ? [e.abilityId] : ['GeneralRevealedEvent', 'GeneralRemovedEvent', 'MaxHpGrantedEvent', 'SkillGainedEvent'].includes(e.kind) ? [e.kind] : []));

    it('as his Play Phase ends the Deputy is removed, he gains 3 max HP and 3 HP, and Collapse', () => {
      const s = endPlay(dong({}, { hp: { 'seat-a': 2 } }));
      expect(kinds(s)).toEqual([brutality, 'GeneralRemovedEvent', 'MaxHpGrantedEvent', 'SkillGainedEvent']);
      expect(s.log.find((e) => e.kind === 'GeneralRemovedEvent')).toEqual({ kind: 'GeneralRemovedEvent', seatId: 'seat-a', slot: 'deputy', generalId: FILLER, abilityId: brutality });
      expect(me(s).generals!.deputy).toMatchObject({ removed: FILLER, revealed: true });
      expect(life(s)).toEqual([5, 7]);
      expect(me(s).gainedSkills).toEqual([{ slot: 'main', skillId: collapse }]);
    });

    it('is done before the Discard Phase, so the new HP counts for his hand limit', () => {
      const s = endPlay(dong({ 'seat-a:hand': pile.slice(0, 7).map((c, i) => ({ ...c, instanceId: `a${i}` })) }));
      expect(s.phase).toBe('End');
      expect(handIds(s, 'seat-a')).toHaveLength(7);
    });

    it('a face-down Dong Zhuo is not asked, and nothing happens; nor as Deputy General', () => {
      for (const s of [endPlay(shown(dong(), false, true)), endPlay(dong({}, { generals: { 'seat-a': [FILLER, DONG] } }))]) {
        expect([askedAbout(s), kinds(s), life(s)]).toEqual([null, [], [4, 4]]);
        expect(s.turn.ownerSeatId).toBe('seat-b');
      }
    });

    it('a face-down Deputy is revealed first, and his question is answered before he goes', () => {
      const asked = endPlay(shown(dong({}, { generals: { 'seat-a': [DONG, 't-greeter'] } }), true, false));
      expect(askedAbout(asked)).toBe('t-greets');
      expect(kinds(asked)).toEqual([brutality, 'GeneralRevealedEvent']);
      expect(life(asked)).toEqual([4, 4]);
      const s = k.use(asked);
      expect(kinds(s)).toEqual([brutality, 'GeneralRevealedEvent', 'GeneralRemovedEvent', 'MaxHpGrantedEvent', 'SkillGainedEvent']);
      expect([handIds(s, 'seat-a').length, me(s).generals!.deputy!.removed, life(s)]).toEqual([1, 't-greeter', [7, 7]]);
    });

    it('while the revealed Deputy is asked something, the others see him, that a question is open, and nothing of it or of the hands', () => {
      const asked = (other: boolean) => endPlay(shown(dong({ 'seat-a:hand': [other ? card('a1', 'duel') : card('a1', 'peach', 'heart')] }, { generals: { 'seat-a': [DONG, 't-greeter'] } }), true, false));
      for (const viewer of ['seat-b', 'seat-c', 'seat-d']) {
        const [state, events] = sent(asked(false), viewer);
        expect([state, events]).toEqual(sent(asked(true), viewer));
        expect(state.seats[0].generals.deputy).toMatchObject({ generalDefinitionId: 't-greeter', revealed: true });
        expect(state.pendingChoice).toMatchObject({ seatId: 'seat-a', reason: { abilityId: 't-greets' } });
      }
    });

    it('turned face down before the gain, he still gains Collapse, and is asked to reveal for it', () => {
      const asked = shown(endPlay(shown(dong({}, { generals: { 'seat-a': [DONG, 't-greeter'] } }), true, false)), false, true);
      const s = k.use(asked);
      expect([life(s), me(s).gainedSkills]).toEqual([[7, 7], [{ slot: 'main', skillId: collapse }]]);
      expect(me(s).generals!.main.revealed).toBe(false);
      expect(s.pendingChoice).toMatchObject({ verb: 'use', reason: { abilityId: collapse }, options: [{ shows: { kind: 'use', reveals: 'main' } }, {}] });
      expect(life(k.decline(s))).toEqual([7, 7]);
    });

    it('until his Deputy is revealed, nobody else learns who he is', () => {
      const views = ['kingdomWars:zhang-jiao', 'kingdomWars:lu-bu'].map((deputy) => sent(shown(dong({}, { generals: { 'seat-a': [DONG, deputy] } }), true, false), 'seat-b'));
      expect(views[0]).toEqual(views[1]);
    });

    describe('Zhou Tai as Deputy at 0 HP', () => {
      const wounds = { 'seat-a:pile': [card('p1', 'sha', 'spade', 2), card('p2', 'sha', 'club', 5)], 'seat-a:hand': [card('pe', 'peach', 'heart')] };
      const dying = () => endPlay(dong(wounds, { hp: { 'seat-a': 0 }, generals: { 'seat-a': [DONG, 'kingdomWars:zhou-tai'] } }));

      it('loses the cards that kept him alive and is dying; saved, he gains the 3 HP', () => {
        const asked = dying();
        expect(asked.pendingResponse).toMatchObject({ respondingSeatId: 'seat-a', reason: { kind: 'dying', seatId: 'seat-a' } });
        const s = k.respond(asked, 'pe');
        expect([life(s), me(s).gainedSkills?.length]).toEqual([[4, 7], 1]);
      });

      it('not saved, he dies and gains nothing', () => {
        let s = dying();
        for (let i = 0; i < 4 && s.pendingResponse; i++) s = k.pass(s);
        expect(me(s).eliminated).toBe(true);
        expect(kinds(s)).not.toContain('MaxHpGrantedEvent');
        expect(kinds(s)).not.toContain('SkillGainedEvent');
        expect(s.turn.ownerSeatId).toBe('seat-b');
      });
    });

    it('with a Soldier for a Deputy, or none, it does nothing: it works once', () => {
      const first = endPlay(dong());
      const again = endPlay({ ...first, phase: 'Play', turn: { turnNumber: 5, ownerSeatId: 'seat-a', extraTurnStack: [] }, log: [], pendingChoice: undefined });
      expect(kinds(again)).toEqual([]);
      expect(life(again)).toEqual([7, 7]);
    });

    it('a Play Phase cut short ends too, but a skipped one does not', () => {
      expect(life(k.run(dong(), [{ kind: 'SetTurnFlagEffect', flag: endFlagOf('Play') }]))).toEqual([7, 7]);
      const captured = k.settle(dong({}, { phase: 'Draw', flags: { skipPlay: true } }));
      expect([captured.turn.ownerSeatId, life(captured)]).toEqual(['seat-b', [4, 4]]);
      const asked = k.settle(dong({}, { phase: 'Draw', generals: { 'seat-a': [DONG, 'kingdomWars:liu-shan'] } }));
      expect(askedAbout(asked)).toBe('decentralization');
      const skipped = k.use(asked);
      expect([skipped.phase, life(skipped), kinds(skipped).includes(brutality)]).toEqual(['End', [4, 4], false]);
    });
  });

  describe('Collapse', () => {
    const endPlay = (s: GameState) => k.act(s, { kind: 'EndPhaseAction', seatId: 'seat-a' });
    // He gained it in an earlier turn: his Deputy is a Soldier.
    const collapsing = (o: TableOptions = {}, over: Partial<Seat> = {}) =>
      seated(dong({}, o), 'seat-a', { generals: { main: { generalDefinitionId: DONG, revealed: true }, deputy: { generalDefinitionId: 'kingdomWars:soldier-qun-male', revealed: true, removed: FILLER } }, gainedSkills: [{ slot: 'main', skillId: collapse }], ...over });

    it('comes in the End Phase of the turn he gained it: lose 1 HP, or lower max HP by 1', () => {
      const asked = endPlay(dong());
      expect(asked).toMatchObject({ phase: 'End', pendingChoice: { seatId: 'seat-a', verb: 'pick', reason: { abilityId: collapse } } });
      expect(asked.pendingChoice!.options.map((o) => o.id)).toEqual(['lose-hp', 'reduce-max-hp']);
      const lost = k.choose(asked, 'lose-hp');
      expect([life(lost), abilityLog(lost).at(-1)]).toMatchObject([[6, 7], { abilityId: collapse, outcome: 'collapsed' }]);
      const lowered = k.choose(asked, 'reduce-max-hp');
      expect([life(lowered), abilityLog(lowered).at(-1)]).toMatchObject([[6, 6], { abilityId: collapse, outcome: 'collapsed-max' }]);
      expect(lowered.turn.ownerSeatId).toBe('seat-b');
    });

    it('does nothing when he has the least HP, alone or tied; one living player with less is enough', () => {
      const asked = (hps: Record<string, number>) => askedAbout(endPlay(collapsing({ hp: hps })));
      expect(asked({ 'seat-a': 1 })).toBeNull();
      expect(asked({ 'seat-a': 2, 'seat-b': 2 })).toBeNull();
      expect(asked({ 'seat-a': 2, 'seat-b': 1 })).toBe(collapse);
      expect(askedAbout(endPlay(seated(collapsing({ hp: { 'seat-a': 2, 'seat-b': 0 } }), 'seat-b', { eliminated: true })))).toBeNull();
    });

    it('at 1 max HP nobody can have less, but Zhou Tai kept alive at 0 can: lowering it kills him', () => {
      expect(askedAbout(endPlay(collapsing({ hp: { 'seat-a': 1, 'seat-b': 1 }, maxHp: { 'seat-a': 1 } })))).toBeNull();
      const s = endPlay(seated(collapsing({ hp: { 'seat-a': 1, 'seat-b': 0 }, maxHp: { 'seat-a': 1 } }), 'seat-b', {}));
      expect(askedAbout(s)).toBe(collapse);
      expect(me(k.choose(s, 'reduce-max-hp')).eliminated).toBe(true);
    });

    it('looks again when its turn comes: he may have the least HP by then', () => {
      const step = (s: GameState) => k.run(s, [{ kind: 'SkillStepEffect', owner: { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: collapse }, step: 'price', data: {} }]);
      expect(askedAbout(step(collapsing({ hp: { 'seat-a': 2, 'seat-b': 1 }, phase: 'End' })))).toBe(collapse);
      expect(askedAbout(step(collapsing({ hp: { 'seat-a': 1, 'seat-b': 1 }, phase: 'End' })))).toBeNull();
    });

    it('turned face down after he gained it, he is asked to reveal first; Don’t costs nothing', () => {
      const down = shown(collapsing({ hp: { 'seat-b': 1 } }), false, true);
      const asked = endPlay(down);
      expect(asked.pendingChoice).toMatchObject({ verb: 'use', reason: { abilityId: collapse }, options: [{ shows: { kind: 'use', reveals: 'main' } }, {}] });
      expect(life(k.decline(asked))).toEqual([4, 4]);
      const used = k.use(asked);
      expect(me(used).generals!.main.revealed).toBe(true);
      expect(used.pendingChoice).toMatchObject({ verb: 'pick', reason: { abilityId: collapse } });
    });

    it('asked of him face down, the others learn neither who he is nor what he is asked', () => {
      const asked = (main: string) => {
        const base = shown(collapsing({ hp: { 'seat-b': 1 } }), false, true);
        const { deputy } = me(base).generals!;
        return endPlay(seated(base, 'seat-a', { generals: { main: { generalDefinitionId: main, revealed: false }, deputy } }));
      };
      expect(askedAbout(asked(DONG))).toBe(collapse);
      for (const viewer of ['seat-b', 'seat-c', 'seat-d']) {
        const view = sent(asked(DONG), viewer);
        expect(view).toEqual(sent(asked('kingdomWars:lu-bu'), viewer));
        expect(JSON.stringify([view[0].pendingChoice, view[0].resolutionQueue ?? [], view[1]])).not.toMatch(/collapse|dong-zhuo/);
      }
    });

    it('is a skill no General prints, with a name, a text and a tag in both languages, and Identity’s stays apart', () => {
      expect([...registry.generals.values()].some((g) => g.skills.some((x) => x.id === collapse))).toBe(false);
      expect(registry.skills!.get(collapse)).toMatchObject({ id: collapse, compulsory: true });
      expect(gainedSkillDisplayData(collapse)).toEqual({ id: collapse, name: 'Collapse', traits: ['locked'], text: 'Compulsory. In your End Phase, if you do not have the lowest HP, choose: Lose 1 HP, or lower your max HP by 1.' });
      expect(gainedSkillDisplayData(collapse, 'vi')).toEqual({ id: collapse, name: 'Băng hoại', traits: ['locked'], text: 'Kỹ năng khóa. Vào giai đoạn kết thúc, nếu bạn không phải người có ít Sinh lực nhất, bạn phải chọn: mất 1 Sinh lực, hoặc giảm 1 Sinh lực tối đa.' });
      // Identity's needs more HP than everybody: 4 against 4, 4 and 1 costs nothing.
      const identity = dong({}, { generals: { 'seat-a': ['dong-zhuo', FILLER] }, hp: { 'seat-b': 1 } });
      expect(askedAbout(endPlay(identity))).toBeNull();
    });
  });
});

describe('Kingdom Wars Zhang Ren', () => {
  const REN = 'kingdomWars:zhang-ren';
  const pierce = 'kingdomWars:pierce-the-heart';
  const arrowhead = 'kingdomWars:arrowhead';
  const FILLER = 'filler-meng-huo';
  type Cards = Record<string, ReturnType<typeof card>[]>;
  const k = harness(kwMode);
  const bow = (id: string) => card(id, 'crossbow', 'diamond', 1);
  const seated = (s: GameState, seatId: string, over: Partial<Seat>): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...over } : x)) });
  const of = (s: GameState, seatId: string) => s.seats.find((x) => x.id === seatId)!;
  const faceDown = (s: GameState, seatId: string, ...slots: ('main' | 'deputy')[]): GameState => {
    const generals = { ...of(s, seatId).generals! };
    for (const slot of slots) generals[slot] = { ...generals[slot]!, revealed: false };
    return seated(s, seatId, { generals });
  };
  const soldiered = (s: GameState, seatId: string): GameState =>
    seated(s, seatId, { generals: { ...of(s, seatId).generals!, deputy: { generalDefinitionId: 'kingdomWars:soldier-wei-male', revealed: true, removed: FILLER } } });
  const sent = (s: GameState, viewer: string) => JSON.parse(JSON.stringify([redactStateForSeat(s, viewer), redactEventsForSeat(s, s.log, viewer)]));
  const outcomes = (s: GameState) => abilityLog(s).flatMap((e) => (e.kind === 'AbilityUsedEvent' ? [[e.abilityId, e.outcome, e.targetSeatId]] : []));
  const dealt = (s: GameState) => s.log.flatMap((e) => (e.kind === 'DamageDealtEvent' ? [[e.damage.target.seatId, e.damage.amount]] : []));
  const removed = (s: GameState, seatId: string) => of(s, seatId).generals!.deputy!.removed;

  it('is a Qun General of 4 HP with both skills in either slot, nobody’s partner', () => {
    expect(registry.generals.get(REN)).toMatchObject({ kingdom: 'Qun', maxHp: 4, gender: 'male', pack: 'momentum' });
    for (const pair of [[REN, FILLER], [FILLER, REN]] as [string, string][]) {
      const s = table({}, { generals: { 'seat-a': pair } });
      expect(skillsInPlay(s, 'seat-a', registry).map((x) => x.skill.id)).toEqual([pierce, arrowhead]);
      expect(of(s, 'seat-a').maxCombinedHp).toBe(4);
    }
    expect(registry.generals.get(REN)!.skills.map((x) => [x.slotOnly, x.compulsory, x.formation])).toEqual([[undefined, undefined, undefined], [undefined, undefined, 'siege']]);
  });

  describe('Pierce the Heart', () => {
    const at = (cards: Cards = {}, o: TableOptions = {}) =>
      table(
        { 'seat-a:hand': [card('s', 'sha'), card('du', 'duel', 'spade', 1)], drawPile: Array.from({ length: 8 }, (_, i) => card(`d${i}`, 'shan', 'diamond', 2)), ...cards },
        { ...o, generals: { 'seat-a': [REN, FILLER], ...o.generals }, kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Wu', ...o.kingdoms } }
      );
    const worn = { 'seat-b:equip': [bow('b1'), card('b2', 'red-hare', 'heart', 5)] };
    // The card hits: nobody answers.
    const hit = (s: GameState, id = 's', target = 'seat-b') => {
      let t = k.play(s, id, target);
      for (let i = 0; i < 12 && t.pendingResponse && t.pendingResponse.reason?.kind !== 'dying'; i++) t = k.pass(t);
      return t;
    };
    const asks = (s: GameState) => askedAbout(s) === pierce && s.pendingChoice?.verb === 'use';

    it('prevents the damage, and the target chooses: all Equipment and 1 HP, or the Deputy General', () => {
      const asked = hit(at(worn));
      expect(asked.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'use', reason: { abilityId: pierce, targetSeatId: 'seat-b' } });
      const choosing = k.use(asked);
      expect(choosing.pendingChoice).toMatchObject({ seatId: 'seat-b', verb: 'pick', reason: { abilityId: pierce, targetSeatId: 'seat-b' } });
      expect(choosing.pendingChoice!.options.map((o) => o.shows)).toEqual([{ kind: 'label', text: 'Discard All Equipment and Lose 1 HP' }, { kind: 'label', text: 'Remove the Deputy General' }]);
      const [discard, remove] = choosing.pendingChoice!.options.map((o) => k.choose(choosing, o.id));
      expect([ids(discard, 'seat-b:equip'), ids(discard, 'discardPile').filter((x) => x.startsWith('b')), hp(discard, 'seat-b'), removed(discard, 'seat-b')]).toEqual([[], ['b1', 'b2'], 3, undefined]);
      expect([ids(remove, 'seat-b:equip'), hp(remove, 'seat-b'), removed(remove, 'seat-b')]).toEqual([['b1', 'b2'], 4, 'filler-dong-zhuo']);
      expect(remove.log.find((e) => e.kind === 'GeneralRemovedEvent')).toMatchObject({ abilityId: pierce, slot: 'deputy' });
      for (const s of [discard, remove]) expect([dealt(s), outcomes(s), s.phase, askedAbout(s)]).toEqual([[], [[pierce, 'used', 'seat-b']], 'Play', null]);
      // Lost HP is no damage of his.
      expect(discard.log.find((e) => e.kind === 'HpLostEvent')).toMatchObject({ seatId: 'seat-b', amount: 1, abilityId: pierce });
    });

    it('Don’t lets the damage go on, and he is not asked again', () => {
      const s = k.decline(hit(at(worn)));
      expect([dealt(s), hp(s, 'seat-b'), askedAbout(s), outcomes(s)]).toEqual([[['seat-b', 1]], 3, null, []]);
    });

    it('with no Equipment the Deputy goes at once; cards in hand change nothing', () => {
      const s = k.use(hit(at({ 'seat-b:hand': [card('b3', 'shan')] })));
      expect([s.pendingChoice ?? null, removed(s, 'seat-b'), hp(s, 'seat-b'), handIds(s, 'seat-b')]).toEqual([null, 'filler-dong-zhuo', 4, ['b3']]);
    });

    it('when the time is up the target loses its Equipment and 1 HP', () => {
      const choosing = k.use(hit(at(worn)));
      const [action] = defaultActionsFor(choosing, k.legal(choosing, 'seat-b'), registry);
      const s = k.act(choosing, action);
      expect([hp(s, 'seat-b'), ids(s, 'seat-b:equip'), removed(s, 'seat-b')]).toEqual([3, [], undefined]);
    });

    it('prevents the whole damage, whatever its amount', () => {
      const s = k.use(hit(at(worn, { flags: { 'wine': true, 'bare-the-chest': true }, generals: { 'seat-a': [REN, 'kingdomWars:xu-chu'] } })));
      expect([dealt(s), hp(s, 'seat-b')]).toEqual([[], 4]);
    });

    it.each(['sha', 'fire-attack', 'lightning-attack', 'duel'])('works with a %s', (id) => {
      expect(asks(hit(at({ 'seat-a:hand': [card('x', id)] }), 'x'))).toBe(true);
    });

    it('works with a Duel that went back and forth, not with one he loses, nor with one used on him', () => {
      const fought = at({ 'seat-a:hand': [card('du', 'duel'), card('a1', 'sha')], 'seat-b:hand': [card('b1', 'sha')] });
      const back = k.respond(k.play(fought, 'du', 'seat-b'), 'b1');
      expect(back.pendingResponse).toMatchObject({ respondingSeatId: 'seat-a' });
      expect(asks(k.pass(k.respond(back, 'a1')))).toBe(true);
      const lost = k.pass(back);
      expect([askedAbout(lost), hp(lost, 'seat-a')]).toEqual([null, 3]);
      const theirs = k.respond(k.play(at({ 'seat-b:hand': [card('b1', 'duel')], 'seat-a:hand': [card('a1', 'sha')] }, { owner: 'seat-b' }), 'b1', 'seat-a'), 'a1');
      const s = k.pass(theirs);
      expect([askedAbout(s), hp(s, 'seat-b')]).toEqual([null, 3]);
    });

    it('is for his own card in his own Play Phase', () => {
      const sha = (o: TableOptions) => k.run(at({}, o), [{ kind: 'UseCardEffect', seatId: 'seat-a', card: { as: 'sha', colour: 'black', physical: [card('s', 'sha')] }, targets: [{ kind: 'seat', seatId: 'seat-b' }] }]);
      const through = (s: GameState) => (s.pendingResponse ? k.pass(s) : s);
      expect(asks(through(sha({})))).toBe(true);
      expect(asks(through(sha({ phase: 'End' })))).toBe(false);
      expect(asks(through(sha({ owner: 'seat-c' })))).toBe(false);
      // Another card of his, and a skill's damage.
      const barbarians = k.run(at(), [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-b' }, amount: 1, nature: 'normal', cause: { card: { as: 'barbarians', colour: 'black', physical: [card('x', 'barbarians')] } } } }]);
      expect([asks(barbarians), hp(barbarians, 'seat-b')]).toEqual([false, 3]);
      expect(asks(k.run(at(), [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-b' }, amount: 1, nature: 'normal', cause: { skillId: 't' } } }]))).toBe(false);
    });

    it('needs a target who shows another Kingdom; an Ambitionist does', () => {
      expect(asks(hit(faceDown(at(), 'seat-b', 'main', 'deputy')))).toBe(false);
      expect(asks(hit(faceDown(at(), 'seat-b', 'main')))).toBe(true);
      expect(asks(hit(at({}, { kingdoms: { 'seat-b': 'Qun' } })))).toBe(false);
      expect(asks(hit(seated(at({}, { kingdoms: { 'seat-b': 'Qun' } }), 'seat-b', { allegiance: 'ambitionist' })))).toBe(true);
      // As an Ambitionist himself he is of no Kingdom, Qun included.
      expect(asks(hit(seated(at({}, { kingdoms: { 'seat-b': 'Qun' } }), 'seat-a', { allegiance: 'ambitionist' })))).toBe(true);
    });

    it('needs a target with a Deputy General: a Soldier is none', () => {
      const s = hit(soldiered(at(worn), 'seat-b'));
      expect([askedAbout(s), hp(s, 'seat-b')]).toEqual([null, 3]);
    });

    describe('while he is face down', () => {
      const hidden = (kingdom: 'Wei' | 'Qun') => faceDown(at(worn, { kingdoms: { 'seat-b': kingdom } }), 'seat-a', 'main', 'deputy');

      it('the ask reveals him alone, then the target chooses', () => {
        const asked = hit(hidden('Wei'));
        expect(asked.pendingChoice!.options[0].shows).toEqual({ kind: 'use', reveals: 'main' });
        const s = k.use(asked);
        expect(of(s, 'seat-a').generals).toMatchObject({ main: { revealed: true }, deputy: { revealed: false } });
        expect(s.pendingChoice).toMatchObject({ seatId: 'seat-b', verb: 'pick' });
      });

      it('he is not offered it against a player of the Kingdom he would show', () => {
        const s = hit(hidden('Qun'));
        expect([askedAbout(s), hp(s, 'seat-b')]).toEqual([null, 3]);
      });

      it('but he is when that Kingdom is full, as he then shows himself an Ambitionist', () => {
        const full = ['seat-b', 'seat-c'].reduce((s, id) => seated(s, id, { kingdom: 'Qun', allegiance: 'kingdom' }), hidden('Qun'));
        const asked = hit(full);
        expect(asks(asked)).toBe(true);
        const s = k.use(asked);
        expect(of(s, 'seat-a').allegiance).toBe('ambitionist');
        expect(s.pendingChoice).toMatchObject({ seatId: 'seat-b', verb: 'pick' });
      });

      it('nobody else learns who is asked about what', () => {
        for (const s of [hit(hidden('Wei')), k.decline(hit(hidden('Wei')))]) {
          for (const viewer of ['seat-b', 'seat-c', 'seat-d']) expect(JSON.stringify(sent(s, viewer))).not.toMatch(/pierc|zhang-ren/i);
        }
      });
    });

    it('looks at the target again after the ask: with the reason gone, the damage goes on', () => {
      const asked = hit(at(worn));
      const s = k.use(soldiered(asked, 'seat-b'));
      expect([dealt(s), hp(s, 'seat-b'), ids(s, 'seat-b:equip'), outcomes(s), askedAbout(s)]).toEqual([[['seat-b', 1]], 3, ['b1', 'b2'], [], null]);
      const dead = k.use(seated(asked, 'seat-b', { eliminated: true }));
      expect([dealt(dead), askedAbout(dead)]).toEqual([[], null]);
    });

    describe('comes before every skill of the target that lowers or moves the damage', () => {
      const SKILLS = { 'kingdomWars:kong-rong': 'kingdomWars:celebrity', 'kingdomWars:xiao-qiao': 'fantasy' } as const;
      // Zhang Ren keeps a face-down General, so Celebrity applies to him.
      const tables = Object.entries(SKILLS).flatMap(([general, skill]) =>
        (['main', 'deputy'] as const).flatMap((slot) => (['seat-a', 'seat-b'] as const).flatMap((user) => ([true, false] as const).map((up) => ({ general, skill, slot, user, up }))))
      );

      it.each(tables)('$skill ($slot General, Zhang Ren at $user, face up: $up)', ({ general, skill, slot, user, up }) => {
        const target = user === 'seat-a' ? 'seat-b' : 'seat-a';
        const pair: [string, string] = slot === 'main' ? [general, FILLER] : [FILLER, general];
        const cards = { 'seat-a:hand': [], [`${user}:hand`]: [card('s', 'sha')], [`${target}:hand`]: [card('h', 'peach', 'heart')], [`${target}:equip`]: [bow('e')] };
        const base = at(cards, { owner: user, generals: { 'seat-a': [FILLER, 'filler-dong-zhuo'], [user]: [REN, FILLER], [target]: pair }, kingdoms: { [user]: 'Qun', [target]: 'Wu', 'seat-c': 'Shu', 'seat-d': 'Shu' } });
        const start = faceDown(base, user, 'deputy');
        const asked = hit(up ? start : faceDown(start, target, slot), 's', target);
        expect([asks(asked), outcomes(asked)]).toEqual([true, []]);
        // Used, the target's skill never comes.
        const used = k.use(asked);
        expect(used.pendingChoice).toMatchObject({ seatId: target, verb: 'pick', reason: { abilityId: pierce } });
        expect(outcomes(used)).toEqual([[pierce, 'used', target]]);
        // Declined, it does.
        const declined = k.decline(asked);
        if (skill === 'kingdomWars:celebrity' && up) expect([outcomes(declined), dealt(declined)]).toEqual([[[skill, 'used', user]], []]);
        else expect(declined.pendingChoice).toMatchObject({ seatId: target, verb: 'use', reason: { abilityId: skill } });
      });

      it('nothing else in the deck claims that place, and no other skill of the deck lowers or moves the damage of a Sha or Duel', () => {
        const found = [...registry.generals.values()].filter((g) => g.id.startsWith('kingdomWars:')).flatMap((g) => g.skills.flatMap((x) => (x.triggers ?? []).filter((t) => t.point === 'before:DamageEffect').map((t) => [x.id, !!t.beforeSkills] as const)));
        expect(found.filter(([, early]) => early)).toEqual([[pierce, true]]);
        // Culprit is about Barbarians, Bare the Chest raises its owner's own. A new one here needs a row in the table above.
        expect([...new Set(found.map(([id]) => id))].sort()).toEqual(['bare-the-chest', 'culprit', 'fantasy', 'kingdomWars:celebrity', pierce].sort());
      });

      it('a Kong Rong whose reveal first shows his Kingdom: Zhang Ren is asked before the damage is reduced', () => {
        const start = faceDown(at({ 'seat-b:equip': [bow('e')] }, { generals: { 'seat-b': ['kingdomWars:kong-rong', FILLER] }, kingdoms: { 'seat-b': 'Wu' } }), 'seat-b', 'main', 'deputy');
        const asked = hit(faceDown(start, 'seat-a', 'deputy'));
        expect(askedAbout(asked)).toBe('kingdomWars:celebrity');
        const s = k.use(asked);
        expect([asks(s), outcomes(s)]).toEqual([true, []]);
      });

      it('and when he then says Don’t, Celebrity lowers the damage exactly once', () => {
        const start = faceDown(at({}, { flags: { wine: true }, generals: { 'seat-b': ['kingdomWars:kong-rong', FILLER] }, kingdoms: { 'seat-b': 'Wu' } }), 'seat-b', 'main', 'deputy');
        const s = k.decline(k.use(hit(faceDown(start, 'seat-a', 'deputy'))));
        expect([outcomes(s), dealt(s), hp(s, 'seat-b'), askedAbout(s)]).toEqual([[['kingdomWars:celebrity', 'used', 'seat-a']], [['seat-b', 1]], 3, null]);
      });

      it('and before worn Armor: Silver Lion has not cut the damage, nor is Breastplate asked', () => {
        const s = hit(at({ 'seat-b:equip': [card('bp', 'breastplate', 'club', 1)] }, { hp: { 'seat-b': 1 } }));
        expect(asks(s)).toBe(true);
      });
    });

    describe('is only for the target’s own damage', () => {
      const chain = (s: GameState, ...seatIds: string[]) => seatIds.reduce((t, id) => seated(t, id, { chained: true }), s);

      it('not for what passes along chains; prevented, nothing passes', () => {
        const asked = hit(chain(at({ 'seat-a:hand': [card('f', 'fire-attack', 'heart')] }), 'seat-b', 'seat-c'), 'f');
        const on = k.decline(asked);
        expect([dealt(on), askedAbout(on)]).toEqual([[['seat-b', 1], ['seat-c', 1]], null]);
        const s = k.use(asked);
        expect([dealt(s), of(s, 'seat-b').chained, of(s, 'seat-c').chained]).toEqual([[], true, true]);
      });

      it.each(['s', 'du'])('not for what Xiao Qiao moved to another player (%s), whether he was asked before or not', (id) => {
        const qiao = at({ 'seat-b:hand': [card('h', 'peach', 'heart')] }, { generals: { 'seat-b': ['kingdomWars:xiao-qiao', FILLER] }, kingdoms: { 'seat-b': 'Wu' } });
        for (const s of [k.decline(hit(qiao, id)), hit(soldiered(qiao, 'seat-b'), id)]) {
          expect(askedAbout(s)).toBe('fantasy');
          const moved = k.choose(k.select(k.use(s), 'h'), 'seat-c');
          expect([dealt(moved), asks(moved)]).toEqual([[['seat-c', 1]], false]);
        }
      });

      it('but for the player Da Qiao moved the Sha to', () => {
        const qiao = at({ 'seat-a:equip': [card('lb', 'longbow', 'heart', 5)], 'seat-b:hand': [card('h', 'peach', 'heart')] }, { generals: { 'seat-b': ['kingdomWars:da-qiao', FILLER] }, kingdoms: { 'seat-b': 'Wu' } });
        const asked = k.play(qiao, 's', 'seat-b');
        expect(askedAbout(asked)).toBe('displace');
        let s = k.select(k.use(asked), 'h');
        if (s.pendingChoice?.seatId === 'seat-b') s = k.choose(s, 'seat-c');
        else if (s.pendingSelection) s = k.select(s, 'seat-c');
        expect(s.pendingResponse).toMatchObject({ respondingSeatId: 'seat-c' });
        expect(k.pass(s).pendingChoice).toMatchObject({ verb: 'use', reason: { abilityId: pierce, targetSeatId: 'seat-c' } });
      });
    });

    it('Silver Lion among the discarded cards heals 1 as it leaves, before the HP is lost', () => {
      const cards = { 'seat-b:equip': [card('sl', 'silver-lion', 'club', 1), bow('b1')] };
      const s = k.choose(k.use(hit(at(cards, { hp: { 'seat-b': 1 } }))), 'pierced-discard');
      expect([hp(s, 'seat-b'), ids(s, 'seat-b:equip'), s.pendingResponse]).toEqual([1, [], null]);
    });

    it('the lost HP can kill, and he is no killer', () => {
      let s = k.choose(k.use(hit(at(worn, { hp: { 'seat-b': 1 } }))), 'pierced-discard');
      expect(s.pendingResponse).toMatchObject({ reason: { kind: 'dying', seatId: 'seat-b' } });
      for (let i = 0; i < 4 && s.pendingResponse; i++) s = k.pass(s);
      expect(of(s, 'seat-b').eliminated).toBe(true);
      expect(s.log.find((e) => e.kind === 'SeatEliminatedEvent')).not.toHaveProperty('killerSeatId');
      expect([s.phase, s.turn.ownerSeatId]).toEqual(['Play', 'seat-a']);
    });

    it('a face-down Deputy is revealed first, even while Green Dragon Blade bars its player from revealing', () => {
      const cards = { ...worn, 'seat-a:equip': [card('gd', 'green-dragon-blade', 'spade', 5)] };
      const choosing = k.use(hit(faceDown(at(cards), 'seat-b', 'deputy')));
      const s = k.choose(choosing, 'pierced-remove');
      expect(s.log.flatMap((e) => (['GeneralRevealedEvent', 'GeneralRemovedEvent'].includes(e.kind) ? [e.kind] : []))).toEqual(['GeneralRevealedEvent', 'GeneralRemovedEvent']);
      expect(removed(s, 'seat-b')).toBe('filler-dong-zhuo');
    });

    it('a face-down Deputy whose reveal asks something is revealed, answers, and is then removed', () => {
      const asked = k.choose(k.use(hit(faceDown(at(worn, { generals: { 'seat-b': ['filler-xu-huang', 't-greeter'] } }), 'seat-b', 'deputy'))), 'pierced-remove');
      expect([askedAbout(asked), asked.pendingChoice?.seatId]).toEqual(['t-greets', 'seat-b']);
      expect(of(asked, 'seat-b').generals!.deputy).toMatchObject({ generalDefinitionId: 't-greeter', revealed: true });
      for (const [s, drawn] of [[k.use(asked), 1], [k.decline(asked), 0]] as const) {
        expect([handIds(s, 'seat-b').length, removed(s, 'seat-b'), dealt(s), askedAbout(s)]).toEqual([drawn, 't-greeter', [], null]);
      }
    });

    it('while the choice is open the others see it and what it offers, never the face-down Deputy or a hand', () => {
      const choosing = (other: boolean) =>
        k.use(hit(faceDown(at({ ...worn, 'seat-b:hand': [other ? card('b3', 'duel') : card('b3', 'peach', 'heart')] }, { generals: { 'seat-b': ['filler-xu-huang', other ? 'filler-lu-su' : 'filler-pang-de'] } }), 'seat-b', 'deputy')));
      expect(choosing(false).pendingChoice).toMatchObject({ seatId: 'seat-b' });
      for (const viewer of ['seat-a', 'seat-c', 'seat-d']) {
        const view = sent(choosing(false), viewer);
        expect(view).toEqual(sent(choosing(true), viewer));
        expect(view[0].pendingChoice).toMatchObject({ seatId: 'seat-b', reason: { abilityId: pierce } });
      }
    });
  });

  describe('Arrowhead', () => {
    // seat-a (Zhang Ren) and seat-c, both Qun, besiege seat-b; seat-d to seat-f are of other Kingdoms.
    const siege = (attacker: string, o: TableOptions = {}, cards: Cards = {}) =>
      table(
        { 'seat-b:equip': [card('bs', 'black-shield', 'club', 2), bow('b1')], 'seat-d:equip': [bow('d1')], [`${attacker}:hand`]: [card('s', 'sha')], [`${attacker}:equip`]: [card('lb', 'longbow', 'heart', 5)], ...cards },
        { seats: 6, owner: attacker, ...o, generals: { 'seat-a': [REN, FILLER], ...o.generals }, kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Shu', 'seat-c': 'Qun', 'seat-d': 'Wei', 'seat-e': 'Wu', 'seat-f': 'Wei', ...o.kingdoms } }
      );
    const picking = (s: GameState) => (s.pendingSelection && askedAbout(s) === arrowhead ? s.pendingSelection.seatId : null);

    it.each(['seat-a', 'seat-c'])('a Sha of the besieger %s makes the besieged player discard a worn card of their choice; the armor then helps no more', (attacker) => {
      for (const pair of [[REN, FILLER], [FILLER, REN]] as [string, string][]) {
        const s = k.play(siege(attacker, { generals: { 'seat-a': pair } }), 's', 'seat-b');
        expect(s.pendingSelection).toMatchObject({ seatId: 'seat-b', of: 'cards', eligibleIds: ['bs', 'b1'], min: 1, max: 1, reason: { abilityId: arrowhead } });
        expect(k.legal(s, 'seat-b').some((a) => a.kind === 'CancelSelectionAction')).toBe(false);
        expect(outcomes(s)).toEqual([[arrowhead, 'must-discard-equipment', 'seat-b']]);
        const open = k.select(s, 'bs');
        expect([ids(open, 'discardPile').includes('bs'), ids(open, 'seat-b:equip')]).toEqual([true, ['b1']]);
        expect(open.pendingResponse).toMatchObject({ respondingSeatId: 'seat-b', allowedCardIds: ['shan'] });
        // Kept, Black Shield stops the black Sha.
        const kept = k.select(s, 'b1');
        expect([kept.pendingResponse, hp(kept, 'seat-b'), ids(kept, 'seat-b:equip')]).toEqual([null, 4, ['bs']]);
      }
    });

    it('cannot be left out by a timeout', () => {
      const s = k.play(siege('seat-a'), 's', 'seat-b');
      const [action] = defaultActionsFor(s, k.legal(s, 'seat-b'), registry);
      expect(action).toMatchObject({ kind: 'SelectAction', ids: ['bs'] });
    });

    it('does nothing for a player who wears nothing', () => {
      const s = k.play(siege('seat-a', {}, { 'seat-b:equip': [], 'seat-b:hand': [card('b3', 'peach')] }), 's', 'seat-b');
      expect([picking(s), outcomes(s), s.pendingResponse?.respondingSeatId]).toEqual([null, [], 'seat-b']);
    });

    it('not for an outsider’s Sha, a besieger’s at anyone else, or a siege he has no part in', () => {
      expect(picking(k.play(siege('seat-d'), 's', 'seat-b'))).toBeNull();
      expect(picking(k.play(siege('seat-a'), 's', 'seat-d'))).toBeNull();
      expect(picking(k.play(siege('seat-c', { kingdoms: { 'seat-e': 'Qun' } }), 's', 'seat-d'))).toBeNull();
      expect(picking(k.play(siege('seat-a', { kingdoms: { 'seat-c': 'Wei' } }), 's', 'seat-b'))).toBeNull();
      expect(picking(k.play(faceDown(siege('seat-a'), 'seat-b', 'main', 'deputy'), 's', 'seat-b'))).toBeNull();
    });

    it('is about Sha alone, not a Duel', () => {
      expect(picking(k.play(siege('seat-a', {}, { 'seat-a:hand': [card('du', 'duel')] }), 'du', 'seat-b'))).toBeNull();
    });

    it('does nothing while he is face down, or with 3 players alive', () => {
      const down = k.play(faceDown(siege('seat-a'), 'seat-a', 'main'), 's', 'seat-b');
      expect([picking(down), askedAbout(down)]).toEqual([null, null]);
      const dead = (...seatIds: string[]) => seatIds.reduce((s, id) => seated(s, id, { eliminated: true }), siege('seat-a'));
      expect(picking(k.play(dead('seat-e', 'seat-f'), 's', 'seat-b'))).toBe('seat-b');
      expect(picking(k.play(dead('seat-d', 'seat-e', 'seat-f'), 's', 'seat-b'))).toBeNull();
    });

    it('counts the new target of a Sha Da Qiao moved, once', () => {
      const cards = { 'seat-d:hand': [card('h', 'peach', 'heart')], 'seat-d:equip': [card('l2', 'longbow', 'heart', 5)] };
      const asked = k.play(siege('seat-a', { generals: { 'seat-d': ['kingdomWars:da-qiao', FILLER] }, kingdoms: { 'seat-d': 'Wu' } }, cards), 's', 'seat-d');
      expect(askedAbout(asked)).toBe('displace');
      let s = k.select(k.use(asked), 'h');
      if (s.pendingChoice?.seatId === 'seat-d') s = k.choose(s, 'seat-b');
      else if (s.pendingSelection?.seatId === 'seat-d') s = k.select(s, 'seat-b');
      expect(picking(s)).toBe('seat-b');
      const after = k.select(s, 'bs');
      expect([picking(after), after.pendingResponse?.respondingSeatId]).toEqual([null, 'seat-b']);
    });

    it('goes before Pierce the Heart: the last worn card gone, only the Deputy is left to lose', () => {
      const s = k.pass(k.select(k.play(siege('seat-a', {}, { 'seat-b:equip': [bow('b1')] }), 's', 'seat-b'), 'b1'));
      expect(askedAbout(s)).toBe(pierce);
      expect(removed(k.use(s), 'seat-b')).toBe('filler-dong-zhuo');
    });

    it('shows the others the pick and no hand card', () => {
      const picks = (other: boolean) => k.play(siege('seat-a', {}, { 'seat-b:hand': [other ? card('x', 'duel') : card('x', 'peach', 'heart')] }), 's', 'seat-b');
      for (const viewer of ['seat-a', 'seat-c', 'seat-d']) expect(sent(picks(false), viewer)).toEqual(sent(picks(true), viewer));
    });

    it('has the formation call for a siege', () => {
      const base = siege('seat-a', { generals: { 'seat-c': ['filler-lu-su', 'filler-sun-ce', false] } });
      const s = { ...base, seats: base.seats.map((x) => (x.id === 'seat-c' ? x : { ...x, allegiance: 'kingdom' as const })) };
      expect(picking(k.play(s, 's', 'seat-b'))).toBeNull();
      const asked = k.useSkill(s, 'seat-a', arrowhead);
      expect([isFormationCallChoice(asked.pendingChoice!), asked.pendingChoice!.seatId]).toEqual([true, 'seat-c']);
      expect(picking(k.play(k.choose(asked, FORMATION_CALL_OPTIONS.main), 's', 'seat-b'))).toBe('seat-b');
    });
  });
});
