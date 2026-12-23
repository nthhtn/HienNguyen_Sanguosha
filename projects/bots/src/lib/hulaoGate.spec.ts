import type { Action, GameState, PendingChoice, Seat } from 'engine';
import { getLegalActions } from 'engine';
import { HOLD_FIRE, isAlly } from './helpers';
import { hulaoGateAlly, isHulaoGateView } from './hulaoGate';
import { ruleBasedPolicy } from './rule-based';
import { tableRankFor } from './table-rank';
import { act, asking, card, decideWith, picked, registry, table } from './testing';

const rank = tableRankFor(registry);
const decide = (s: GameState): Action => decideWith(ruleBasedPolicy, s);

type CardList = ReturnType<typeof card>[];
interface Game {
  owner?: string;
  hp?: Record<string, number>;
  hands?: Record<string, CardList>;
  equips?: Record<string, CardList>;
  judgment?: CardList;
  retreatD?: boolean;
  skills?: Record<string, string[]>;
}

// seat-a is Lü Bu, seat-b to seat-d the Vanguard, Center and Marshal (seat-d retreating when `retreatD`).
function game(o: Game = {}): GameState {
  const cards: Record<string, CardList> = {};
  for (const [id, hand] of Object.entries(o.hands ?? {})) cards[`${id}:hand`] = hand;
  for (const [id, worn] of Object.entries(o.equips ?? {})) cards[`${id}:equip`] = worn;
  const s = table(cards, { hp: o.hp, owner: o.owner });
  const roles: Record<string, string> = { 'seat-a': 'lubu', 'seat-b': 'vanguard', 'seat-c': 'center', 'seat-d': 'marshal' };
  const seats = s.seats.map(
    (x): Seat => ({
      ...x,
      role: roles[x.id],
      roleRevealed: true as const,
      ...(o.skills?.[x.id] ? { gainedSkills: o.skills[x.id].map((skillId) => ({ slot: 'main' as const, skillId })) } : {}),
      ...(o.retreatD && x.id === 'seat-d' ? { retreat: { turnsLeft: 2 } } : {}),
    }),
  );
  const zones = s.zones.map((z) => (z.id === 'seat-a:judgment' ? { ...z, cards: o.judgment ?? [] } : z));
  return { ...s, seats, zones };
}
const at = (s: GameState, id: string): Seat => s.seats.find((x) => x.id === id)!;
const seatTargets = (a: Action): string[] => ('targets' in a ? a.targets.flatMap((t) => (t.kind === 'seat' ? [t.seatId] : [])) : []);

describe('Hulao Gate sides', () => {
  it('knows the four roles', () => {
    const s = game();
    expect(isHulaoGateView(s, at(s, 'seat-a'))).toBe(true);
    expect(isHulaoGateView(s, at(s, 'seat-c'))).toBe(true);
    expect(isHulaoGateView(s, { ...at(s, 'seat-a'), role: 'landlord' })).toBe(false);
  });

  it('an Ally is a friend of the other Allies in play, never of Lü Bu or a retreating Ally', () => {
    const s = game({ retreatD: true });
    expect(isAlly(at(s, 'seat-b'), at(s, 'seat-c'), s)).toBe(true);
    expect(isAlly(at(s, 'seat-b'), at(s, 'seat-a'), s)).toBe(false);
    expect(isAlly(at(s, 'seat-b'), at(s, 'seat-d'), s)).toBe(false);
    expect(hulaoGateAlly(at(s, 'seat-b'), at(s, 'seat-b'))).toBe(false);
  });

  it('Lü Bu has no friends', () => {
    const s = game();
    for (const id of ['seat-b', 'seat-c', 'seat-d']) expect(isAlly(at(s, 'seat-a'), at(s, id), s)).toBe(false);
  });
});

describe('Hulao Gate target ranking', () => {
  it('an Ally holds fire on a fellow Ally and on a retreating seat, and ranks Lü Bu above them', () => {
    const s = game({ retreatD: true });
    expect(rank(s, at(s, 'seat-b'), at(s, 'seat-c'))).toBe(HOLD_FIRE);
    expect(rank(s, at(s, 'seat-b'), at(s, 'seat-d'))).toBe(HOLD_FIRE);
    expect(rank(s, at(s, 'seat-b'), at(s, 'seat-a'))).toBeGreaterThan(HOLD_FIRE);
  });

  it('Lü Bu ranks an Ally in play above holding fire, and holds fire on a retreating one', () => {
    const s = game({ retreatD: true });
    expect(rank(s, at(s, 'seat-a'), at(s, 'seat-b'))).toBeGreaterThan(HOLD_FIRE);
    expect(rank(s, at(s, 'seat-a'), at(s, 'seat-d'))).toBe(HOLD_FIRE);
  });

  it('a bot Ally aims its Sha at Lü Bu, never at a fellow Ally or a retreating seat', () => {
    const s = game({ owner: 'seat-b', retreatD: true, hands: { 'seat-b': [card('s1', 'sha')] } });
    const action = decide(s);
    expect(action.kind).toBe('PlayCardAction');
    expect(seatTargets(action)).toEqual(['seat-a']);
  });
});

