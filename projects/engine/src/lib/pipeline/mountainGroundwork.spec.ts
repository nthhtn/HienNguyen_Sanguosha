import { advanceToDecision, resolve } from './resolve';
import { getActiveSeatId } from '../rules/activeSeat';
import { getLegalActions } from '../rules/legality';
import { heldSkills, skillOf, skillsInPlay } from '../skills/generalSkills';
import { gatherTriggeredSkills } from '../skills/triggers';
import { advancePhaseOrTurn } from '../rules/phaseSequence';
import { conversionActions, conversionCards } from '../rules/legality';
import { redactEventsForSeat, redactStateForSeat } from '../domain/redact';
import { findSkill } from '../registry/lookup';
import type { ContentRegistry, GameModeDefinition, SkillDefinition } from '../registry/types';
import type { GameState } from '../domain/types';
import type { Effect } from './effects';

const stub: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
const card = (instanceId: string, definitionId = 'x') => ({ instanceId, definitionId, suit: 'spade' as const, rank: 7 });

const plain: SkillDefinition = { id: 'plain' };
const quiet: SkillDefinition = { id: 'quiet', compulsory: true };
const lordly: SkillDefinition = { id: 'lordly', lord: true };
const parting: SkillDefinition = {
  id: 'parting', compulsory: true, afterDeath: true,
  triggers: [{ point: 'after:SeatEliminatedEvent', condition: () => true, effect: () => [] }],
};
const living: SkillDefinition = { id: 'living', compulsory: true, triggers: [{ point: 'after:SeatEliminatedEvent', condition: () => true, effect: () => [] }] };
const registry: ContentRegistry = {
  cards: new Map([['x', { id: 'x', name: 'X', category: 'basic', legalPlayTargets: () => [[]], play: () => [] }]]),
  generals: new Map([
    ['g', { id: 'g', kingdom: 'Wei', maxHp: 4, skills: [plain] }],
    ['h', { id: 'h', kingdom: 'Shu', maxHp: 3, gender: 'female', skills: [quiet, lordly, parting, living] }],
  ]),
};

