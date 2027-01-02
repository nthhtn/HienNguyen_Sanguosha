import type { Action, CardInstance, Effect, GameState, PendingChoice, PendingSelection } from 'engine';
import { advanceToDecision, colourBarredFlag, getLegalActions } from 'engine';
import { playableSha } from './exposure';
import { fillPick, fillSelection, leastUseful, weakestFirst } from './helpers';
import { conversionSpare, pickActiveSkill } from './skills';
import { registry, ctx, card, table, actor, decide, act, general, asking, picked, useSkill } from './testing';

describe('may-skills the bot always uses', () => {
  it.each(['evil-hero', 'plotting-for-power', 'feedback', 'heavens-envy', 'bestowed-rouse', 'gathering-wisdom', 'brave-gesture', 'self-restraint', 'river-goddess', 'kingdomWars:goddess-luo', 'iron-cavalry', 'astrology', 'fallen-bloom', 'wine-poems', 'mourning'])('%s', (skillId) => {
    expect(picked(decide(asking(table(), skillId)))).toBe('use');
  });

  it('keeps both Bestowed Rouse cards (cancels the giving)', () => {
    const selection: PendingSelection = { id: 'sel', seatId: 'seat-a', reason: { kind: 'ability', owner: general('seat-a', 'bestowed-rouse'), abilityId: 'bestowed-rouse' }, of: 'cards', eligibleIds: ['d1'], min: 1, max: 1, then: { kind: 'give', toSeatIds: ['seat-b'] }, onCancel: [] };
    expect(picked(decide({ ...table({ 'seat-a:hand': [card('d1', 'shan')] }), pendingSelection: selection }))).toBe('CancelSelectionAction');
  });
});

describe('a compulsory skill’s ask', () => {
  it('is only about revealing: the bot says Use', () => {
    expect(picked(decide(asking(table(), 'armed-consorts')))).toBe('use');
  });

  it('Kingdom Wars Warrior Lady, a may ask, gets the same legal answer', () => {
    expect(picked(decide(asking(table(), 'kingdomWars:warrior-lady')))).toBe('use');
  });

  it('Kingdom Wars Envious Moon draws, as Identity does', () => {
    expect(picked(decide(asking(table(), 'kingdomWars:envious-moon')))).toBe('use');
  });
});

describe('Kingdom Wars Bequeathed Strategy', () => {
  const id = 'kingdomWars:bequeathed-strategy';
  const picking = (options: PendingChoice['options']): GameState => ({
    ...table(),
    pendingChoice: { id: 'pick', seatId: 'seat-a', verb: 'pick', secret: true, reason: { kind: 'ability', owner: general('seat-a', id), abilityId: id }, options },
  });

  it('uses the ask, picks a seen card, then gives it to an ally, else keeps it', () => {
    expect(picked(decide(asking(table(), id)))).toBe('use');
    expect(picked(decide(picking([{ id: 'c1', shows: { kind: 'card', card: card('c1', 'shan') }, effects: [] }, { id: 'c2', shows: { kind: 'card', card: card('c2', 'sha') }, effects: [] }])))).toBe('c1');
    const seats = ['seat-a', 'seat-b', 'seat-c', 'seat-d'].map((seatId) => ({ id: seatId, shows: { kind: 'seat' as const, seatId }, effects: [] }));
    // No ally known: it keeps the card (its own seat).
    expect(picked(decide(picking(seats)))).toBe('seat-a');
    // An ally (same kingdom as the bot, seat-c): the card goes to that exact seat.
    const allied = { ...table({}, { kingdoms: { 'seat-a': 'Wei', 'seat-c': 'Wei' } }), pendingChoice: picking(seats).pendingChoice };
    expect(picked(decide(allied))).toBe('seat-c');
  });
});

describe('Kingdom Wars Ding Feng', () => {
  const swift = 'kingdomWars:swift-and-deadly';
  const sixSeats = (hand: CardInstance[], equip: CardInstance[] = []) =>
    table({ 'seat-a:hand': hand, 'seat-a:equip': equip }, { seats: 6, generals: { 'seat-a': ['kingdomWars:ding-feng', 'filler-meng-huo', true] } });
  const offered = (s: GameState) => getLegalActions(s, 'seat-a', registry).some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === swift);

  it('Swift and Deadly is used with a Sha in hand and a spare card, discarding the spare and aiming at a far foe', () => {
    let s = sixSeats([card('s1', 'sha'), card('k1', 'break', 'heart')]);
    expect(offered(s)).toBe(true);
    expect(pickActiveSkill(s, s.seats[0], getLegalActions(s, 'seat-a', registry), registry, 'early')).toMatchObject({ owner: { skillId: swift } });
    s = useSkill(s, swift);
    expect(picked(decide(s))).toEqual(['k1']);
    s = act(s, decide(s));
    expect(s.pendingSelection).toMatchObject({ of: 'seats' });
    const [seatPick] = [picked(decide(s))] as string[][];
    expect(['seat-c', 'seat-d', 'seat-e']).toContain(seatPick[0]);
  });

  it('Swift and Deadly is left alone with no Sha to use', () => {
    const s = sixSeats([card('k1', 'shan', 'heart'), card('k2', 'shan', 'heart')]);
    expect(pickActiveSkill(s, s.seats[0], getLegalActions(s, 'seat-a', registry), registry, 'early')).toBeUndefined();
  });

  it('the bot’s Sha at Close Combat is a legal play within the cap: one far target at most, so never two far ones', () => {
    const s = sixSeats([card('s1', 'sha'), card('pc', 'peach', 'heart')], [card('gd', 'green-dragon-blade', 'spade', 5)]);
    const template = getLegalActions(s, 'seat-a', registry).find((a) => a.kind === 'PlayCardAction' && a.pickTargets);
    expect(template).toMatchObject({ pickTargets: { max: 2, capped: { max: 1 } } });
    const action = fillPick(s, s.seats[0], template as Extract<Action, { kind: 'PlayCardAction' }>, weakestFirst)!;
    expect(action).toMatchObject({ kind: 'PlayCardAction', cardInstanceId: 's1' });
    const targets = action.targets.map((t) => (t.kind === 'seat' ? t.seatId : ''));
    expect(targets).toHaveLength(2);
    expect(targets.filter((id) => !['seat-b', 'seat-f'].includes(id))).toHaveLength(1);
    expect(() => act(s, action)).not.toThrow();
  });
});

describe('Kingdom Wars Gan Fu Ren', () => {
  it('Prudence is always used, and the card goes to an ally of her Kingdom', () => {
    expect(picked(decide(asking(table(), 'kingdomWars:prudence')))).toBe('use');
    const options = ['seat-b', 'seat-c'].map((seatId) => ({ id: seatId, shows: { kind: 'seat' as const, seatId }, effects: [] }));
    const s = table({}, { kingdoms: { 'seat-a': 'Wei', 'seat-c': 'Wei' } });
    const pick = { ...s, pendingChoice: { id: 'pick', seatId: 'seat-a', verb: 'pick' as const, reason: { kind: 'ability' as const, owner: general('seat-a', 'kingdomWars:prudence'), abilityId: 'kingdomWars:prudence' }, options } };
    expect(picked(decide(pick))).toBe('seat-c');
  });

  it('Divine Wisdom is used when the discard heals her, or costs at most 1 card, else declined', () => {
    const hand = (n: number) => Array.from({ length: n }, (_, i) => card(`h${i}`, 'shan'));
    const id = 'kingdomWars:divine-wisdom';
    expect(picked(decide(asking(table({ 'seat-a:hand': hand(3) }, { hp: { 'seat-a': 3 } }), id)))).toBe('use');
    expect(picked(decide(asking(table({ 'seat-a:hand': hand(2) }, { hp: { 'seat-a': 3 } }), id)))).toBe('decline');
    expect(picked(decide(asking(table({ 'seat-a:hand': hand(1) }, { hp: { 'seat-a': 3 } }), id)))).toBe('use');
    expect(picked(decide(asking(table({ 'seat-a:hand': hand(5) }), id)))).toBe('decline');
  });
});

describe('Kingdom Wars Pan Feng, Insanity Axe', () => {
  const id = 'kingdomWars:insanity-axe';
  it('is used against a non-ally only', () => {
    expect(picked(decide(asking(table(), id, 'seat-b')))).toBe('use');
    expect(picked(decide(asking(table({}, { kingdoms: { 'seat-b': 'Wei' } }), id, 'seat-b')))).toBe('decline');
  });

  const pick = (options: PendingChoice['options']): GameState => ({
    ...table(),
    pendingChoice: { id: 'pick', seatId: 'seat-a', verb: 'pick', reason: { kind: 'ability', owner: general('seat-a', id), abilityId: id, targetSeatId: 'seat-b' }, options },
  });
  const moves = (n: number): Effect[] => Array.from({ length: n }, (_, i) => ({ kind: 'MoveCardEffect', cardInstanceId: `c${i}`, toZoneId: 'z' }));
  const label = (optionId: string, effects: Effect[]) => ({ id: optionId, shows: { kind: 'label' as const, text: optionId }, effects });

  it('moves the card when that replaces nothing, discards it when it would replace a card', () => {
    expect(picked(decide(pick([label('move-card', moves(1)), label('discard-card', moves(1))])))).toBe('move-card');
    expect(picked(decide(pick([label('move-card', moves(2)), label('discard-card', moves(1))])))).toBe('discard-card');
  });

  it('picks the first worn card', () => {
    const cards = [card('e1', 'crossbow'), card('e2', 'black-shield')];
    const options = cards.map((c) => ({ id: c.instanceId, shows: { kind: 'card' as const, card: c }, effects: [] }));
    expect(picked(decide(pick(options)))).toBe('e1');
  });
});

describe('Unyielding', () => {
  it('only against a non-ally; the target discards 2 with more than 3 hand cards, else takes the damage above 1 HP', () => {
    expect(picked(decide(asking(table(), 'unyielding', 'seat-b')))).toBe('use');
    expect(picked(decide(asking(table({}, { kingdoms: { 'seat-b': 'Wei' } }), 'unyielding', 'seat-b')))).toBe('decline');
    const choice = (hand: number, combinedHp: number): GameState => {
      const s = table({ 'seat-b:hand': Array.from({ length: hand }, (_, i) => card(`h${i}`, 'shan')) }, { hp: { 'seat-b': combinedHp } });
      return { ...s, pendingChoice: { id: 'u', seatId: 'seat-b', verb: 'pick', reason: { kind: 'ability', owner: general('seat-a', 'unyielding'), abilityId: 'unyielding', targetSeatId: 'seat-b' }, options: [{ id: 'discard', shows: { kind: 'label', text: 'Discard 2 Hand Cards' }, effects: [] }, { id: 'damage', shows: { kind: 'label', text: 'Take 1 Damage' }, effects: [] }] } };
    };
    expect(picked(decide(choice(4, 4)))).toBe('discard');
    expect(picked(decide(choice(2, 3)))).toBe('damage');
    expect(picked(decide(choice(2, 1)))).toBe('discard');
  });
});

describe('the Draw Phase', () => {
  it('Raid when two non-allies hold hand cards', () => {
    expect(picked(decide(asking(table({ 'seat-b:hand': [card('x', 'shan')], 'seat-c:hand': [card('y', 'shan')] }), 'raid')))).toBe('use');
    expect(picked(decide(asking(table({ 'seat-b:hand': [card('x', 'shan')] }), 'raid')))).toBe('decline');
  });

  it('Bare the Chest when holding 2 or more Slash', () => {
    expect(picked(decide(asking(table({ 'seat-a:hand': [card('s1', 'sha'), card('s2', 'sha')] }), 'bare-the-chest')))).toBe('use');
    expect(picked(decide(asking(table({ 'seat-a:hand': [card('s1', 'sha')] }), 'bare-the-chest')))).toBe('decline');
  });

  it('Bare the Chest counts a Fire Attack and a Lightning Attack as Slash', () => {
    expect(picked(decide(asking(table({ 'seat-a:hand': [card('s1', 'fire-attack'), card('s2', 'lightning-attack')] }), 'bare-the-chest')))).toBe('use');
  });
});