describe('Hulao Gate Divine Halberd', () => {
  it('an unarmed Lü Bu aims one Sha at every Ally in reach, skipping a retreating one', () => {
    const s = game({ retreatD: true, hands: { 'seat-a': [card('s1', 'sha'), card('s2', 'shan')] }, skills: { 'seat-a': ['horsemanship', 'divine-halberd'] } });
    const action = decide(s);
    expect(action.kind).toBe('PlayCardAction');
    expect([...seatTargets(action)].sort()).toEqual(['seat-b', 'seat-c']);
  });

  it('with all three Allies in play, takes three targets', () => {
    const s = game({ hands: { 'seat-a': [card('s1', 'sha'), card('s2', 'shan')] }, skills: { 'seat-a': ['horsemanship', 'divine-halberd'] } });
    expect([...seatTargets(decide(s))].sort()).toEqual(['seat-b', 'seat-c', 'seat-d']);
  });
});

describe('Hulao Gate death penalty', () => {
  const penalty = (s: GameState, withRecover: boolean): GameState => {
    const choice: PendingChoice = {
      id: 'p', seatId: 'seat-b', verb: 'pick', reason: { kind: 'death-penalty' },
      options: [
        ...(withRecover ? [{ id: 'recover', shows: { kind: 'label' as const, text: 'Recover 1 HP' }, effects: [] }] : []),
        { id: 'draw', shows: { kind: 'label', text: 'Draw 1 Card' }, effects: [] },
      ],
    };
    return { ...s, pendingChoice: choice };
  };
  it.each([1, 2, 3])('at %i HP (hurt) recovers', (hp) => {
    expect(picked(decide(penalty(game({ hp: { 'seat-b': hp } }), true)))).toBe('recover');
  });
  it('draws when recovering is not on offer', () => {
    expect(picked(decide(penalty(game(), false)))).toBe('draw');
  });
});

describe('Hulao Gate Asura', () => {
  const asuraAsk = (s: GameState) => asking(s, 'asura');
  const flipped = { 'seat-a': ['horsemanship', 'asura', 'divine-wrath', 'divine-halberd'] };
  it('is used on Supply Shortage with a spare same-suit card', () => {
    const s = game({ skills: flipped, judgment: [card('j1', 'starvation', 'club')], hands: { 'seat-a': [card('h1', 'sha', 'club'), card('h2', 'peach', 'heart')] } });
    expect(picked(decide(asuraAsk(s)))).toBe('use');
  });
  it('is declined when the only same-suit card is a Peach', () => {
    const s = game({ skills: flipped, judgment: [card('j1', 'starvation', 'heart')], hands: { 'seat-a': [card('h1', 'sha', 'club'), card('h2', 'peach', 'heart')] } });
    expect(picked(decide(asuraAsk(s)))).toBe('decline');
  });
  it('is declined with an empty judgment area', () => {
    const s = game({ skills: flipped, hands: { 'seat-a': [card('h1', 'sha', 'club')] } });
    expect(picked(decide(asuraAsk(s)))).toBe('decline');
  });
  it('pays the same-suit card it can best spare, then discards the Supply Shortage', () => {
    const hand = [card('h1', 'peach', 'club'), card('h2', 'sha', 'club'), card('h3', 'shan', 'heart')];
    let s: GameState = { ...game({ skills: flipped, judgment: [card('j1', 'starvation', 'club')], hands: { 'seat-a': hand } }), phase: 'Start' };
    s = {
      ...s,
      pendingSelection: {
        id: 'sel', seatId: 'seat-a', reason: { kind: 'ability', owner: { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: 'asura' }, abilityId: 'asura' }, of: 'cards',
        eligibleIds: ['h1', 'h2'], min: 1, max: 1,
        then: { kind: 'skill-step', step: { kind: 'SkillStepEffect', owner: { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: 'asura' }, step: 'paid', data: {} } }, onCancel: [],
      },
    };
    const pay = decide(s);
    expect(picked(pay)).toEqual(['h2']);
    const afterPay = act(s, pay);
    expect(afterPay.pendingChoice?.verb).toBe('discard');
    expect(picked(decide(afterPay))).toBe('j1');
  });
});

describe('Hulao Gate Reforge', () => {
  const ally = { 'seat-b': ['ally-reforge'] };
  it('reforges a Weapon that is no upgrade over the worn one', () => {
    const s = game({ owner: 'seat-b', skills: ally, hands: { 'seat-b': [card('w1', 'ice-sword'), card('h1', 'shan')] }, equips: { 'seat-b': [card('e1', 'axe')] } });
    const action = decide(s);
    expect(action.kind === 'UseSkillAction' && action.owner.kind === 'general' && action.owner.skillId).toBe('ally-reforge');
    const selecting = act(s, action);
    expect(picked(decide(selecting))).toEqual(['w1']);
  });
  it('equips a Weapon into an empty slot rather than reforging it', () => {
    const s = game({ owner: 'seat-b', skills: ally, hands: { 'seat-b': [card('w1', 'ice-sword')] } });
    const action = decide(s);
    expect(action.kind).toBe('PlayCardAction');
    expect(getLegalActions(s, 'seat-b', registry).some((a) => a.kind === 'UseSkillAction')).toBe(true);
  });
});