function table(over: Partial<GameState> = {}): GameState {
  const seat = (id: string, index: number) => ({
    id, index, kingdom: 'Wei' as const, eliminated: false,
    generals: { main: { generalDefinitionId: 'g', revealed: true }, deputy: { generalDefinitionId: 'g', revealed: true } },
    combinedHp: 4, maxCombinedHp: 4, hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` }, stash: { zoneId: `${id}:stash` },
  });
  return {
    seats: [seat('a', 0), seat('b', 1), seat('c', 2)], players: [], turn: { turnNumber: 1, ownerSeatId: 'a', extraTurnStack: [] }, phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: [card('d1'), card('d2')] },
      { id: 'discardPile', kind: 'discardPile', cards: [] },
      { id: 'processing', kind: 'processing', cards: [] },
      ...['a', 'b', 'c'].flatMap((id) => [
        { id: `${id}:hand`, kind: 'hand' as const, ownerSeatId: id, cards: id === 'a' ? [card('h1')] : [] },
        { id: `${id}:equip`, kind: 'equip' as const, ownerSeatId: id, cards: [] },
        { id: `${id}:judgment`, kind: 'judgment' as const, ownerSeatId: id, cards: [] },
        { id: `${id}:stash`, kind: 'pile' as const, ownerSeatId: id, cards: id === 'a' ? [card('f1'), card('f2')] : [] },
      ]),
    ],
    pendingResponse: null, log: [], rng: { seed: 1, counter: 0 }, result: null, generalSelection: null,
    ...over,
  };
}
const withSeat = (s: GameState, id: string, patch: object): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
const run = (s: GameState, ...effects: Effect[]) => advanceToDecision({ ...s, resolutionQueue: effects }, { registry, mode: stub }).state;
const ids = (s: GameState, owner: string) => skillsInPlay(s, owner, registry).map((x) => `${x.owner.slot}:${x.skill.id}`);

describe('skill lookup', () => {
  it('finds a skill by id across Generals', () => {
    expect(findSkill(registry, 'quiet')).toBe(quiet);
    expect(findSkill(registry, 'nope')).toBeUndefined();
  });
});

describe('gained skills', () => {
  it('GainSkillEffect adds the skill under the gaining slot, once, and logs it', () => {
    let s = run(table(), { kind: 'GainSkillEffect', seatId: 'a', slot: 'deputy', skillId: 'quiet' });
    s = run(s, { kind: 'GainSkillEffect', seatId: 'a', slot: 'deputy', skillId: 'quiet' });
    expect(s.seats[0].gainedSkills).toEqual([{ slot: 'deputy', skillId: 'quiet' }]);
    expect(ids(s, 'a')).toEqual(['main:plain', 'deputy:plain', 'deputy:quiet']);
    expect(s.log.filter((e) => e.kind === 'SkillGainedEvent')).toHaveLength(1);
  });

  it('a gained compulsory skill is off while its slot is hidden; a gained Lord skill is never in play', () => {
    const hidden = withSeat(table(), 'a', { gainedSkills: [{ slot: 'main', skillId: 'quiet' }, { slot: 'main', skillId: 'lordly' }], generals: { main: { generalDefinitionId: 'g', revealed: false }, deputy: { generalDefinitionId: 'g', revealed: true } } });
    expect(ids(hidden, 'a')).toEqual(['main:plain', 'deputy:plain']);
    const shown = withSeat(table(), 'a', { gainedSkills: [{ slot: 'main', skillId: 'quiet' }, { slot: 'main', skillId: 'lordly' }] });
    expect(ids(shown, 'a')).toEqual(['main:plain', 'deputy:plain', 'main:quiet']);
  });
});

describe('LoseSkillEffect', () => {
  const lose = (skillId: string, slot: 'main' | 'deputy' = 'main'): Effect => ({ kind: 'LoseSkillEffect', seatId: 'a', slot, skillId });
  const gain = (skillId: string, slot: 'main' | 'deputy' = 'main'): Effect => ({ kind: 'GainSkillEffect', seatId: 'a', slot, skillId });
  const at = (slot: 'main' | 'deputy', skillId: string) => ({ kind: 'general' as const, seatId: 'a', slot, skillId });
  const held = (s: GameState, seatId = 'a') => heldSkills(s, seatId, registry).map((x) => `${x.owner.slot}:${x.skill.id}`);
  const losses = (s: GameState) => s.log.filter((e) => e.kind === 'SkillLostEvent');

  it('takes a printed skill of that General alone away, once, and logs it', () => {
    const s = run(table(), lose('plain'), lose('plain'));
    expect(s.seats[0].lostSkills).toEqual([{ slot: 'main', skillId: 'plain' }]);
    expect(losses(s)).toEqual([{ kind: 'SkillLostEvent', seatId: 'a', slot: 'main', skillId: 'plain' }]);
    expect([ids(s, 'a'), held(s)]).toEqual([['deputy:plain'], ['deputy:plain']]);
    expect([ids(s, 'b'), held(s, 'b')]).toEqual([['main:plain', 'deputy:plain'], ['main:plain', 'deputy:plain']]);
    expect(skillOf(s, at('main', 'plain'), registry)).toBeUndefined();
    expect(skillOf(s, at('deputy', 'plain'), registry)).toBe(plain);
  });

  it('takes a gained skill away, with what it recorded', () => {
    const s = run(table(), gain('quiet'), gain('living'), lose('quiet'));
    expect(s.seats[0].gainedSkills).toEqual([{ slot: 'main', skillId: 'living' }]);
    expect(ids(s, 'a')).toEqual(['main:plain', 'deputy:plain', 'main:living']);
    expect(skillOf(s, at('main', 'quiet'), registry)).toBeUndefined();
    expect(run(s, lose('living')).seats[0]).not.toHaveProperty('gainedSkills');
  });

  it('holds when the skill is gained again under that General, for good or for a turn: nothing is logged', () => {
    const lost = run(table(), lose('quiet'));
    const s = run(lost, gain('quiet'), { kind: 'GrantTurnSkillEffect', seatId: 'a', slot: 'main', skillId: 'quiet' });
    expect(s.log).toEqual(lost.log);
    expect([s.seats[0].gainedSkills, s.turn.grantedSkills]).toEqual([undefined, undefined]);
    // The other General may still gain it.
    expect(ids(run(s, gain('quiet', 'deputy')), 'a')).toEqual(['main:plain', 'deputy:plain', 'deputy:quiet']);
  });

  it('takes a skill granted for the turn, and one chosen from a Form, away', () => {
    const granted = run(table(), { kind: 'GrantTurnSkillEffect', seatId: 'a', slot: 'main', skillId: 'quiet' }, lose('quiet'));
    expect(ids(granted, 'a')).toEqual(['main:plain', 'deputy:plain']);
    expect(skillOf(granted, at('main', 'quiet'), registry)).toBeUndefined();
    const form = run(withSeat(table(), 'a', { forms: { slot: 'main', held: ['h'], chosen: { generalId: 'h', skillId: 'quiet' } } }), lose('quiet'));
    expect([ids(form, 'a'), held(form)]).toEqual([['main:plain', 'deputy:plain'], ['main:plain', 'deputy:plain']]);
    expect(skillOf(form, at('main', 'quiet'), registry)).toBeUndefined();
  });

  it('is named to another seat only while that General is face up', () => {
    const s = run(table(), lose('plain'));
    expect(redactStateForSeat(s, 'b').seats[0].lostSkills).toEqual([{ slot: 'main', skillId: 'plain' }]);
    const hidden = withSeat(s, 'a', { generals: { main: { generalDefinitionId: 'g', revealed: false }, deputy: { generalDefinitionId: 'g', revealed: true } } });
    const masked = { slot: 'main', skillId: 'hidden' };
    expect(redactStateForSeat(hidden, 'b').seats[0].lostSkills).toEqual([masked]);
    expect(redactStateForSeat(hidden, 'b').log).toEqual([{ kind: 'SkillLostEvent', seatId: 'a', ...masked }]);
    expect(redactEventsForSeat(hidden, hidden.log, 'b')).toEqual([{ kind: 'SkillLostEvent', seatId: 'a', ...masked }]);
    expect(redactStateForSeat({ ...table(), seats: hidden.seats, resolutionQueue: [lose('quiet')] }, 'b').resolutionQueue).toEqual([{ kind: 'LoseSkillEffect', seatId: 'a', ...masked }]);
    expect(redactStateForSeat(hidden, 'a').seats[0].lostSkills).toEqual([{ slot: 'main', skillId: 'plain' }]);
    expect(redactStateForSeat(table(), 'b').seats[0]).not.toHaveProperty('lostSkills');
  });
});

describe('skills granted for the turn', () => {
  it('GrantTurnSkillEffect adds the skill for this turn only, once, and logs it', () => {
    let s = run(table(), { kind: 'GrantTurnSkillEffect', seatId: 'a', slot: 'main', skillId: 'quiet' });
    s = run(s, { kind: 'GrantTurnSkillEffect', seatId: 'a', slot: 'main', skillId: 'quiet' });
    expect(s.turn.grantedSkills).toEqual([{ seatId: 'a', slot: 'main', skillId: 'quiet' }]);
    expect(ids(s, 'a')).toEqual(['main:plain', 'deputy:plain', 'main:quiet']);
    expect(ids(s, 'b')).toEqual(['main:plain', 'deputy:plain']);
    expect(s.log.filter((e) => e.kind === 'SkillGainedEvent')).toHaveLength(1);
    expect(skillOf(s, { kind: 'general', seatId: 'a', slot: 'main', skillId: 'quiet' }, registry)).toBe(quiet);
  });

  it('the grant is gone when the next turn begins', () => {
    const s = run(table(), { kind: 'GrantTurnSkillEffect', seatId: 'a', slot: 'main', skillId: 'quiet' });
    const next = advancePhaseOrTurn({ ...s, phase: 'End' });
    expect(next.turn.grantedSkills).toBeUndefined();
  });
});

describe('skillOf', () => {
  it('finds a gained skill and the chosen Form’s skill for their owners, not only a General’s own', () => {
    const gained = withSeat(table(), 'a', { gainedSkills: [{ slot: 'main', skillId: 'quiet' }] });
    expect(skillOf(gained, { kind: 'general', seatId: 'a', slot: 'main', skillId: 'quiet' }, registry)).toBe(quiet);
    const borrowed = withSeat(table(), 'a', { forms: { slot: 'deputy', held: ['h'], chosen: { generalId: 'h', skillId: 'quiet' } } });
    expect(skillOf(borrowed, { kind: 'general', seatId: 'a', slot: 'deputy', skillId: 'quiet' }, registry)).toBe(quiet);
    expect(skillOf(table(), { kind: 'general', seatId: 'a', slot: 'main', skillId: 'quiet' }, registry)).toBeUndefined();
  });

  it('finds nothing for a silenced seat, printed skills included', () => {
    const silenced = withSeat(table(), 'a', { silenced: true });
    expect(skillOf(silenced, { kind: 'general', seatId: 'a', slot: 'main', skillId: 'plain' }, registry)).toBeUndefined();
  });
});

describe('a step of a skill the seat no longer holds', () => {
  it('does nothing (Zuo Ci switched Forms, or the General lost it, while the step waited)', () => {
    const s = run(table(), { kind: 'SkillStepEffect', owner: { kind: 'general', seatId: 'a', slot: 'main', skillId: 'quiet' }, step: 'x' });
    expect(s.log).toEqual([]);
    expect(s.resolutionQueue ?? []).toEqual([]);
  });
});

describe('the same skill twice', () => {
  it('a gained skill the seat already holds on its other General adds nothing (skills do not stack)', () => {
    // 'plain' is printed on both Generals of this table; gaining it again changes nothing.
    const s = withSeat(table(), 'a', { gainedSkills: [{ slot: 'main', skillId: 'plain' }] });
    expect(ids(s, 'a')).toEqual(['main:plain', 'deputy:plain']);
    const other: GameState = withSeat(table(), 'a', { gainedSkills: [{ slot: 'main', skillId: 'quiet' }], generals: { main: { generalDefinitionId: 'g', revealed: true }, deputy: { generalDefinitionId: 'h', revealed: true } } });
    // 'quiet' is printed on the Deputy (h): the gain on main is not a second copy.
    expect(ids(other, 'a').filter((x) => x.endsWith(':quiet'))).toEqual(['deputy:quiet']);
  });
});

describe('silenced seats', () => {
  it('SilenceSeatEffect leaves the seat with no skills at all, gained ones included', () => {
    const s = run(withSeat(table(), 'b', { gainedSkills: [{ slot: 'main', skillId: 'quiet' }] }), { kind: 'SilenceSeatEffect', seatId: 'b' });
    expect(s.seats[1].silenced).toBe(true);
    expect(ids(s, 'b')).toEqual([]);
    expect(ids(s, 'a')).toHaveLength(2);
    expect(s.log).toContainEqual({ kind: 'SeatSilencedEvent', seatId: 'b' });
    expect(s.seats[1].silencedSlots).toBeUndefined();
  });

  // seat b: Main g (plain), Deputy h (quiet, parting, living).
  const mixed = () => withSeat(table(), 'b', { generals: { main: { generalDefinitionId: 'g', revealed: true }, deputy: { generalDefinitionId: 'h', revealed: true } } });

  it('a slot silenced: that General’s skills are out; the other General keeps all of its', () => {
    expect(ids(mixed(), 'b')).toEqual(['main:plain', 'deputy:quiet', 'deputy:parting', 'deputy:living']);
    const s = run(mixed(), { kind: 'SilenceSeatEffect', seatId: 'b', slot: 'deputy' });
    expect(s.seats[1].silenced).toBeUndefined();
    expect(s.seats[1].silencedSlots).toEqual(['deputy']);
    expect(ids(s, 'b')).toEqual(['main:plain']);
    expect(s.log).toContainEqual({ kind: 'SeatSilencedEvent', seatId: 'b', slot: 'deputy' });
    expect(skillOf(s, { kind: 'general', seatId: 'b', slot: 'deputy', skillId: 'quiet' }, registry)).toBeUndefined();
    expect(skillOf(s, { kind: 'general', seatId: 'b', slot: 'main', skillId: 'plain' }, registry)).toBe(plain);
  });

  it('the Main silenced leaves the Deputy’s skills; silencing a slot twice logs once', () => {
    let s = run(mixed(), { kind: 'SilenceSeatEffect', seatId: 'b', slot: 'main' });
    s = run(s, { kind: 'SilenceSeatEffect', seatId: 'b', slot: 'main' });
    expect(s.seats[1].silencedSlots).toEqual(['main']);
    expect(ids(s, 'b')).toEqual(['deputy:quiet', 'deputy:parting', 'deputy:living']);
    expect(s.log.filter((e) => e.kind === 'SeatSilencedEvent')).toHaveLength(1);
  });

  it('a skill gained under a silenced slot is out; one gained under the other slot stays', () => {
    const gained = (slot: 'main' | 'deputy') => withSeat(table(), 'b', { gainedSkills: [{ slot, skillId: 'quiet' }], silencedSlots: ['deputy'] });
    expect(ids(gained('deputy'), 'b')).toEqual(['main:plain']);
    expect(ids(gained('main'), 'b')).toEqual(['main:plain', 'main:quiet']);
  });

  it('a Form chosen by a silenced slot is out; one chosen by the other slot stays', () => {
    const form = (slot: 'main' | 'deputy') => withSeat(table(), 'b', { forms: { slot, held: ['h'], chosen: { generalId: 'h', skillId: 'quiet' } }, silencedSlots: ['deputy'] });
    expect(ids(form('deputy'), 'b')).toEqual(['main:plain']);
    expect(ids(form('main'), 'b')).toEqual(['main:plain', 'main:quiet']);
  });

  it('a hidden General of a silenced slot is not offered for reveal by its skills', () => {
    const hidden = withSeat(mixed(), 'b', {
      generals: { main: { generalDefinitionId: 'g', revealed: true }, deputy: { generalDefinitionId: 'h', revealed: false } },
      silencedSlots: ['deputy'],
    });
    expect(skillsInPlay(hidden, 'b', registry, true).filter((x) => x.needsReveal)).toEqual([]);
  });

  it('a dead seat’s afterDeath skill on a silenced slot does not fire', () => {
    const dead = (patch: object) => withSeat(table(), 'b', { eliminated: true, generals: { main: { generalDefinitionId: 'g', revealed: true }, deputy: { generalDefinitionId: 'h', revealed: true } }, ...patch });
    const gathered = (s: GameState) => gatherTriggeredSkills(s, registry, stub, 'after:SeatEliminatedEvent', { kind: 'SeatEliminatedEvent', seatId: 'b' }).map((t) => (t.owner as { skillId: string }).skillId);
    expect(gathered(dead({}))).toContain('parting');
    expect(gathered(dead({ silencedSlots: ['deputy'] }))).not.toContain('parting');
    expect(gathered(dead({ silencedSlots: ['main'] }))).toContain('parting');
  });
});

describe('spare Generals (Forms)', () => {
  const pool = (s: GameState, spare: string[]) => ({ ...s, spareGenerals: spare });

  it('DealSpareGeneralsEffect moves the first ids of the pool to the seat, and logs nothing', () => {
    const s = run(pool(table(), ['g', 'h', 'g2']), { kind: 'DealSpareGeneralsEffect', seatId: 'a', slot: 'main', count: 2 });
    expect(s.seats[0].forms).toEqual({ slot: 'main', held: ['g', 'h'] });
    expect(s.spareGenerals).toEqual(['g2']);
    expect(s.log).toEqual([]);
  });

  it('deals only what the pool holds, and nothing from an empty pool', () => {
    let s = run(pool(table(), ['g']), { kind: 'DealSpareGeneralsEffect', seatId: 'a', slot: 'main', count: 3 });
    expect(s.seats[0].forms?.held).toEqual(['g']);
    s = run(s, { kind: 'DealSpareGeneralsEffect', seatId: 'a', slot: 'main', count: 1 });
    expect(s.seats[0].forms?.held).toEqual(['g']);
  });

  it('a Form deals on top of what is held, keeping the chosen skill', () => {
    const base = withSeat(pool(table(), ['h']), 'a', { forms: { slot: 'main', held: ['g'], chosen: { generalId: 'g', skillId: 'plain' } } });
    const s = run(base, { kind: 'DealSpareGeneralsEffect', seatId: 'a', slot: 'main', count: 1 });
    expect(s.seats[0].forms).toEqual({ slot: 'main', held: ['g', 'h'], chosen: { generalId: 'g', skillId: 'plain' } });
  });

  it('ChooseFormSkillEffect picks the skill, logs it, and puts it in play under the holding slot', () => {
    const base = withSeat(table(), 'a', { forms: { slot: 'deputy', held: ['h'] } });
    const s = run(base, { kind: 'ChooseFormSkillEffect', seatId: 'a', generalId: 'h', skillId: 'quiet' });
    expect(s.seats[0].forms?.chosen).toEqual({ generalId: 'h', skillId: 'quiet' });
    expect(ids(s, 'a')).toEqual(['main:plain', 'deputy:plain', 'deputy:quiet']);
    expect(s.log).toContainEqual({ kind: 'FormChosenEvent', seatId: 'a', generalId: 'h', skillId: 'quiet' });
  });
});

describe('afterDeath skills', () => {
  const dead = (s: GameState) => withSeat(s, 'b', { eliminated: true, generals: { main: { generalDefinitionId: 'h', revealed: true }, deputy: { generalDefinitionId: 'g', revealed: true } } });
  const gathered = (s: GameState, seatId: string) =>
    gatherTriggeredSkills(s, registry, stub, 'after:SeatEliminatedEvent', { kind: 'SeatEliminatedEvent', seatId }).map((t) => (t.owner as { seatId: string; skillId: string }).skillId);

  it('an afterDeath skill is gathered for its own seat’s elimination, and only that', () => {
    const s = dead(table());
    expect(gathered(s, 'b')).toEqual(['parting']);
    expect(gathered(s, 'c')).toEqual([]);
  });

  it('a living seat’s ordinary trigger is still gathered, and a dead seat’s ordinary trigger is not', () => {
    const s = withSeat(dead(table()), 'c', { generals: { main: { generalDefinitionId: 'h', revealed: true }, deputy: { generalDefinitionId: 'g', revealed: true } } });
    // seat c (alive) holds it too: its own trigger is gathered as for any living seat.
    expect(gathered(s, 'b').sort()).toEqual(['living', 'parting', 'parting']);
  });
});

describe('the killer', () => {
  it('a dying round carries killerSeatId to the elimination event', () => {
    const s = withSeat(table(), 'b', { combinedHp: 0 });
    const out = run(s, { kind: 'DyingEffect', seatId: 'b', order: [], rescueCardIds: { any: ['peach'], self: [] }, entering: true, killerSeatId: 'a' });
    expect(out.seats[1].eliminated).toBe(true);
    expect(out.log).toContainEqual({ kind: 'SeatEliminatedEvent', seatId: 'b', killerSeatId: 'a' });
  });

  it('with no killer the event names none', () => {
    const out = run(withSeat(table(), 'b', { combinedHp: 0 }), { kind: 'DyingEffect', seatId: 'b', order: [], rescueCardIds: { any: ['peach'], self: [] }, entering: true });
    expect(out.log).toContainEqual({ kind: 'SeatEliminatedEvent', seatId: 'b' });
  });
});

describe('extra turns', () => {
  it('GrantExtraTurnEffect queues the seat; after its turn play resumes after the grantor', () => {
    const s = run(table(), { kind: 'GrantExtraTurnEffect', seatId: 'c', resumeAfterSeatId: 'a' });
    expect(s.turn.extraTurnStack).toEqual(['c']);
    const extra = advancePhaseOrTurn({ ...s, phase: 'End' });
    expect(extra.turn).toMatchObject({ ownerSeatId: 'c', extraTurnStack: [], resumeAfterSeatId: 'a' });
    const after = advancePhaseOrTurn({ ...s, phase: 'End', turn: extra.turn });
    expect(after.turn.ownerSeatId).toBe('b');
    expect(after.turn.resumeAfterSeatId).toBeUndefined();
  });

  it('with no extra turns the order is as before', () => {
    expect(advancePhaseOrTurn({ ...table(), phase: 'End' }).turn.ownerSeatId).toBe('b');
  });
});

describe('Conversion.from stash', () => {
  it('offers only the stash cards, never the hand', () => {
    const conversion = { id: 'c', as: 'x', cards: 1 as const, from: 'stash' as const, when: 'play' as const };
    expect(conversionCards(table(), 'a', conversion, registry).map((c) => c.instanceId)).toEqual(['f1', 'f2']);
  });

  // 'reach' may be aimed at seat b only while its user's stash holds 2 cards.
  const reach = { id: 'reach', name: 'Reach', category: 'tool' as const, play: () => [], legalPlayTargets: (s: GameState, { seatId }: { seatId: string }) => (s.zones.find((z) => z.id === `${seatId}:stash`)!.cards.length >= 2 ? [[{ kind: 'seat' as const, seatId: 'b' }]] : []) };
  const withStashConversion: ContentRegistry = {
    cards: new Map([...registry.cards, ['reach', reach]]),
    generals: new Map([...registry.generals, ['g', { id: 'g', kingdom: 'Wei', maxHp: 4, skills: [{ id: 'plain', conversions: [{ id: 'c', as: 'reach', cards: 1, from: 'stash', when: 'play' }] }] }]]),
  };

  it('reads the targets with the stash card still in place, on the offer and on the use', () => {
    const ctx = { registry: withStashConversion, mode: stub };
    const [action] = conversionActions(table(), 'a', ctx.registry);
    expect(action?.targets).toEqual([{ kind: 'seat', seatId: 'b' }]);
    const picking = resolve(table(), action, ctx).state;
    expect(picking.pendingSelection?.eligibleIds).toEqual(['f1', 'f2']);
    const used = resolve(picking, { kind: 'SelectAction', seatId: 'a', selectionId: picking.pendingSelection!.id, ids: ['f1'] }, ctx).state;
    expect(used.log).toContainEqual(expect.objectContaining({ kind: 'CardPlayedEvent', seatId: 'a', targets: [{ kind: 'seat', seatId: 'b' }] }));
    expect(used.zones.find((z) => z.id === 'a:stash')!.cards.map((c) => c.instanceId)).toEqual(['f2']);
  });
});

describe('redaction', () => {
  it('hides other seats’ spare Generals (entirely while the holder is hidden), the pool, and a secret choice’s options; the owner sees its own', () => {
    const s: GameState = {
      ...withSeat(table(), 'a', { forms: { slot: 'main', held: ['g', 'h'], chosen: { generalId: 'h', skillId: 'quiet' } } }),
      spareGenerals: ['g'],
      pendingChoice: { id: 'c', seatId: 'a', verb: 'pick', secret: true, reason: { kind: 'ability', owner: { kind: 'general', seatId: 'a', slot: 'main', skillId: 'quiet' }, abilityId: 'quiet' }, options: [{ id: 'o', shows: { kind: 'label', text: 'Secret' }, effects: [] }] },
    };
    const other = redactStateForSeat(s, 'b');
    expect(other.seats[0].forms).toEqual({ slot: 'main', held: ['hidden', 'hidden'], chosen: { generalId: 'h', skillId: 'quiet' } });
    expect(other.spareGenerals).toEqual([]);
    expect(other.pendingChoice?.options).toEqual([]);
    const hiddenHolder = withSeat(s, 'a', { generals: { main: { generalDefinitionId: 'g', revealed: false }, deputy: { generalDefinitionId: 'g', revealed: true } } });
    expect(redactStateForSeat(hiddenHolder, 'b').seats[0].forms).toBeUndefined();
    const mine = redactStateForSeat(s, 'a');
    expect(mine.seats[0].forms?.held).toEqual(['g', 'h']);
    expect(mine.pendingChoice?.options).toHaveLength(1);
    expect(mine.spareGenerals).toEqual([]);
  });
});

describe('a choice left to an eliminated seat (an afterDeath skill asks its player)', () => {
  const owner = { kind: 'general' as const, seatId: 'b', slot: 'main' as const, skillId: 'parting' };
  const choice = (seatId: string) => ({
    id: 'c1', seatId, reason: { kind: 'ability' as const, owner, abilityId: 'parting' }, verb: 'pick' as const,
    options: [{ id: 'main', shows: { kind: 'label' as const, text: 'Main General' }, effects: [] }],
  });
  const dead = withSeat(table(), 'b', { eliminated: true });

  it('the eliminated chooser acts on its own choice, and only on it', () => {
    const s = { ...dead, pendingChoice: choice('b') };
    expect(getActiveSeatId(s)).toBe('b');
    expect(getLegalActions(s, 'b', registry)).toEqual([{ kind: 'ChooseOptionAction', seatId: 'b', choiceId: 'c1', optionId: 'main' }]);
  });

  it('an eliminated seat still never acts on anything else', () => {
    expect(getActiveSeatId(withSeat(dead, 'b', {}))).toBe('a');
    const selecting = { ...dead, pendingSelection: { id: 's1', seatId: 'b', reason: choice('b').reason, of: 'cards' as const, eligibleIds: ['h1'], min: 1, max: 1, then: { kind: 'discard' as const } } };
    expect(getActiveSeatId(selecting as GameState)).toBeNull();
    expect(getLegalActions(selecting as GameState, 'b', registry)).toEqual([]);
    expect(getLegalActions({ ...dead, turn: { ...dead.turn, ownerSeatId: 'b' } }, 'b', registry)).toEqual([]);
    const responding = { ...dead, pendingResponse: { id: 'r1', respondingSeatId: 'b', allowedActionKinds: ['PassAction'], context: { effect: { kind: 'SkipNextEffect' as const } } } } as GameState;
    expect([getActiveSeatId(responding), getLegalActions(responding, 'b', registry)]).toEqual([null, []]);
  });

  it('a choice an eliminated seat is named in, opened by another seat’s skill, waits for no one', () => {
    const others = { ...dead, pendingChoice: { ...choice('b'), reason: { kind: 'ability' as const, owner: { ...owner, seatId: 'a' }, abilityId: 'parting' } } };
    expect(getActiveSeatId(others)).toBeNull();
    expect(getLegalActions(others, 'b', registry)).toEqual([]);
  });
});