describe('Devil', () => {
  // A Capture judgment on `judgedSeatId`, turned up as a club (it lands).
  const capture = { as: 'capture', colour: 'black' as const, suit: 'spade' as const, rank: 6, physical: [card('cp', 'capture', 'spade', 6)] };
  const shown = (judgedSeatId: string): Effect => ({ kind: 'JudgmentShownEffect', judgment: { seatId: judgedSeatId, reader: { kind: 'card', card: capture }, card: card('j', 'sha', 'club', 9) }, acted: ['seat-a'] });
  const hand = [card('p', 'peach', 'heart', 1), card('h', 'shan', 'heart', 2), card('k', 'sha', 'spade', 3)];

  it('replaces a judgment that hurts itself or an ally, with the least useful card that flips it', () => {
    const s = asking(table({ 'seat-a:hand': hand, processing: [card('j', 'sha', 'club', 9)] }), 'devil', 'seat-a', [shown('seat-a')]);
    expect(picked(decide(s))).toBe('use');
    const selection: PendingSelection = {
      id: 'sel', seatId: 'seat-a', reason: { kind: 'ability', owner: general('seat-a', 'devil'), abilityId: 'devil' }, of: 'cards', eligibleIds: ['p', 'h', 'k'], min: 1, max: 1,
      then: { kind: 'replace-judgment', judgment: (shown('seat-a') as Extract<Effect, { kind: 'JudgmentShownEffect' }>).judgment, owner: general('seat-a', 'devil'), abilityId: 'devil' }, onCancel: [],
    };
    expect(picked(decide({ ...table({ 'seat-a:hand': hand }), pendingSelection: selection }))).toEqual(['h']);
  });

  it('counts no hand card that is barred this turn', () => {
    const answer = (flags: Record<string, boolean>) => {
      const s = asking(table({ 'seat-a:hand': hand, processing: [card('j', 'sha', 'club', 9)] }), 'devil', 'seat-a', [shown('seat-a')]);
      return picked(decide({ ...s, turn: { ...s.turn, flags } }));
    };
    expect([answer({}), answer({ [colourBarredFlag('seat-a', 'red')]: true })]).toEqual(['use', 'decline']);
  });

  it('swaps a Starvation judgment that would land on an ally, with a club', () => {
    const starvation = { as: 'starvation', colour: 'black' as const, suit: 'spade' as const, rank: 6, physical: [card('sp', 'starvation', 'spade', 6)] };
    const landing: Effect = { kind: 'JudgmentShownEffect', judgment: { seatId: 'seat-a', reader: { kind: 'card', card: starvation }, card: card('j', 'sha', 'spade', 9) }, acted: ['seat-a'] };
    const clubHand = [card('c', 'shan', 'club', 2), card('k', 'sha', 'spade', 3)];
    expect(picked(decide(asking(table({ 'seat-a:hand': clubHand, processing: [card('j', 'sha', 'spade', 9)] }), 'devil', 'seat-a', [landing])))).toBe('use');
  });

  it('only picks among the cards the selection allows', () => {
    const selection: PendingSelection = {
      id: 'sel', seatId: 'seat-a', reason: { kind: 'ability', owner: general('seat-a', 'devil'), abilityId: 'devil' }, of: 'cards', eligibleIds: ['p', 'k'], min: 1, max: 1,
      then: { kind: 'replace-judgment', judgment: (shown('seat-a') as Extract<Effect, { kind: 'JudgmentShownEffect' }>).judgment, owner: general('seat-a', 'devil'), abilityId: 'devil' }, onCancel: [],
    };
    // The Dodge would flip the judgment too, but it is not allowed: the Peach is the only eligible flip.
    expect(picked(decide({ ...table({ 'seat-a:hand': hand }), pendingSelection: selection }))).toEqual(['p']);
  });

  it('saves itself only from Lightning, Capture or Starvation: never re-judges its own River Goddess', () => {
    const owner = { kind: 'general' as const, seatId: 'seat-a', slot: 'deputy' as const, skillId: 'river-goddess' };
    const riverGoddess: Effect = { kind: 'JudgmentShownEffect', judgment: { seatId: 'seat-a', reader: { kind: 'skill', owner }, card: card('j', 'peach', 'heart', 9) }, acted: [] };
    expect(picked(decide(asking(table({ 'seat-a:hand': [card('k', 'sha', 'spade', 3)] }), 'devil', 'seat-a', [riverGoddess])))).toBe('decline');
  });

  it("flips a non-ally's Violent Tyrant judgment that came up a spade, since a spade heals him", () => {
    const owner = { kind: 'general' as const, seatId: 'seat-b', slot: 'main' as const, skillId: 'violent-tyrant' };
    const tyrant = (suit: 'spade' | 'club'): Effect => ({ kind: 'JudgmentShownEffect', judgment: { seatId: 'seat-b', reader: { kind: 'skill', owner }, card: card('j', 'sha', suit, 9) }, acted: ['seat-a'] });
    expect(picked(decide(asking(table({ 'seat-a:hand': hand }), 'devil', 'seat-b', [tyrant('spade')])))).toBe('use');
    expect(picked(decide(asking(table({ 'seat-a:hand': hand }), 'devil', 'seat-b', [tyrant('club')])))).toBe('decline');
  });

  it('reads an Iron Calvary judgment strengthened by a banner: only a spade spares the target', () => {
    registry.generals.set('t-lord', { id: 't-lord', kingdom: 'Wu', maxHp: 4, skills: [{ id: 't-banner', compulsory: true, modifiers: { strengthensKingdom: true } }] });
    const owner = { kind: 'general' as const, seatId: 'seat-b', slot: 'main' as const, skillId: 'iron-cavalry' };
    const judged = (suit: 'heart' | 'club'): Effect => ({ kind: 'JudgmentShownEffect', judgment: { seatId: 'seat-b', reader: { kind: 'skill', owner }, card: card('j', 'sha', suit, 9) }, acted: ['seat-a'] });
    const asked = (suit: 'heart' | 'club', id: string, lord: boolean, cards: CardInstance[]) =>
      picked(decide(asking(table({ 'seat-a:hand': cards }, { kingdoms: { 'seat-b': 'Wu' }, ...(lord ? { generals: { 'seat-c': ['t-lord', 'filler-lu-su'] } } : {}) }), id, 'seat-b', [judged(suit)])));
    const club = [card('c', 'shan', 'club', 2)];
    const spade = [card('k', 'sha', 'spade', 3)];
    // Without it a club spoils a foe's red judgment, and a club already up needs no change.
    expect([asked('heart', 'devil', false, club), asked('club', 'devil', false, spade)]).toEqual(['use', 'decline']);
    expect([asked('heart', 'devil', true, club), asked('club', 'devil', true, spade)]).toEqual(['decline', 'use']);
  });

  it('a Sun Ce asked whether to refuse a Takeover never refuses', () => {
    expect(picked(decide(asking(table(), 'takeover', 'seat-b')))).toBe('use');
  });

  it('a Loyalist Xiahou Dun uses Unyielding against a loyal-looking seat that hit him', () => {
    // seat-a is the Loyalist bot, seat-b the Lord, seat-c a Traitor that healed the Lord twice, so it looks loyal.
    const seatT = (seatId: string) => ({ kind: 'seat' as const, seatId });
    const peach = { kind: 'CardPlayedEvent', seatId: 'seat-c', card: { as: 'peach', colour: 'red', physical: [] }, targets: [seatT('seat-b')] };
    const hit = { kind: 'DamageDealtEvent', damage: { source: seatT('seat-c'), target: seatT('seat-a'), amount: 1, nature: 'normal' } };
    const identity = (log: unknown[]) => {
      const s = table();
      const roles: Record<string, string> = { 'seat-a': 'loyalist', 'seat-b': 'lord', 'seat-c': 'traitor', 'seat-d': 'rebel' };
      return { ...s, seats: s.seats.map((x) => ({ ...x, role: roles[x.id], ...(x.id === 'seat-b' ? { roleRevealed: true } : {}) })), log } as unknown as GameState;
    };
    expect(picked(decide(asking(identity([peach, peach]), 'unyielding', 'seat-c')))).toBe('decline');
    expect(picked(decide(asking(identity([peach, peach, hit]), 'unyielding', 'seat-c')))).toBe('use');
  });

  it('lets a judgment that hurts a non-ally stand', () => {
    expect(picked(decide(asking(table({ 'seat-a:hand': hand }), 'devil', 'seat-b', [shown('seat-b')])))).toBe('decline');
  });
});

describe('active skills in the Play Phase', () => {
  it('Battered Body above 3 HP, or above 2 holding a Peach', () => {
    // At full HP (max 3 in the second case) so the bot doesn't just eat the Peach.
    const huangGai = (combinedHp: number, hand: CardInstance[] = [], maxHp = 4) =>
      table({ 'seat-a:hand': hand, drawPile: [card('d1', 'shan'), card('d2', 'shan')] }, { generals: { 'seat-a': ['huang-gai', 'filler-sun-jian'] }, kingdoms: { 'seat-a': 'Wu' }, hp: { 'seat-a': combinedHp }, maxHp: { 'seat-a': maxHp } });
    expect(decide(huangGai(4))).toMatchObject({ kind: 'UseSkillAction', owner: { skillId: 'battered-body' } });
    expect(decide(huangGai(3, [card('p', 'peach', 'heart')], 3))).toMatchObject({ kind: 'UseSkillAction' });
    expect(decide(huangGai(3)).kind).toBe('EndPhaseAction');
  });

  it('Reconsider discards every hand card ranked below Dodge, never a Peach or worn cards', () => {
    const s = table({ 'seat-a:hand': [card('p', 'peach', 'heart'), card('n', 'shan'), card('x', 'harvest', 'heart', 3), card('s', 'sha')], 'seat-a:equip': [card('cb', 'crossbow', 'diamond', 1)] }, { generals: { 'seat-a': ['sun-quan', 'filler-sun-jian'] }, kingdoms: { 'seat-a': 'Wu' } });
    const selecting = useSkill(s, 'reconsider');
    expect(picked(decide(selecting))).toEqual(['x', 's']);
  });

  it('Kindness gives the cards above 3 to a revealed ally', () => {
    const hand = ['k1', 'k2', 'k3', 'k4', 'k5'].map((id) => card(id, 'shan'));
    const s = table({ 'seat-a:hand': hand }, { generals: { 'seat-a': ['liu-bei', 'filler-meng-huo'], 'seat-b': ['filler-jiang-wei', 'filler-liu-shan'] }, kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Shu' } });
    expect(decide(s)).toMatchObject({ kind: 'UseSkillAction', owner: { skillId: 'kindness' } });
    const selecting = useSkill(s, 'kindness');
    expect(picked(decide(selecting))).toHaveLength(2);
    const giving = act(selecting, decide(selecting));
    expect(picked(decide(giving))).toBe('seat-b');
  });

  it('Sow Revolt at the non-ally with the lowest HP', () => {
    // seat-c is Wu too (an ally); seat-d is the weakest non-ally.
    const s = table({ 'seat-a:hand': [card('k', 'shan')] }, { generals: { 'seat-a': ['zhou-yu', 'filler-sun-jian'] }, kingdoms: { 'seat-a': 'Wu' }, hp: { 'seat-c': 1, 'seat-d': 2 } });
    const selecting = useSkill(s, 'sow-revolt');
    expect(picked(decide(selecting))).toEqual(['seat-d']);
  });

  it('Green Vesicle heals itself first', () => {
    const s = table({ 'seat-a:hand': [card('k', 'shan')] }, { generals: { 'seat-a': ['hua-tuo', 'filler-jia-xu'] }, kingdoms: { 'seat-a': 'Qun' }, hp: { 'seat-a': 2, 'seat-b': 2 } });
    expect(decide(s)).toMatchObject({ kind: 'UseSkillAction', owner: { skillId: 'green-vesicle' } });
    const choosing = act(useSkill(s, 'green-vesicle'), { kind: 'SelectAction', seatId: 'seat-a', selectionId: useSkill(s, 'green-vesicle').pendingSelection!.id, ids: ['k'] });
    expect(picked(decide(choosing))).toBe('seat-a');
  });
});

describe('Sow Discord’s picks', () => {
  // seat-a shares its kingdom with none of the others, so all three are non-allies.
  const pick = (targetSeatId?: string): GameState => ({
    ...table({}, { hp: { 'seat-b': 3, 'seat-c': 2, 'seat-d': 4 } }),
    pendingChoice: {
      id: 'p', seatId: 'seat-a', verb: 'pick',
      reason: { kind: 'ability', owner: general('seat-a', 'sow-discord'), abilityId: 'sow-discord', ...(targetSeatId ? { targetSeatId } : {}) },
      options: ['seat-b', 'seat-c', 'seat-d'].filter((id) => id !== targetSeatId).map((id) => ({ id, shows: { kind: 'seat' as const, seatId: id }, effects: [] })),
    },
  });

  it('the first is the weakest non-ally; the second, the likelier winner (more HP)', () => {
    expect(picked(decide(pick()))).toBe('seat-c');
    expect(picked(decide(pick('seat-c')))).toBe('seat-d');
  });

  it('is not used while the only non-ally is lured away', () => {
    const s = table({ 'seat-a:hand': [card('k', 'shan')] }, { generals: { 'seat-a': ['diao-chan', 'filler-hua-xiong'] }, kingdoms: { 'seat-a': 'Qun', 'seat-c': 'Qun', 'seat-d': 'Qun' } });
    expect(decide(s)).toMatchObject({ kind: 'UseSkillAction', owner: { skillId: 'sow-discord' } });
    expect(decide({ ...s, turn: { ...s.turn, away: ['seat-b'] } }).kind).toBe('EndPhaseAction');
  });
});

describe('Displace', () => {
  it('with a card to spare and a non-ally to move the Slash to', () => {
    expect(picked(decide(asking(table({ 'seat-a:hand': [card('x', 'harvest', 'heart', 3)] }), 'displace', 'seat-b')))).toBe('use');
    expect(picked(decide(asking(table({ 'seat-a:hand': [card('p', 'peach', 'heart')] }), 'displace', 'seat-b')))).toBe('decline');
  });
});

describe('Sow Revolt’s suit', () => {
  it('names the suit Zhou Yu has shown least, hearts on a tie', () => {
    const s = table();
    const played = { kind: 'CardPlayedEvent' as const, seatId: 'seat-b', card: { as: 'sha', colour: 'black' as const, physical: [card('a', 'sha', 'spade'), card('b', 'sha', 'heart')] }, targets: [] };
    const naming = (log: GameState['log']): GameState => ({
      ...s, log,
      pendingChoice: { id: 'n', seatId: 'seat-a', verb: 'pick', reason: { kind: 'ability', owner: general('seat-b', 'sow-revolt'), abilityId: 'sow-revolt', targetSeatId: 'seat-a' }, options: (['spade', 'heart', 'club', 'diamond'] as const).map((suit) => ({ id: suit, shows: { kind: 'suit' as const, suit }, effects: [] })) },
    });
    expect(picked(decide(naming([])))).toBe('heart');
    expect(picked(decide(naming([played])))).toBe('club');
  });
});

describe('conversions', () => {
  it('Fighting Saint as a Slash when no real Slash is in hand, never spending a Peach', () => {
    const guanYu = (hand: CardInstance[]) => table({ 'seat-a:hand': hand }, { generals: { 'seat-a': ['guan-yu', 'filler-meng-huo'] }, kingdoms: { 'seat-a': 'Shu' } });
    expect(decide(guanYu([card('h', 'shan', 'heart')]))).toMatchObject({ kind: 'UseConversionAction', via: { conversionId: 'fighting-saint' } });
    expect(decide(guanYu([card('p', 'peach', 'heart')])).kind).toBe('EndPhaseAction');
  });

  it('a hidden General is revealed by using its conversion, whatever the HP', () => {
    const hidden = table({ 'seat-a:hand': [card('h', 'shan', 'heart')] }, { generals: { 'seat-a': ['guan-yu', 'filler-meng-huo', false] }, kingdoms: { 'seat-a': 'Shu' }, hp: { 'seat-a': 3 } });
    expect(decide(hidden)).toMatchObject({ kind: 'UseConversionAction', via: { conversionId: 'fighting-saint' } });
  });
});

describe('Sow Revolt’s suit counts shown cards', () => {
  it('leastShownSuit counts shown cards', () => {
    const shown = (id: string) => ({ kind: 'CardShownEvent' as const, seatId: 'seat-b', card: card(id, 'sha', 'heart') });
    const played = { kind: 'CardPlayedEvent' as const, seatId: 'seat-b', card: { as: 'sha', colour: 'black' as const, physical: [card('p', 'sha', 'spade')] }, targets: [] };
    const naming: GameState = {
      ...table(), log: [shown('a'), shown('b'), shown('c'), played],
      pendingChoice: { id: 'n', seatId: 'seat-a', verb: 'pick', reason: { kind: 'ability', owner: general('seat-b', 'sow-revolt'), abilityId: 'sow-revolt', targetSeatId: 'seat-a' }, options: (['spade', 'heart', 'club', 'diamond'] as const).map((suit) => ({ id: suit, shows: { kind: 'suit' as const, suit }, effects: [] })) },
    };
    expect(picked(decide(naming))).toBe('club');
  });
});

describe('Bewilder claims (conversionSpare)', () => {
  const yuJi = (hand: CardInstance[]) => table({ 'seat-a:hand': hand }, { generals: { 'seat-a': ['yu-ji', 'filler-zuo-ci'] }, kingdoms: { 'seat-a': 'Qun' } });
  const claim = (s: GameState, as: string) =>
    getLegalActions(s, 'seat-a', registry).find((a) => a.kind === 'UseConversionAction' && a.via.conversionId === `bewilder-${as}`) as Extract<import('engine').Action, { kind: 'UseConversionAction' }>;
  const filler = (n: number) => Array.from({ length: n }, (_, i) => card(`x${i}`, 'shan', 'club', i + 2));

  it('a bot with 3 cards makes a true Bewilder claim', () => {
    const s = yuJi([card('real', 'duel', 'heart', 5), ...filler(2)]);
    expect(conversionSpare(s, s.seats[0], claim(s, 'duel'), registry)).toBe(true);
  });
  it('does not bluff with 3 cards', () => {
    const s = yuJi(filler(3));
    expect(conversionSpare(s, s.seats[0], claim(s, 'duel'), registry)).toBe(false);
  });
  it('may bluff with 5', () => {
    const s = yuJi(filler(5));
    expect(conversionSpare(s, s.seats[0], claim(s, 'duel'), registry)).toBe(true);
  });
});

describe('fallbacks when no suitable seat is offered', () => {
  const choice = (abilityId: string, ids: string[], opts: Parameters<typeof table>[1] = {}, extra: string[] = []): GameState => ({
    ...table({}, opts),
    pendingChoice: {
      id: 'p', seatId: 'seat-a', verb: 'pick',
      reason: { kind: 'ability', owner: general('seat-a', abilityId), abilityId },
      options: [...ids.map((id) => ({ id, shows: { kind: 'seat' as const, seatId: id }, effects: [] })), ...extra.map((id) => ({ id, shows: { kind: 'label' as const, text: id }, effects: [] }))],
    },
  });
  const allies = { kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Wei' } as const };
  it('Marriage with no ally offered cancels when it can', () => {
    expect(picked(decide(choice('marriage', ['seat-d'], {}, ['cancel'])))).toBe('cancel');
  });
  it('Displace with only allies offered cancels when it can', () => {
    expect(picked(decide(choice('displace', ['seat-b', 'seat-c'], allies, ['cancel'])))).toBe('cancel');
  });
  it('Displace with only allies and no cancel picks an ally rather than failing', () => {
    expect(picked(decide(choice('displace', ['seat-b', 'seat-c'], allies)))).toMatch(/^seat-[bc]$/);
  });
});

describe('a Kingdom Wars variant is used like its base', () => {
  const seatWith = (generalId: string, n: number) => table(
    { 'seat-a:hand': Array.from({ length: n }, (_, i) => card(`k${i}`, 'shan')) },
    { generals: { 'seat-a': [generalId, 'filler-meng-huo'], 'seat-b': ['filler-jiang-wei', 'filler-liu-shan'] }, kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Shu' } },
  );

  it.each([5, 1])('Kingdom Wars Liu Bei with %i cards decides as Liu Bei does', (n) => {
    const base = decide(seatWith('liu-bei', n));
    const alt = decide(seatWith('kingdomWars:liu-bei', n));
    expect(alt.kind).toBe(base.kind);
    if (n === 5) expect(alt).toMatchObject({ kind: 'UseSkillAction', owner: { skillId: 'kingdomWars:benevolence' } });
  });

  it('gives the cards to an ally like Kindness', () => {
    const selecting = useSkill(seatWith('kingdomWars:liu-bei', 5), 'kingdomWars:benevolence');
    expect(picked(decide(selecting))).toHaveLength(2);
    const giving = act(selecting, decide(selecting));
    expect(picked(decide(giving))).toBe('seat-b');
  });
});

describe('Kingdom Wars Yue Jin, Dauntless', () => {
  const id = 'kingdomWars:dauntless';
  const sel = (step: string, eligibleIds: string[], seatId = 'seat-a'): PendingSelection => ({
    id: 'sel', seatId, reason: { kind: 'ability', owner: general('seat-b', id), abilityId: id }, of: 'cards', eligibleIds, min: 1, max: 1,
    then: { kind: 'skill-step', step: { kind: 'SkillStepEffect', owner: general('seat-b', id), step, data: { victim: 'seat-a' } } }, onCancel: [],
  });
  const ask = (kingdoms: Record<string, 'Wei' | 'Shu' | 'Wu' | 'Qun'>, hand: CardInstance[]) =>
    ({ ...asking(table({ 'seat-a:hand': hand }, { kingdoms }), id, 'seat-b') });

  it('is used against a non-ally while a Basic card is spare (below Dodge), else declined', () => {
    expect(picked(decide(ask({ 'seat-a': 'Wei', 'seat-b': 'Shu' }, [card('b1', 'sha')])))).toBe('use');
    expect(picked(decide(ask({ 'seat-a': 'Wei', 'seat-b': 'Wei' }, [card('b1', 'sha')])))).toBe('decline');
    expect(picked(decide(ask({ 'seat-a': 'Wei', 'seat-b': 'Shu' }, [card('b1', 'shan')])))).toBe('decline');
    expect(picked(decide(ask({ 'seat-a': 'Wei', 'seat-b': 'Shu' }, [card('t1', 'dismantle')])))).toBe('decline');
  });

  it('discards a card of her own pick; as the victim discards a spare Equipment card or takes the damage', () => {
    const s = table({ 'seat-a:hand': [card('b1', 'shan'), card('b2', 'sha')], 'seat-a:equip': [card('e1', 'crossbow')] });
    expect(decide({ ...s, pendingSelection: sel('discarded', ['b1', 'b2']) })).toMatchObject({ kind: 'SelectAction', ids: [expect.stringMatching(/^b[12]$/)] });
    const low = { ...s, seats: s.seats.map((x) => (x.id === 'seat-a' ? { ...x, combinedHp: 1 } : x)), pendingSelection: sel('paid', ['e1']) };
    expect(decide(low)).toMatchObject({ kind: 'SelectAction', ids: ['e1'] });
  });
});

describe('Kingdom Wars Tian Feng, Deathly Counsel', () => {
  const id = 'kingdomWars:deathly-counsel';
  it('is used only when a non-ally has a hand or equipment card', () => {
    const foes = { kingdoms: { 'seat-b': 'Wei', 'seat-c': 'Wei', 'seat-d': 'Wei' } } as const;
    expect(picked(decide(asking(table({ 'seat-b:hand': [card('b1', 'sha')] }, { kingdoms: { 'seat-a': 'Qun' } }), id)))).toBe('use');
    expect(picked(decide(asking(table({ 'seat-b:equip': [card('cb', 'crossbow')] }, { kingdoms: { 'seat-a': 'Qun' } }), id)))).toBe('use');
    expect(picked(decide(asking(table({}, foes), id)))).toBe('decline');
    // Only an ally has cards: declines.
    const allied = table({ 'seat-b:hand': [card('b1', 'sha')] }, { kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Wu' } });
    expect(picked(decide(asking(allied, id)))).toBe('decline');
  });

  it('picks a non-ally seat, then its first offered card', () => {
    const seats = ['seat-b', 'seat-c'].map((seatId) => ({ id: seatId, shows: { kind: 'seat' as const, seatId }, effects: [] }));
    const base = table({}, { kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Shu' } });
    const ask = (options: PendingChoice['options']): GameState => ({ ...base, pendingChoice: { id: 'p', seatId: 'seat-a', verb: 'pick', reason: { kind: 'ability', owner: general('seat-a', id), abilityId: id }, options } });
    expect(picked(decide(ask(seats)))).toBe('seat-c');
    const cards = [card('e1', 'crossbow'), card('e2', 'black-shield')].map((c) => ({ id: c.instanceId, shows: { kind: 'card' as const, card: c }, effects: [] }));
    expect(picked(decide(ask(cards)))).toBe('e1');
  });
});

describe('Kingdom Wars Kong Rong, Comity', () => {
  const id = 'kingdomWars:comity';
  it('is used only when an ally is alive to take the cards', () => {
    expect(picked(decide(asking(table({}, { kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Wu' } }), id)))).toBe('use');
    expect(picked(decide(asking(table({}, { kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Shu', 'seat-c': 'Shu', 'seat-d': 'Wu' } }), id)))).toBe('decline');
  });

  it('gives the cards to an ally', () => {
    const seats = ['seat-b', 'seat-c'].map((seatId) => ({ id: seatId, shows: { kind: 'seat' as const, seatId }, effects: [] }));
    const base = table({}, { kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Shu', 'seat-c': 'Wei' } });
    const ask: GameState = { ...base, pendingChoice: { id: 'p', seatId: 'seat-a', verb: 'give', reason: { kind: 'ability', owner: general('seat-a', id), abilityId: id }, options: seats } };
    expect(picked(decide(ask))).toBe('seat-c');
  });
});

describe('Kingdom Wars Ma Teng, Call of Valour', () => {
  const id = 'kingdomWars:call-of-valour';
  const pick = (s: GameState) => pickActiveSkill(s, s.seats[0], getLegalActions(s, 'seat-a', registry), registry, 'late');

  it('is used once, in the Play Phase, and not again', () => {
    const s = table({}, { hp: { 'seat-a': 3 }, generals: { 'seat-a': ['kingdomWars:ma-teng', 'filler-meng-huo', true] } });
    const action = pick(s);
    expect(action).toMatchObject({ owner: { skillId: id } });
    expect(pick(act(s, action!))).toBeUndefined();
  });

  it('is kept for later at full HP with no ally of his Kingdom', () => {
    expect(pick(table({}, { generals: { 'seat-a': ['kingdomWars:ma-teng', 'filler-meng-huo', true] } }))).toBeUndefined();
  });
});

describe('Kingdom Wars Ji Ling, Double Edged', () => {
  const id = 'kingdomWars:double-edged';
  const kingdoms = { 'seat-a': 'Wei', 'seat-b': 'Qun', 'seat-c': 'Wu', 'seat-d': 'Qun' } as const;
  // Seat-a's Play Phase begins (no Draw); he holds a K, seat-d (Qun, like seat-b) a 5.
  const starting = (mine = 13): GameState => {
    const t = table({ 'seat-a:hand': [card('k', 'peach', 'heart', mine)], 'seat-d:hand': [card('x', 'shan', 'spade', 5)] }, { kingdoms, hp: { 'seat-b': 2 }, generals: { 'seat-a': ['kingdomWars:ji-ling', 'filler-meng-huo', true] } });
    return advanceToDecision({ ...t, phase: 'Draw', turn: { ...t.turn, flags: { skipDraw: true } } }, ctx).state;
  };
  // Every decision made by the bots until nothing is pending.
  const played = (s: GameState): GameState => {
    for (let i = 0; i < 20 && (s.pendingChoice || s.pendingSelection || s.pendingResponse); i++) s = act(s, decide(s));
    return s;
  };

  it('with a high card, uses it, competes, and aims the Sha at the weakest non-ally of the loser’s Kingdom', () => {
    const s = starting();
    expect(s.pendingChoice?.reason).toMatchObject({ abilityId: id });
    expect(picked(decide(s))).toBe('use');
    const done = played(s);
    expect(done.log.find((e) => e.kind === 'CardPlayedEvent')).toMatchObject({ seatId: 'seat-a', card: { as: 'sha' }, targets: [{ seatId: 'seat-b' }] });
    expect(done.seats.find((x) => x.id === 'seat-b')!.combinedHp).toBe(1);
  });

  it('declines without a high card', () => {
    expect(picked(decide(starting(6)))).toBe('decline');
  });
});

describe('Kingdom Wars Zou Shi', () => {
  // The bot leaves both her active skills alone (legal: they are optional); a hidden Zou Shi plays on hidden.
  it.each([true, false])('never uses Femme Fatale or Impetus for Conflicts (revealed: %s)', (revealed) => {
    let s = table({ 'seat-a:hand': [card('e1', 'red-hare'), card('e2', 'axe')] }, { generals: { 'seat-a': ['kingdomWars:zou-shi', 'filler-meng-huo', revealed] } });
    expect(getLegalActions(s, 'seat-a', registry).some((a) => a.kind === 'UseSkillAction')).toBe(true);
    for (let i = 0; i < 10 && s.turn.ownerSeatId === 'seat-a' && s.phase === 'Play' && actor(s) === 'seat-a'; i++) {
      const action = decide(s);
      expect(action.kind).not.toBe('UseSkillAction');
      s = act(s, action);
    }
  });
});

describe('Cao Zhi (OKF 2011)', () => {
  const caoZhi = { generals: { 'seat-a': ['cao-zhi', 'filler-dong-zhuo'] as [string, string] } };

  it('never turns face down for a Wine boost: the flip costs his next turn', () => {
    const s = table({ 'seat-a:hand': [card('s1', 'sha', 'heart')] }, caoZhi);
    expect(getLegalActions(s, 'seat-a', registry).some((a) => a.kind === 'UseConversionAction')).toBe(true);
    expect(decide(s).kind).not.toBe('UseConversionAction');
  });

  it('saves himself in his own dying round with Wine Poems when he holds nothing else', () => {
    const open: GameState = {
      ...table({}, { ...caoZhi, hp: { 'seat-a': 0 } }),
      pendingResponse: {
        id: 'dying', respondingSeatId: 'seat-a', allowedActionKinds: ['RespondAction', 'PassAction'], allowedCardIds: ['peach', 'wine'],
        context: { effect: { kind: 'DyingEffect', seatId: 'seat-a', order: ['seat-a'], rescueCardIds: { any: ['peach'], self: ['wine'] } } },
        reason: { kind: 'dying', seatId: 'seat-a' },
      } as unknown as GameState['pendingResponse'],
    };
    const options = getLegalActions(open, 'seat-a', registry);
    expect(options.some((a) => a.kind === 'UseConversionAction')).toBe(true);
    expect(decide(open).kind).toBe('UseConversionAction');
  });
});

describe('Galloping General (Cao Zhang)', () => {
  const choosing = (hand: CardInstance[], opts: Parameters<typeof table>[1] = {}): GameState => ({
    ...table({ 'seat-a:hand': hand }, { seats: 6, ...opts }),
    pendingChoice: {
      id: 'g', seatId: 'seat-a', verb: 'pick',
      reason: { kind: 'ability', owner: general('seat-a', 'galloping-general'), abilityId: 'galloping-general' },
      options: [
        { id: 'galloping-more', shows: { kind: 'label', text: 'more' }, effects: [] },
        { id: 'galloping-less', shows: { kind: 'label', text: 'less' }, effects: [] },
        { id: 'decline', shows: { kind: 'decline' }, effects: [] },
      ],
    },
  });
  it('takes the fewer-card option with 2 Sha and a foe out of reach', () => {
    expect(picked(decide(choosing([card('s1', 'sha'), card('s2', 'sha')])))).toBe('galloping-less');
  });
  it('takes the extra card with no Sha, and declines with a single Sha', () => {
    expect(picked(decide(choosing([card('x', 'shan')])))).toBe('galloping-more');
    expect(picked(decide(choosing([card('s1', 'sha'), card('x', 'shan')])))).toBe('decline');
  });
});

describe('Xun You (Element of Surprise, Wisdom and Foolishness)', () => {
  const xy = { generals: { 'seat-a': ['xun-you', 'filler-dong-zhuo'] as [string, string] }, kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Shu', 'seat-c': 'Wu', 'seat-d': 'Qun' } as const };
  const toolChoice = (ids: string[]): GameState => ({
    ...table({}, xy),
    pendingChoice: {
      id: 't', seatId: 'seat-a', verb: 'pick',
      reason: { kind: 'ability', owner: general('seat-a', 'element-of-surprise'), abilityId: 'element-of-surprise' },
      options: [...ids.map((id) => ({ id: `tool/${id}`, shows: { kind: 'label' as const, text: id }, effects: [] })), { id: 'decline', shows: { kind: 'decline' as const }, effects: [] }],
    },
  });
  it('uses Wisdom and Foolishness whenever asked', () => {
    expect(picked(decide(asking(table({}, xy), 'wisdom-and-foolishness')))).toBe('use');
  });
  it('picks Barbarians against many foes, else Draw Two', () => {
    expect(picked(decide(toolChoice(['barbarians', 'duel', 'draw-two'])))).toBe('tool/barbarians');
    expect(picked(decide(toolChoice(['draw-two'])))).toBe('tool/draw-two');
  });
  it('starts the skill only with 3 or more hand cards', () => {
    const three = table({ 'seat-a:hand': [card('a', 'shan'), card('b', 'shan'), card('c', 'shan')] }, xy);
    const two = table({ 'seat-a:hand': [card('a', 'shan'), card('b', 'shan')] }, xy);
    expect(picked(decide(three))).toBe('UseSkillAction');
    expect(picked(decide(two))).not.toBe('UseSkillAction');
  });
});

describe('Wang Yi (Chastity, Secret Plan)', () => {
  const wy = { generals: { 'seat-a': ['wang-yi', 'filler-dong-zhuo'] as [string, string] }, kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Wu', 'seat-d': 'Qun' } as const };
  const judging = (card1: CardInstance): GameState => ({
    ...asking(table({}, wy), 'chastity'),
    judgmentView: { seatId: 'seat-a', reader: { kind: 'skill', owner: general('seat-a', 'secret-plan') }, card: card1, changes: [], settled: false, rounds: 0 },
  });
  it('flips a second card only when the first is bad for her', () => {
    expect(picked(decide(judging(card('b', 'sha', 'club', 5))))).toBe('decline');
    expect(picked(decide(judging(card('r', 'sha', 'heart', 5))))).toBe('use');
  });
  it('uses Secret Plan, and gives the cards to the ally with the fewest hand cards', () => {
    expect(picked(decide(asking(table({}, wy), 'secret-plan')))).toBe('use');
    const give: GameState = {
      ...table({ 'seat-a:hand': [card('x', 'shan'), card('y', 'shan')], 'seat-b:hand': [card('z', 'shan')] }, wy),
      pendingChoice: {
        id: 'g', seatId: 'seat-a', verb: 'give',
        reason: { kind: 'ability', owner: general('seat-a', 'secret-plan'), abilityId: 'secret-plan' },
        options: ['seat-a', 'seat-b', 'seat-c', 'seat-d'].map((id) => ({ id, shows: { kind: 'seat' as const, seatId: id }, effects: [] })),
      },
    };
    expect(picked(decide(give))).toBe('seat-b');
  });
});

describe('Ma Dai (Sneak Attack)', () => {
  const kingdoms = { 'seat-a': 'Shu', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Qun' } as const;
  const asked = (hp: number, targetId = 'seat-b') => asking(table({}, { generals: { 'seat-a': ['ma-dai', 'filler-dong-zhuo'] as [string, string] }, kingdoms, hp: { [targetId]: hp } }), 'sneak-attack', targetId);
  it('uses it on a foe who would survive the damage, not on one it would kill, nor on an ally', () => {
    expect(picked(decide(asked(4)))).toBe('use');
    expect(picked(decide(asked(1)))).toBe('decline');
    expect(picked(decide(asked(4, 'seat-c')))).toBe('decline');
  });
});

describe('Liao Hua (Aspiration)', () => {
  it('uses Aspiration whenever asked', () => {
    expect(picked(decide(asking(table({}, { generals: { 'seat-a': ['liao-hua', 'filler-dong-zhuo'] as [string, string] } }), 'aspiration')))).toBe('use');
  });
});

describe('Guan Xing and Zhang Bao (Paternal Souls)', () => {
  it('uses Paternal Souls whenever asked', () => {
    expect(picked(decide(asking(table({}, { generals: { 'seat-a': ['guan-xing-and-zhang-bao', 'filler-dong-zhuo'] as [string, string] } }), 'paternal-souls')))).toBe('use');
  });
});

describe('Bu Lianshi (Pity, Memory)', () => {
  const kingdoms = { 'seat-a': 'Wu', 'seat-b': 'Wu', 'seat-c': 'Wei', 'seat-d': 'Qun' } as const;
  const bl = { generals: { 'seat-a': ['bu-lianshi', 'filler-dong-zhuo'] as [string, string] }, kingdoms };
  const selecting = (step: string, ids: string[], cards: Parameters<typeof table>[0] = {}): GameState => ({
    ...table(cards, bl),
    pendingSelection: {
      id: 's', seatId: 'seat-a', reason: { kind: 'ability', owner: general('seat-a', 'pity'), abilityId: 'pity' }, of: 'seats', eligibleIds: ids, min: 1, max: 1,
      then: { kind: 'skill-step', step: { kind: 'SkillStepEffect', owner: general('seat-a', 'pity'), step } } as never,
    } as never,
  });
  it('Pity: the first pick is the ally with the fewest cards, the second the foe with the most', () => {
    const cards = { 'seat-b:hand': [card('b1', 'shan')], 'seat-c:hand': [card('c1', 'shan'), card('c2', 'shan'), card('c3', 'shan')], 'seat-d:hand': [card('d1', 'shan'), card('d2', 'shan')] };
    expect(picked(decide(selecting('first', ['seat-b', 'seat-c', 'seat-d'], cards)))).toEqual(['seat-b']);
    expect(picked(decide(selecting('second', ['seat-c', 'seat-d'], cards)))).toEqual(['seat-c']);
  });
  it('Memory: gives to the hurt ally, else an ally, never to a foe', () => {
    const choosing = (hp: number): GameState => ({
      ...table({}, { ...bl, hp: { 'seat-b': hp } }),
      pendingChoice: {
        id: 'm', seatId: 'seat-a', verb: 'give', reason: { kind: 'ability', owner: general('seat-a', 'memory'), abilityId: 'memory' },
        options: [...['seat-b', 'seat-c', 'seat-d'].map((id) => ({ id, shows: { kind: 'seat' as const, seatId: id }, effects: [] })), { id: 'decline', shows: { kind: 'decline' as const }, effects: [] }],
      },
    });
    expect(picked(decide(choosing(2)))).toBe('seat-b');
    const noAlly: GameState = { ...choosing(2), pendingChoice: { ...choosing(2).pendingChoice!, options: choosing(2).pendingChoice!.options.filter((o) => o.id !== 'seat-b') } };
    expect(picked(decide(noAlly))).toBe('decline');
  });
});

describe('Cheng Pu (Strong Wine)', () => {
  const cp = { generals: { 'seat-a': ['cheng-pu', 'filler-dong-zhuo'] as [string, string] }, kingdoms: { 'seat-a': 'Wu', 'seat-b': 'Wu', 'seat-c': 'Wei', 'seat-d': 'Qun' } as const };
  it('pours a token for an ally or himself, not for a foe', () => {
    expect(picked(decide(asking(table({}, cp), 'strong-wine', 'seat-b')))).toBe('use');
    expect(picked(decide(asking(table({}, cp), 'strong-wine', 'seat-c')))).toBe('decline');
  });
});

describe('Han Dang (Horsebow, Relief)', () => {
  const kingdoms = { 'seat-a': 'Wu', 'seat-b': 'Wu', 'seat-c': 'Wei', 'seat-d': 'Qun' } as const;
  const hd = { generals: { 'seat-a': ['han-dang', 'filler-dong-zhuo'] as [string, string] }, kingdoms };
  const reliefChoice = (targetId: string): GameState => ({
    ...table({}, hd),
    pendingChoice: {
      id: 'r', seatId: 'seat-a', verb: 'pick', reason: { kind: 'ability', owner: general('seat-a', 'relief'), abilityId: 'relief', targetSeatId: targetId },
      options: [{ id: 'w1', shows: { kind: 'label', text: 'W' }, effects: [] }, { id: 'relief-draw', shows: { kind: 'label', text: 'D' }, effects: [] }],
    },
  });
  it('Relief: lets an ally draw, discards a Weapon against a foe', () => {
    expect(picked(decide(reliefChoice('seat-b')))).toBe('relief-draw');
    expect(picked(decide(reliefChoice('seat-c')))).toBe('w1');
  });
});

describe('Liu Biao (Self Defense)', () => {
  const lb = (hp: number) => asking(table({}, { generals: { 'seat-a': ['liu-biao', 'filler-dong-zhuo'] as [string, string] }, hp: { 'seat-a': hp } }), 'self-defense');
  it('uses it with 2 or more HP lost, keeps the Play Phase with 1', () => {
    expect(picked(decide(lb(2)))).toBe('use');
    expect(picked(decide(lb(3)))).toBe('decline');
  });
  it('keeps the Play Phase one on one, so the game can end', () => {
    const duel = asking(table({}, { seats: 2, generals: { 'seat-a': ['liu-biao', 'filler-dong-zhuo'] }, hp: { 'seat-a': 1 } }), 'self-defense');
    expect(picked(decide(duel))).toBe('decline');
  });
});

describe('Zhu Zhi (Stabilize the Nation)', () => {
  const zz = { generals: { 'seat-a': ['zhu-zhi', 'filler-dong-zhuo'] as [string, string] } };
  const pickSeat = (equip: CardInstance[]): GameState => ({
    ...table({ 'seat-b:equip': equip }, zz),
    pendingSelection: { id: 'sel', seatId: 'seat-a', reason: { kind: 'ability', owner: general('seat-a', 'stabilize-the-nation'), abilityId: 'stabilize-the-nation' }, of: 'seats', eligibleIds: ['seat-b'], min: 1, max: 1, then: { kind: 'give', toSeatIds: [] }, onCancel: [] },
  });
  it("takes back a foe's armor, and leaves a range 1 weapon alone", () => {
    expect(decide(pickSeat([card('a1', 'eight-trigrams')]))).toMatchObject({ ids: ['seat-b'] });
    expect(picked(decide(pickSeat([card('w1', 'crossbow')])))).toBe('CancelSelectionAction');
  });
});

describe('Cao Chong (Weigh the Elephant, Benevolence)', () => {
  const cc = { generals: { 'seat-a': ['cao-chong', 'filler-dong-zhuo'] as [string, string] }, kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Wu', 'seat-d': 'Qun' } as const };
  const withTarget = (s: GameState, targetSeatId: string): GameState => ({ ...s, pendingChoice: { ...s.pendingChoice!, reason: { ...s.pendingChoice!.reason, targetSeatId } as never } });

  it('Weigh the Elephant: always used', () => {
    expect(picked(decide(asking(table({}, cc), 'weigh-the-elephant')))).toBe('use');
  });

  it('Weigh the Elephant: takes the most valuable card that fits, then Done', () => {
    // The revealed cards sit in the public processing zone, where the bot can read what they are.
    const base = table({}, cc);
    const choice: GameState = {
      ...base,
      zones: base.zones.map((z) => (z.kind === 'processing' ? { ...z, cards: [card('s', 'shan', 'spade', 2), card('p', 'peach', 'heart', 4)] } : z)),
      pendingChoice: {
        id: 'w', seatId: 'seat-a', verb: 'pick', reason: { kind: 'ability', owner: general('seat-a', 'weigh-the-elephant'), abilityId: 'weigh-the-elephant' },
        options: [
          { id: 's', shows: { kind: 'card', card: card('s', 'shan', 'spade', 2) }, effects: [] },
          { id: 'p', shows: { kind: 'card', card: card('p', 'peach', 'heart', 4) }, effects: [] },
          { id: 'x', shows: { kind: 'card', card: card('x', 'sha', 'club', 12) }, disabled: true, effects: [] },
          { id: 'done', shows: { kind: 'label', text: 'Done' }, effects: [] },
        ],
      },
    };
    expect(picked(decide(choice))).toBe('p');
    const noneFit: GameState = { ...choice, pendingChoice: { ...choice.pendingChoice!, options: choice.pendingChoice!.options.filter((o) => o.id === 'x' || o.id === 'done') } };
    expect(picked(decide(noneFit))).toBe('done');
  });

  it('Benevolence: saves an ally on the Brink of Death, never a foe', () => {
    const ask = asking(table({ 'seat-a:hand': [card('h', 'shan')] }, cc), 'benevolence');
    expect(picked(decide(withTarget(ask, 'seat-b')))).toBe('use');
    expect(picked(decide(withTarget(ask, 'seat-c')))).toBe('decline');
  });
});

describe('Guo Huai (Refined Strategy)', () => {
  it('uses it whenever offered', () => {
    const gh = { generals: { 'seat-a': ['guo-huai', 'filler-dong-zhuo'] as [string, string] } };
    expect(picked(decide(asking(table({}, gh), 'refined-strategy')))).toBe('use');
  });
});

describe('Man Chong (Corporal Punishment, Defense Strategy)', () => {
  const mc = { generals: { 'seat-a': ['man-chong', 'filler-dong-zhuo'] as [string, string] }, kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Wei', 'seat-c': 'Wu', 'seat-d': 'Qun' } as const };
  const withTarget = (s: GameState, targetSeatId: string): GameState => ({ ...s, pendingChoice: { ...s.pendingChoice!, reason: { ...s.pendingChoice!.reason, targetSeatId } as never } });

  it('Defense Strategy: asks against a foe, not an ally', () => {
    const ask = asking(table({ 'seat-a:hand': [card('h', 'shan')] }, mc), 'defense-strategy');
    expect(picked(decide(withTarget(ask, 'seat-c')))).toBe('use');
    expect(picked(decide(withTarget(ask, 'seat-b')))).toBe('decline');
  });

  const choiceOf = (abilityId: string, ids: [string, string], cards: Record<string, CardInstance[]>): GameState => ({
    ...table(cards, mc),
    pendingChoice: {
      id: 'c', seatId: 'seat-a', verb: 'pick', reason: { kind: 'ability', owner: general('seat-b', abilityId), abilityId },
      options: ids.map((id) => ({ id, shows: { kind: 'label' as const, text: id }, effects: [] })),
    },
  });

  it('the one who must decide discards a spare card of another type, else gives way', () => {
    const spare = choiceOf('defense-strategy', ['defense-discard', 'defense-recover'], { 'seat-a:hand': [card('s1', 'break', 'club', 2)] });
    expect(picked(decide(spare))).toBe('defense-discard');
    const valuable = choiceOf('defense-strategy', ['defense-discard', 'defense-recover'], { 'seat-a:hand': [card('p1', 'peach', 'heart', 2)] });
    expect(picked(decide(valuable))).toBe('defense-recover');
    const corporal = choiceOf('corporal-punishment', ['corporal-discard', 'corporal-flip'], { 'seat-a:hand': [card('p1', 'peach', 'heart', 2)] });
    expect(picked(decide(corporal))).toBe('corporal-flip');
  });
});

describe('Guan Ping (Dragon Roar)', () => {
  const gp = { generals: { 'seat-a': ['guan-ping', 'filler-dong-zhuo'] as [string, string] }, kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Shu', 'seat-c': 'Wu', 'seat-d': 'Qun' } as const };
  const withTarget = (s: GameState, targetSeatId: string): GameState => ({ ...s, pendingChoice: { ...s.pendingChoice!, reason: { ...s.pendingChoice!.reason, targetSeatId } as never } });

  it('uses it for himself or an ally with a spare card, never for a foe', () => {
    const ask = asking(table({ 'seat-a:hand': [card('h', 'break', 'club', 3)] }, gp), 'dragon-roar');
    expect(picked(decide(withTarget(ask, 'seat-a')))).toBe('use');
    expect(picked(decide(withTarget(ask, 'seat-b')))).toBe('use');
    expect(picked(decide(withTarget(ask, 'seat-c')))).toBe('decline');
  });

  it('keeps a Peach rather than spend it', () => {
    const ask = asking(table({ 'seat-a:hand': [card('p', 'peach', 'heart', 3)] }, gp), 'dragon-roar');
    expect(picked(decide(withTarget(ask, 'seat-b')))).toBe('decline');
  });
});

describe('Liu Feng (Fallen Heir)', () => {
  const lf = { generals: { 'seat-a': ['liu-feng', 'filler-dong-zhuo'] as [string, string] }, kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Shu', 'seat-c': 'Wu', 'seat-d': 'Qun' } as const };

  it('is used at the start of his turn', () => {
    expect(picked(decide(asking(table({}, lf), 'fallen-heir')))).toBe('use');
  });
});

describe('Jian Yong (Persuade, Ignore Formalities)', () => {
  const jy = { generals: { 'seat-a': ['jian-yong', 'filler-dong-zhuo'] as [string, string] }, kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Shu', 'seat-c': 'Wu', 'seat-d': 'Qun' } as const };

  it('Persuade: with a high card and a foe holding cards', () => {
    expect(picked(decide(asking(table({ 'seat-a:hand': [card('h', 'shan', 'heart', 11)], 'seat-c:hand': [card('c', 'shan', 'club', 2)] }, jy), 'persuade')))).toBe('use');
    expect(picked(decide(asking(table({ 'seat-a:hand': [card('h', 'shan', 'heart', 4)], 'seat-c:hand': [card('c', 'shan', 'club', 2)] }, jy), 'persuade')))).toBe('decline');
  });

  it('Ignore Formalities: always kept', () => {
    expect(picked(decide(asking(table({}, jy), 'ignore-formalities')))).toBe('use');
  });
});

describe('Pan Zhang and Ma Zhong (Seize Weapon)', () => {
  const pz = { generals: { 'seat-a': ['pan-zhang-and-ma-zhong', 'filler-dong-zhuo'] as [string, string] } };
  it('spends a spare card for a Weapon, never a Peach', () => {
    expect(picked(decide(asking(table({ 'seat-a:hand': [card('h', 'break', 'club', 3)] }, pz), 'seize-weapon')))).toBe('use');
    expect(picked(decide(asking(table({ 'seat-a:hand': [card('p', 'peach', 'heart', 3)] }, pz), 'seize-weapon')))).toBe('decline');
  });
});

describe('Zhu Ran (Nerves of Steel)', () => {
  const zr = { generals: { 'seat-a': ['zhu-ran', 'filler-dong-zhuo'] as [string, string] }, kingdoms: { 'seat-a': 'Wu', 'seat-b': 'Wu', 'seat-c': 'Wei', 'seat-d': 'Qun' } as const };
  const onTurnOf = (owner: string, hand: number) => table({ 'seat-a:hand': Array.from({ length: hand }, (_, i) => card(`h${i}`, 'shan', 'heart', 2 + i)) }, { ...zr, owner });

  it('ends a foe\'s turn, never an ally\'s', () => {
    expect(picked(decide(asking(onTurnOf('seat-c', 3), 'nerves-of-steel')))).toBe('use');
    expect(picked(decide(asking(onTurnOf('seat-b', 3), 'nerves-of-steel')))).toBe('decline');
  });

  it('ends his own turn only with little left to play', () => {
    expect(picked(decide(asking(onTurnOf('seat-a', 4), 'nerves-of-steel')))).toBe('decline');
    expect(picked(decide(asking(onTurnOf('seat-a', 1), 'nerves-of-steel')))).toBe('use');
  });
});

describe('Yu Fan (Release Into Abyss, Blunt Words)', () => {
  const yf = { generals: { 'seat-a': ['yu-fan', 'filler-dong-zhuo'] as [string, string] }, kingdoms: { 'seat-a': 'Wu', 'seat-b': 'Wu', 'seat-c': 'Wei', 'seat-d': 'Qun' } as const };
  it('uses both asks', () => {
    expect(picked(decide(asking(table({}, yf), 'release-into-abyss')))).toBe('use');
    expect(picked(decide(asking(table({}, yf), 'blunt-words')))).toBe('use');
  });
});

describe('Empress Fu (Anxious Fear, Plead)', () => {
  const ef = { generals: { 'seat-a': ['empress-fu', 'filler-dong-zhuo'] as [string, string] }, kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Qun', 'seat-c': 'Wei', 'seat-d': 'Wu' } as const };
  it('Anxious Fear: against a foe whose turn starts, with a high card', () => {
    const hand = { 'seat-a:hand': [card('h', 'shan', 'heart', 11)] };
    expect(picked(decide(asking(table(hand, { ...ef, owner: 'seat-c' }), 'anxious-fear')))).toBe('use');
    expect(picked(decide(asking(table(hand, { ...ef, owner: 'seat-b' }), 'anxious-fear')))).toBe('decline');
    expect(picked(decide(asking(table({ 'seat-a:hand': [card('h', 'shan', 'heart', 4)] }, { ...ef, owner: 'seat-c' }), 'anxious-fear')))).toBe('decline');
  });
  it('Plead: always asked for', () => {
    expect(picked(decide(asking(table({}, ef), 'plead')))).toBe('use');
  });
});

describe('Li Ru (Vanishing Act, Extermination, Burn the City)', () => {
  const lr = { generals: { 'seat-a': ['li-ru', 'filler-dong-zhuo'] as [string, string] }, kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Qun', 'seat-c': 'Wei', 'seat-d': 'Wu' } as const };
  const withTarget = (s: GameState, targetSeatId: string): GameState => ({ ...s, pendingChoice: { ...s.pendingChoice!, reason: { ...s.pendingChoice!.reason, targetSeatId } as never } });
  it('Vanishing Act: only against a non-ally', () => {
    const ask = asking(table({}, lr), 'vanishing-act');
    expect(picked(decide(withTarget(ask, 'seat-c')))).toBe('use');
    expect(picked(decide(withTarget(ask, 'seat-b')))).toBe('decline');
  });
  it('Extermination: always asked for', () => {
    expect(picked(decide(asking(table({}, lr), 'extermination')))).toBe('use');
  });
});

describe('Kingdom Wars Jiang Wan and Fei Yi', () => {
  it('Quiet Growth is always used', () => {
    expect(picked(decide(asking(table(), 'kingdomWars:quiet-growth')))).toBe('use');
  });

  it('Keep the Realm is used for himself and an ally, never for anyone else', () => {
    const s = table({}, { kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Qun' } });
    const asked = (target: string) => picked(decide(asking(s, 'kingdomWars:keep-the-realm', target)));
    expect(['seat-a', 'seat-b', 'seat-c', 'seat-d'].map(asked)).toEqual(['use', 'decline', 'use', 'decline']);
  });
});

describe('Kingdom Wars Xu Sheng, Decoy Walls', () => {
  const id = 'kingdomWars:decoy-walls';
  // seat-d's Sha at `target`; Xu Sheng is seat-a, his mate seat-c.
  const shaAt = (target: string): GameState => {
    const s = table(
      { 'seat-d:hand': [card('s', 'sha')], 'seat-d:equip': [card('lb', 'longbow', 'heart', 5)], 'seat-a:hand': [card('a1', 'peach', 'heart')], 'seat-c:hand': [card('c1', 'peach', 'heart'), card('c2', 'steal')], drawPile: [card('d1', 'shan', 'heart')] },
      { owner: 'seat-d', generals: { 'seat-a': ['kingdomWars:xu-sheng', 'filler-meng-huo'] }, kingdoms: { 'seat-a': 'Wu', 'seat-b': 'Wei', 'seat-c': 'Wu', 'seat-d': 'Qun' } }
    );
    return act(s, { kind: 'PlayCardAction', seatId: 'seat-d', cardInstanceId: 's', targets: [{ kind: 'seat', seatId: target }] });
  };

  it('is used for himself and an ally, never for anyone else', () => {
    expect(['seat-a', 'seat-c'].map((target) => picked(decide(shaAt(target))))).toEqual(['use', 'use']);
    expect(['seat-b', 'seat-d'].map((target) => picked(decide(asking(shaAt('seat-a'), id, target))))).toEqual(['decline', 'decline']);
  });

  it('the target discards its least useful card', () => {
    const s = act(shaAt('seat-c'), decide(shaAt('seat-c')));
    expect(s.pendingSelection).toMatchObject({ seatId: 'seat-c', eligibleIds: ['c1', 'c2', 'd1'] });
    expect(picked(decide(s))).toEqual(['c2']);
  });
});

describe('Kingdom Wars Yu Ji, Thousand Illusions', () => {
  const id = 'kingdomWars:thousand-illusions';
  // `user` plays `c` (at `target`, if it names one); Yu Ji is seat-a with 2 Illusions, his mate seat-c.
  const played = (c: CardInstance, user: string, target: string | null, cards: Record<string, CardInstance[]> = {}): GameState => {
    const s = table(
      { [`${user}:hand`]: [c], [`${user}:equip`]: [card('lb', 'longbow', 'heart', 5)], 'seat-a:stash': [card('i1', 'sha', 'heart'), card('i2', 'sha', 'club')], ...cards },
      { owner: user, generals: { 'seat-a': ['kingdomWars:yu-ji', 'filler-jia-xu'] }, kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Wei', 'seat-c': 'Qun', 'seat-d': 'Wu' }, hp: { 'seat-c': 2 } }
    );
    const next = act(s, { kind: 'PlayCardAction', seatId: user, cardInstanceId: c.instanceId, targets: target ? [{ kind: 'seat', seatId: target }] : [] });
    expect(next.pendingChoice!.reason).toMatchObject({ abilityId: id, cardId: c.definitionId });
    return next;
  };

  it('always takes a free Illusion', () => {
    const s = played(card('s', 'sha'), 'seat-d', 'seat-c');
    const reason = { ...s.pendingChoice!.reason } as { cardId?: string };
    delete reason.cardId;
    expect(picked(decide({ ...s, pendingChoice: { ...s.pendingChoice!, reason: reason as never } }))).toBe('use');
  });

  it('spends one on a harmful card at himself or an ally, and picks an Illusion', () => {
    const s = played(card('s', 'sha'), 'seat-d', 'seat-c');
    expect(picked(decide(s))).toBe('use');
    expect(picked(decide(played(card('du', 'duel', 'heart'), 'seat-d', 'seat-a')))).toBe('use');
    const pick = act(s, decide(s));
    expect(['i1', 'i2']).toContain(picked(decide(pick)));
  });

  it('never on a card that helps, nor on an ally’s Break', () => {
    const worn = { 'seat-a:equip': [card('w', 'axe', 'diamond', 5)] };
    expect(picked(decide(played(card('p', 'peach', 'heart'), 'seat-c', null)))).toBe('decline');
    expect(picked(decide(played(card('dt', 'draw-two', 'heart'), 'seat-c', null)))).toBe('decline');
    expect(picked(decide(played(card('st', 'break', 'heart'), 'seat-c', 'seat-a', worn)))).toBe('decline');
    expect(picked(decide(played(card('st', 'break', 'heart'), 'seat-d', 'seat-a', worn)))).toBe('use');
  });

  it('nor on a card that armor already stops', () => {
    expect(picked(decide(played(card('s', 'sha', 'spade'), 'seat-d', 'seat-c', { 'seat-c:equip': [card('bs', 'black-shield', 'club', 2)] })))).toBe('decline');
  });
});

describe('Kingdom Wars Empress He', () => {
  const asked = (target: string, hp: number, id = 'kingdomWars:poisoned-wine') => {
    const s = table({ 'seat-a:hand': [card('p', 'peach', 'heart'), card('l', 'lightning')] }, { kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Wei', 'seat-c': 'Qun', 'seat-d': 'Wu' }, hp: { [target]: hp } });
    return picked(decide(asking(s, id, target)));
  };

  it('Poisoned Wine is used on a foe at 1 or 2 HP, never on a healthier one or an ally', () => {
    expect([1, 2, 3, 4].map((hp) => asked('seat-b', hp))).toEqual(['use', 'use', 'decline', 'decline']);
    expect([1, 2].map((hp) => asked('seat-c', hp))).toEqual(['decline', 'decline']);
  });

  it('Poisoned Wine takes the least useful hand card', () => {
    let s = table({ 'seat-a:hand': [card('p', 'peach', 'heart'), card('sh', 'shan', 'heart'), card('s', 'sha')] }, { owner: 'seat-b', generals: { 'seat-a': ['kingdomWars:empress-he', 'filler-jia-xu'] }, kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Wei', 'seat-c': 'Qun', 'seat-d': 'Wu' }, hp: { 'seat-b': 1 } });
    s = advanceToDecision({ ...s, phase: 'Draw' }, ctx).state;
    s = act(s, decide(s));
    expect(s.pendingSelection).toMatchObject({ seatId: 'seat-a', eligibleIds: ['p', 'sh', 's'] });
    expect(picked(decide(s))).toEqual(['s']);
  });

  it('Palace Revolt is always used', () => {
    expect(picked(decide(asking(table(), 'kingdomWars:palace-revolt')))).toBe('use');
  });
});

describe('Kingdom Wars Jiang Qin, Noble Candour', () => {
  const id = 'kingdomWars:noble-candour';
  const own = card('a1', 'shan', 'heart', 2);
  const at = (cards: Record<string, CardInstance[]> = {}, o: Parameters<typeof table>[1] = {}, hidden: string[] = []): GameState => {
    const s = table({ 'seat-a:hand': [own], ...cards }, { generals: { 'seat-a': ['kingdomWars:jiang-qin', 'filler-meng-huo'] }, kingdoms: { 'seat-a': 'Wu', 'seat-b': 'Wu', 'seat-c': 'Shu', 'seat-d': 'Qun' }, ...o });
    return { ...s, seats: s.seats.map((x) => (hidden.includes(x.id) ? { ...x, generals: { main: { ...x.generals!.main, revealed: false }, deputy: x.generals!.deputy } } : x)) };
  };
  const uses = (s: GameState) => {
    const a = decide(s);
    return a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === id;
  };
  const used = (s: GameState) => useSkill(s, id);

  it('is used on a foe holding cards, else on one with a face-down General, never on an ally', () => {
    expect(uses(at({ 'seat-c:hand': [card('c1', 'sha')] }))).toBe(true);
    expect(uses(at({}, {}, ['seat-d']))).toBe(true);
    expect(uses(at({ 'seat-b:hand': [card('b1', 'sha')] }, {}, ['seat-b']))).toBe(false);
    expect(picked(decide(used(at({ 'seat-b:hand': [card('b1', 'sha')], 'seat-d:hand': [card('d1', 'sha')] }, { hp: { 'seat-c': 1 } }, ['seat-c']))))).toEqual(['seat-d']);
    expect(picked(decide(used(at({ 'seat-b:hand': [card('b1', 'sha')] }, {}, ['seat-d']))))).toEqual(['seat-d']);
  });

  it('closes the look at his hand, takes the hand to look at, and discards its best black card', () => {
    let s = used(at({ 'seat-c:hand': [card('c1', 'peach', 'heart'), card('c2', 'crossbow', 'club'), card('c3', 'wine', 'spade'), card('c4', 'lightning', 'spade')] }, {}, ['seat-c']));
    s = act(s, decide(s));
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-c', look: true });
    expect(picked(decide(s))).toBe('done');
    s = act(s, decide(s));
    expect(picked(decide(s))).toBe('look-hand');
    s = act(s, decide(s));
    expect(picked(decide(s))).toBe('c3');
    s = act(s, decide(s));
    expect(s.zones.find((z) => z.id === 'discardPile')!.cards.map((c) => c.instanceId)).toEqual(['c3']);
    expect(uses(s)).toBe(false);
  });

  it('closes a hand with no black card, and a look at Generals', () => {
    const go = (s: GameState, n: number): GameState => (n === 0 ? s : go(act(s, decide(s)), n - 1));
    expect(picked(decide(go(used(at({ 'seat-c:hand': [card('c1', 'peach', 'heart')] })), 2)))).toBe('decline');
    expect(picked(decide(go(used(at({}, {}, ['seat-c'])), 2)))).toBe('done');
  });
});

describe('Kingdom Wars Cao Hong, Guardian Aid', () => {
  const id = 'kingdomWars:guardian-aid';
  const bow = card('bow', 'longbow');
  const allies = { kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Shu', 'seat-c': 'Wei', 'seat-d': 'Qun' } } as const;
  const select = (s: GameState, step: string, of: 'cards' | 'seats', eligibleIds: string[], cancels = true): GameState => ({
    ...s,
    pendingSelection: {
      id: 'sel', seatId: 'seat-a', reason: { kind: 'ability', owner: general('seat-a', id), abilityId: id }, of, eligibleIds, min: 1, max: 1,
      then: { kind: 'skill-step', step: { kind: 'SkillStepEffect', owner: general('seat-a', id), step } }, ...(cancels ? { onCancel: [] } : {}),
    },
  });

  it('is used only for a hand Equipment that fits an ally', () => {
    const asked = (cards: Record<string, CardInstance[]>, o: Parameters<typeof table>[1] = allies) => picked(decide(asking(table(cards, o), id)));
    expect(asked({ 'seat-a:hand': [bow] })).toBe('use');
    expect(asked({ 'seat-a:equip': [bow] })).toBe('decline');
    expect(asked({ 'seat-a:hand': [bow], 'seat-c:equip': [card('w', 'crossbow')] })).toBe('decline');
    expect(asked({ 'seat-a:hand': [bow] }, { kingdoms: { 'seat-a': 'Wei', 'seat-b': 'Shu', 'seat-c': 'Wu', 'seat-d': 'Qun' } })).toBe('decline');
  });

  it('gives that card to that ally', () => {
    const s = table({ 'seat-a:hand': [card('w1', 'crossbow'), card('ar', 'black-shield')], 'seat-a:equip': [bow], 'seat-c:equip': [card('w', 'crossbow')] }, allies);
    expect(picked(decide(select(s, 'receiver', 'cards', ['w1', 'ar', 'bow'])))).toEqual(['ar']);
    expect(picked(decide(select(s, 'place', 'seats', ['seat-a', 'seat-b', 'seat-c', 'seat-d'])))).toEqual(['seat-c']);
  });

  it('discards from a foe only, never from an ally or himself', () => {
    const s = table({ 'seat-b:hand': [card('b1', 'sha')], 'seat-a:hand': [card('a1', 'sha')] }, allies);
    expect(picked(decide(select(s, 'discard', 'seats', ['seat-a', 'seat-b', 'seat-c'])))).toEqual(['seat-b']);
    expect(picked(decide(select(s, 'discard', 'seats', ['seat-a', 'seat-c'])))).toBe('CancelSelectionAction');
    const cards = [card('e1', 'crossbow'), card('e2', 'black-shield')].map((c) => ({ id: c.instanceId, shows: { kind: 'card' as const, card: c }, effects: [] }));
    const choice: PendingChoice = { id: 'p', seatId: 'seat-a', verb: 'discard', reason: { kind: 'ability', owner: general('seat-a', id), abilityId: id, targetSeatId: 'seat-b' }, options: cards };
    expect(picked(decide({ ...s, pendingChoice: choice }))).toBe('e1');
  });
});

describe('Kingdom Wars Li Dian', () => {
  const respect = 'kingdomWars:quiet-respect';
  const grudges = 'kingdomWars:forget-grudges';
  const hand = (n: number, of: string) => Array.from({ length: n }, (_, i) => card(`${of}${i}`, 'shan'));

  it('always uses Quiet Respect, and takes the 2 cards it values most', () => {
    const s = table({ drawPile: [card('l', 'lightning'), card('s', 'sha'), card('p', 'peach', 'heart'), card('d', 'shan', 'diamond'), card('x', 'sha')] });
    expect(picked(decide(asking(s, respect)))).toBe('use');
    const owner = general('seat-a', respect);
    const looking: GameState = { ...s, pendingArrangement: { id: 'a', seatId: 'seat-a', reason: { kind: 'ability', owner, abilityId: respect }, cardInstanceIds: ['l', 's', 'p', 'd'], take: 2 } };
    const action = decide(looking);
    if (action.kind !== 'ArrangeCardsAction') throw new Error(action.kind);
    expect([[...action.taken!].sort(), action.top, [...action.bottom].sort()]).toEqual([['d', 'p'], [], ['l', 's']]);
    expect(act(looking, action).zones.find((z) => z.id === 'seat-a:hand')!.cards).toHaveLength(2);
  });

  it('uses Forget Grudges with an ally always, with a foe only when it holds fewer cards', () => {
    const asked = (mine: number, theirs: number, kingdom: 'Wei' | 'Shu') =>
      picked(decide(asking(table({ 'seat-a:hand': hand(mine, 'a'), 'seat-b:hand': hand(theirs, 'b') }, { kingdoms: { 'seat-b': kingdom, 'seat-c': 'Wu', 'seat-d': 'Qun' } }), grudges, 'seat-b')));
    expect([asked(5, 0, 'Wei'), asked(0, 5, 'Wei')]).toEqual(['use', 'use']);
    expect([asked(1, 3, 'Shu'), asked(3, 3, 'Shu'), asked(4, 1, 'Shu')]).toEqual(['use', 'decline', 'decline']);
  });
});

describe('Kingdom Wars Zang Ba', () => {
  it('uses Bar the River on a foe always, never on an ally or itself', () => {
    const asked = (target: string, kingdom: 'Wei' | 'Shu' = 'Shu') =>
      picked(decide(asking(table({}, { kingdoms: { 'seat-b': kingdom, 'seat-c': 'Wu', 'seat-d': 'Qun' } }), 'kingdomWars:bar-the-river', target)));
    expect([asked('seat-b'), asked('seat-b', 'Wei'), asked('seat-a')]).toEqual(['use', 'decline', 'decline']);
  });
});

describe('Kingdom Wars Chen Wu and Dong Xi', () => {
  const shackles = 'kingdomWars:shared-shackles';
  const fight = 'kingdomWars:fight-to-the-death';
  const at = (cards: Record<string, CardInstance[]> = {}, o: Parameters<typeof table>[1] = {}, chained: string[] = []): GameState => {
    const s = table(cards, { generals: { 'seat-a': ['kingdomWars:chen-wu-and-dong-xi', 'filler-meng-huo'] }, kingdoms: { 'seat-a': 'Wu', 'seat-b': 'Wu', 'seat-c': 'Shu', 'seat-d': 'Qun' }, ...o });
    return { ...s, seats: s.seats.map((x) => (chained.includes(x.id) ? { ...x, chained: true as const } : x)) };
  };
  const uses = (s: GameState) => {
    const a = decide(s);
    return a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === shackles;
  };

  it('uses Shared Shackles on the weakest foe, never on an ally', () => {
    expect(uses(at())).toBe(true);
    const s = useSkill(at({}, { hp: { 'seat-b': 1, 'seat-d': 2 } }), shackles);
    expect(picked(decide(s))).toEqual(['seat-d']);
    expect(uses(at({}, {}, ['seat-c', 'seat-d']))).toBe(false);
    // The last foe cannot be chained: Wu is the only big Kingdom, and he wears Iron Armor.
    expect(uses(at({ 'seat-c:equip': [card('ia', 'iron-armor')] }, {}, ['seat-d']))).toBe(false);
  });

  it('uses Fight to the Death only when more foes than allies would lose a card', () => {
    const hand = (id: string) => ({ [`${id}:hand`]: [card(`${id}1`, 'shan')] });
    const asked = (chained: string[], holding = ['seat-a', 'seat-b', 'seat-c', 'seat-d']) => picked(decide(asking(at(Object.assign({}, ...holding.map(hand)), {}, ['seat-a', ...chained]), fight)));
    expect([asked(['seat-c']), asked(['seat-b', 'seat-c', 'seat-d'])]).toEqual(['use', 'use']);
    expect([asked([]), asked(['seat-b']), asked(['seat-b', 'seat-c'])]).toEqual(['decline', 'decline', 'decline']);
    expect(asked(['seat-c'], ['seat-a', 'seat-b'])).toBe('decline');
  });

  it('discards its own least useful card, a foe’s best worn card and what an ally misses least', () => {
    const cards = { 'seat-a:hand': [card('a1', 'peach', 'heart'), card('a2', 'lightning')], 'seat-b:hand': [card('b1', 'shan')], 'seat-b:equip': [card('b2', 'crossbow')], 'seat-c:hand': [card('c1', 'shan')], 'seat-c:equip': [card('c2', 'crossbow')], 'seat-d:hand': [card('d1', 'shan')] };
    const owner = general('seat-a', fight);
    const start: Effect = { kind: 'SkillStepEffect', owner, step: 'start', data: {} };
    let s = advanceToDecision({ ...at(cards, {}, ['seat-a', 'seat-b', 'seat-c', 'seat-d']), resolutionQueue: [start] }, ctx).state;
    expect(picked(decide(s))).toEqual(['a2']);
    s = act(s, decide(s));
    expect([(s.pendingChoice!.reason as { targetSeatId?: string }).targetSeatId, picked(decide(s))]).toEqual(['seat-b', 'hand']);
    s = act(s, decide(s));
    expect([(s.pendingChoice!.reason as { targetSeatId?: string }).targetSeatId, picked(decide(s))]).toEqual(['seat-c', 'c2']);
  });
});

describe('Kingdom Wars Dong Zhuo', () => {
  const extortion = 'kingdomWars:extortion';
  const collapse = 'kingdomWars:collapse';
  const at = (cards: Record<string, CardInstance[]> = {}, o: Parameters<typeof table>[1] = {}): GameState =>
    table(cards, { generals: { 'seat-a': ['kingdomWars:dong-zhuo', 'filler-meng-huo'] }, kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Qun', 'seat-c': 'Shu', 'seat-d': 'Wei' }, ...o });
  const holding = (letters: string) => Object.fromEntries([...letters].map((x) => [`seat-${x}:hand`, [card(`${x}1`, 'shan')]]));
  const drawing = (count = 2): Effect[] => [{ kind: 'DrawPhaseEffect', seatId: 'seat-a', count }];

  it('uses Extortion when it brings more than the draw and foes lose more than allies', () => {
    const asked = (letters: string, count = 2, o: Parameters<typeof table>[1] = {}) => picked(decide(asking(at(holding(letters), o), extortion, undefined, drawing(count))));
    expect([asked('bcd'), asked('bcd', 3), asked('cd'), asked('bc')]).toEqual(['use', 'decline', 'decline', 'decline']);
    // Two allies and one foe.
    expect(asked('bcd', 2, { kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Qun', 'seat-c': 'Qun', 'seat-d': 'Wei' } })).toBe('decline');
    // An ally rid of a delayed Tool loses nothing.
    const relieved = at({ ...holding('d'), 'seat-b:judgment': [card('b2', 'capture')], 'seat-c:judgment': [card('c2', 'lightning')] }, { kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Qun', 'seat-c': 'Qun', 'seat-d': 'Wei' } });
    expect(picked(decide(asking(relieved, extortion, undefined, drawing(1))))).toBe('use');
    // So does a foe: one with nothing else gains by it, though the card itself counts.
    const jailed = (cards: Record<string, CardInstance[]>) => picked(decide(asking(at({ ...holding('b'), ...cards, 'seat-d:judgment': [card('d2', 'capture')] }), extortion, undefined, drawing(1))));
    expect([jailed({}), jailed(holding('c')), jailed(holding('d')), jailed(holding('cd'))]).toEqual(['decline', 'decline', 'decline', 'use']);
  });

  it('takes a foe’s best worn card, and an ally’s delayed Tool or what it misses least', () => {
    const cards = { 'seat-b:hand': [card('b1', 'shan')], 'seat-b:equip': [card('b2', 'crossbow')], 'seat-b:judgment': [card('b3', 'capture')], 'seat-c:hand': [card('c1', 'shan')], 'seat-c:equip': [card('c2', 'crossbow')], 'seat-c:judgment': [card('c3', 'capture')] };
    const take = (c: Record<string, CardInstance[]>) => advanceToDecision({ ...at(c), phase: 'Draw', resolutionQueue: [{ kind: 'SkillStepEffect', owner: general('seat-a', extortion), step: 'start', data: {} }] }, ctx).state;
    const first = take(cards);
    expect([(first.pendingChoice!.reason as { targetSeatId?: string }).targetSeatId, picked(decide(first))]).toEqual(['seat-b', 'b3']);
    const second = act(first, decide(first));
    expect([(second.pendingChoice!.reason as { targetSeatId?: string }).targetSeatId, picked(decide(second))]).toEqual(['seat-c', 'c2']);
    expect(picked(decide(take({ ...cards, 'seat-b:judgment': [] })))).toBe('hand');
  });

  it('for Collapse lowers max HP while hurt, else loses HP as long as it stays above 1', () => {
    const price = (hp: number, max: number): string => {
      const s = at({}, { hp: { 'seat-a': hp }, maxHp: { 'seat-a': max } });
      const options = ['lose-hp', 'reduce-max-hp'].map((id) => ({ id, shows: { kind: 'label' as const, text: id }, effects: [] }));
      return picked(decide({ ...s, pendingChoice: { id: 'p', seatId: 'seat-a', verb: 'pick', reason: { kind: 'ability', owner: general('seat-a', collapse), abilityId: collapse }, options } })) as string;
    };
    expect([price(7, 7), price(3, 3), price(6, 7), price(2, 2), price(1, 2)]).toEqual(['lose-hp', 'lose-hp', 'reduce-max-hp', 'reduce-max-hp', 'reduce-max-hp']);
  });
});

describe('Kingdom Wars Zhang Ren', () => {
  const pierce = 'kingdomWars:pierce-the-heart';
  const arrowhead = 'kingdomWars:arrowhead';
  const bow = [card('e1', 'crossbow')];
  const at = (deputy: string, cards: Record<string, CardInstance[]> = {}, hp = 4): GameState =>
    table(cards, { generals: { 'seat-a': ['kingdomWars:zhang-ren', 'filler-meng-huo'], 'seat-b': ['filler-xu-huang', deputy] }, kingdoms: { 'seat-a': 'Qun', 'seat-b': 'Wu', 'seat-c': 'Shu', 'seat-d': 'Wei' }, hp: { 'seat-b': hp } });
  const damage = (amount: number): Effect[] => [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: 'seat-a' }, target: { kind: 'seat', seatId: 'seat-b' }, amount, nature: 'normal' } }];
  const asked = (s: GameState, amount = 1) => picked(decide(asking(s, pierce, 'seat-b', damage(amount))));
  const STRONG = 'kingdomWars:lu-meng';
  const WEAK = 'filler-dong-zhuo'; // no skills

  it('pierces when the Deputy or the Equipment is worth more than the damage', () => {
    expect([asked(at('kingdomWars:zhou-yu')), asked(at(WEAK))]).toEqual(['use', 'decline']);
    expect(asked(at('kingdomWars:zhou-yu'), 3)).toBe('decline');
    // The target pays the cheaper price: 1 HP and its one worn card, against 2 damage.
    expect([asked(at('kingdomWars:zhou-yu', { 'seat-b:equip': bow })), asked(at('kingdomWars:zhou-yu', { 'seat-b:equip': bow }), 2)]).toEqual(['use', 'decline']);
    // A face-down Deputy is worth an average one.
    const down = at(WEAK);
    down.seats[1].generals!.deputy!.revealed = false;
    expect(asked(down)).toBe('use');
  });

  it('never when the damage would kill', () => {
    expect([asked(at('kingdomWars:zhou-yu', {}, 1)), asked(at('kingdomWars:zhou-yu', {}, 2))]).toEqual(['decline', 'use']);
    expect(asked(at(STRONG, {}, 2), 2)).toBe('decline');
  });

  it('chosen against, keeps the Deputy only with HP to spare', () => {
    const choosing = (hp: number) => {
      const s = table({ 'seat-a:equip': bow }, { hp: { 'seat-a': hp } });
      const options = ['pierced-discard', 'pierced-remove'].map((id) => ({ id, shows: { kind: 'label' as const, text: id }, effects: [] }));
      return picked(decide({ ...s, pendingChoice: { id: 'p', seatId: 'seat-a', verb: 'pick', reason: { kind: 'ability', owner: general('seat-b', pierce), abilityId: pierce, targetSeatId: 'seat-a' }, options } }));
    };
    expect([choosing(4), choosing(3), choosing(2), choosing(1)]).toEqual(['pierced-discard', 'pierced-discard', 'pierced-remove', 'pierced-remove']);
  });

  it('besieged, gives up the worn card it values least', () => {
    const s = table({ 'seat-a:equip': [card('e1', 'eight-trigrams'), card('e2', 'crossbow')] });
    const selection: PendingSelection = { id: 'p', seatId: 'seat-a', reason: { kind: 'ability', owner: general('seat-b', arrowhead), abilityId: arrowhead }, of: 'cards', eligibleIds: ['e1', 'e2'], min: 1, max: 1, then: { kind: 'discard' } };
    const pick = picked(decide({ ...s, pendingSelection: selection })) as string[];
    expect(pick).toEqual(leastUseful(s, registry, ['e1', 'e2']).slice(0, 1));
  });
});

describe('Kingdom Wars Sun Ce', () => {
  const eagle = 'kingdomWars:eagles-flight';
  it('always draws with Passion and uses Fallen Soul', () => {
    for (const id of ['kingdomWars:passion', 'kingdomWars:fallen-soul']) expect(picked(decide(asking(table(), id)))).toBe('use');
  });

  // seat-a has Eagle's Flight and `mine`; seat-b has Heaven's Justice and `theirs`, and competes unless `byMe`.
  const competing = (mine: number, theirs: number, o: { byMe?: boolean; ally?: boolean; hidden?: boolean } = {}): GameState => {
    const CI = 'kingdomWars:taishi-ci';
    const user = o.byMe ? 'seat-a' : 'seat-b';
    let s = table(
      { 'seat-a:hand': [card('x', 'shan', 'spade', mine)], 'seat-b:hand': [card('y', 'shan', 'spade', theirs)] },
      { owner: user, generals: { 'seat-a': o.byMe ? [CI, 'kingdomWars:sun-ce'] : ['kingdomWars:sun-ce', 'filler-meng-huo'], 'seat-b': o.byMe ? ['filler-xu-huang', 'filler-dong-zhuo'] : [CI, 'filler-dong-zhuo'] }, kingdoms: { 'seat-a': 'Wu', 'seat-b': o.ally ? 'Wu' : 'Wei', 'seat-c': 'Shu', 'seat-d': 'Qun' } }
    );
    const pick = (ids: string[]) => { s = act(s, { kind: 'SelectAction', seatId: s.pendingSelection!.seatId, selectionId: s.pendingSelection!.id, ids }); };
    if (o.hidden) s.seats[0].generals!.main.revealed = false;
    const use = getLegalActions(s, user, registry).find((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'heavens-justice')!;
    s = act(s, use);
    if (s.pendingSelection?.of === 'seats') pick([o.byMe ? 'seat-b' : 'seat-a']);
    pick([o.byMe ? 'x' : 'y']);
    pick([o.byMe ? 'y' : 'x']);
    expect(s.pendingChoice).toMatchObject({ seatId: 'seat-a', verb: 'use', reason: { abilityId: eagle } });
    return s;
  };
  const chosen = (s: GameState) => {
    const first = decide(s);
    return picked(first) === 'use' ? picked(decide(act(s, first))) : 'decline';
  };

  it('changes its Compete number only when 3 more, or 3 less, gives the result it wants', () => {
    // As the target it wins a tie; as the user it needs more.
    expect([[7, 10], [6, 10], [10, 7], [7, 7]].map(([m, t]) => chosen(competing(m, t)))).toEqual(['rank-up', 'decline', 'decline', 'decline']);
    expect([[8, 10], [7, 10], [7, 7], [11, 10]].map(([m, t]) => chosen(competing(m, t, { byMe: true })))).toEqual(['rank-up', 'decline', 'rank-up', 'decline']);
    // Up to 13, no further.
    expect([chosen(competing(12, 13, { byMe: true })), chosen(competing(12, 13))]).toEqual(['decline', 'rank-up']);
  });

  it('lets an ally who competes with it win', () => {
    expect([chosen(competing(9, 8, { ally: true })), chosen(competing(7, 10, { ally: true })), chosen(competing(12, 8, { ally: true }))]).toEqual(['rank-down', 'decline', 'decline']);
  });

  it('decides the same while face down', () => {
    expect([chosen(competing(7, 10, { hidden: true })), chosen(competing(6, 10, { hidden: true }))]).toEqual(['rank-up', 'decline']);
  });
});

describe('Kingdom Wars Ma Dai', () => {
  const sneak = 'kingdomWars:sneak-attack';
  const DAI = 'kingdomWars:ma-dai';
  const picking = (eligibleIds: string[], o: Parameters<typeof table>[1] = {}, cards: Record<string, CardInstance[]> = {}): GameState => {
    const owner = general('seat-a', sneak);
    return {
      ...table(cards, { generals: { 'seat-a': [DAI, 'filler-meng-huo'] }, ...o }),
      pendingSelection: { id: 'p', seatId: 'seat-a', reason: { kind: 'ability', owner, abilityId: sneak }, of: 'seats', eligibleIds, min: 1, max: 1, then: { kind: 'skill-step', step: { kind: 'SkillStepEffect', owner, step: 'picked', data: { colour: 'red' } } } },
    };
  };
  const target = (s: GameState) => (decide(s) as Extract<Action, { kind: 'SelectAction' }>).ids;

  it('always judges, and bars the foe it would attack first', () => {
    expect(picked(decide(asking(table({}, { generals: { 'seat-a': [DAI, 'filler-meng-huo'] } }), sneak)))).toBe('use');
    const kingdoms = { 'seat-a': 'Shu', 'seat-b': 'Shu', 'seat-c': 'Wei', 'seat-d': 'Wei' } as const;
    expect(target(picking(['seat-b', 'seat-c', 'seat-d'], { kingdoms, hp: { 'seat-d': 1 } }))).toEqual(['seat-d']);
  });

  it('with only allies near it takes the one with the fewest hand cards', () => {
    const kingdoms = { 'seat-a': 'Shu', 'seat-b': 'Shu', 'seat-c': 'Wei', 'seat-d': 'Shu' } as const;
    expect(target(picking(['seat-b', 'seat-d'], { kingdoms }, { 'seat-b:hand': [card('x', 'shan'), card('y', 'shan')], 'seat-d:hand': [card('z', 'shan')] }))).toEqual(['seat-d']);
  });

  describe('a bot whose red hand cards are barred', () => {
    const barred = (s: GameState): GameState => ({ ...s, turn: { ...s.turn, flags: { [colourBarredFlag('seat-a', 'red')]: true } } });
    const spear = [card('sp', 'serpent-spear', 'spade', 12)];

    it('fills a two-card pick with a pair the bar allows', () => {
      const sel = { min: 2, barred: [{ colour: 'red' as const, ids: ['r1', 'r2'], freedBy: ['b1'] }] };
      expect([fillSelection(table(), sel, ['r1', 'r2', 'b1']), fillSelection(table(), sel, ['r1', 'b1', 'r2']), fillSelection(table(), { min: 2 }, ['r1', 'r2'])]).toEqual([['r1', 'b1'], ['r1', 'b1'], ['r1', 'r2']]);
    });

    it('uses Serpent Spear with such a pair, and not when that costs a Peach', () => {
      const s = (free: string) => barred(table({ 'seat-a:hand': [card('r1', 'di-lu', 'heart'), card('r2', 'di-lu', 'heart'), card('b1', free, 'spade')], 'seat-a:equip': spear }));
      const spare = (x: GameState) => {
        const use = getLegalActions(x, 'seat-a', registry).find((a): a is Extract<Action, { kind: 'UseConversionAction' }> => a.kind === 'UseConversionAction')!;
        return conversionSpare(x, x.seats[0], use, registry);
      };
      expect([spare(s('di-lu')), spare(s('peach'))]).toEqual([true, false]);
      const use = getLegalActions(s('di-lu'), 'seat-a', registry).find((a) => a.kind === 'UseConversionAction')!;
      const open = act(s('di-lu'), use);
      expect(act(open, decide(open)).pendingSelection ?? null).toBeNull();
    });

    it('counts only the Sha it may play', () => {
      const hand = [card('r1', 'sha', 'heart'), card('b1', 'sha', 'spade')];
      const s = table({ 'seat-a:hand': hand });
      expect([barred(s), s].map((x) => playableSha(x, x.seats[0], registry))).toEqual([1, 2]);
    });
  });
});

describe('Kingdom Wars Lady Mi', () => {
  const [gentle, heir, bold] = ['kingdomWars:gentlewoman', 'kingdomWars:save-the-heir', 'kingdomWars:bold-resolve'];
  const mi = (o: { hp?: number; kingdoms?: Record<string, 'Wei' | 'Shu' | 'Wu' | 'Qun'>; cards?: Record<string, CardInstance[]> } = {}) =>
    table({ 'seat-a:hand': [card('k1', 'shan')], ...o.cards }, { hp: { 'seat-a': o.hp ?? 2 }, generals: { 'seat-a': ['kingdomWars:mi-fu-ren', 'filler-meng-huo', true] }, kingdoms: { 'seat-a': 'Shu', ...o.kingdoms } });
  const wants = (s: GameState) => pickActiveSkill(s, s.seats[0], getLegalActions(s, 'seat-a', registry), registry, 'early');

  it('Gentlewoman and Bold Resolve are always used', () => {
    for (const id of [gentle, bold]) expect(picked(decide(asking(table(), id)))).toBe('use');
  });

  it('Save the Heir is used when she is hurt, before any other card, and not at full HP', () => {
    expect(wants(mi())).toMatchObject({ owner: { skillId: heir } });
    expect(wants(mi({ hp: 4 }))).toBeUndefined();
  });

  it('gives Bold Resolve to the ally with the most Sha to expect; with no ally, to herself', () => {
    const target = (s: GameState) => picked(decide(useSkill(s, heir)));
    const kingdoms = { 'seat-b': 'Wei', 'seat-c': 'Shu', 'seat-d': 'Qun' } as const;
    expect(target(mi({ kingdoms: { ...kingdoms, 'seat-c': 'Wu' } }))).toEqual(['seat-a']);
    expect(target(mi({ kingdoms }))).toEqual(['seat-c']);
    const two = mi({ kingdoms: { ...kingdoms, 'seat-d': 'Shu' }, cards: { 'seat-d:hand': [card('h1', 'hidden'), card('h2', 'hidden')] } });
    const allied = { ...two, seats: two.seats.map((s) => ({ ...s, ...(s.kingdom === 'Shu' ? { allegiance: 'kingdom' as const } : {}) })) };
    expect(target(allied)).toEqual(['seat-d']);
    // Her side has the skill already: one holder serves the whole Kingdom, so she stays. A foe's does not count.
    const held = (id: string) => ({ ...allied, seats: allied.seats.map((s) => (s.id === id ? { ...s, gainedSkills: [{ slot: 'main' as const, skillId: bold, ofPlayer: true as const }] } : s)) });
    expect([wants(held('seat-d')), wants(held('seat-b'))]).toMatchObject([undefined, { owner: { skillId: heir } }]);
  });
});
