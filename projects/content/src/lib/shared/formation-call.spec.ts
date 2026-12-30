import { defaultActionsFor, redactEventsForSeat, redactStateForSeat } from 'engine';
import type { GameState, Kingdom, SkillDefinition } from 'engine';
import { guozhanMode } from '../modes/guozhan';
import { card, handIds, harness, kwMode, registry, table } from '../generals/skills.testing';
import { FORMATION_CALL_OPTIONS, isFormationCallChoice, withFormationCall } from './formation';
import { skillStep, used } from './skills';
import { formationOf, kingdomHasRoom } from './kingdom';

const h = harness(kwMode);
const wing = withFormationCall({ id: 'wing' }, 'row');
const birds = withFormationCall({ id: 'birds' }, 'siege');

beforeAll(() => {
  registry.generals.set('t-wing', { id: 't-wing', kingdom: 'Wei', maxHp: 4, skills: [wing] });
  registry.generals.set('t-birds', { id: 't-birds', kingdom: 'Wei', maxHp: 4, skills: [birds] });
  registry.generals.set('t-both', { id: 't-both', kingdom: 'Wei', maxHp: 4, skills: [wing, birds] });
  // Two plain pairs with the same HP; the sum of each is odd.
  for (const kingdom of ['Wei', 'Shu'] as const) {
    registry.generals.set(`t-${kingdom}-1`, { id: `t-${kingdom}-1`, kingdom, maxHp: 4, skills: [] });
    registry.generals.set(`t-${kingdom}-2`, { id: `t-${kingdom}-2`, kingdom, maxHp: 3, skills: [] });
  }
});

type Shown = Exclude<Kingdom, 'hidden'>;
// How a seat sits: its Kingdom shown or hidden, a shown or a face-down Ambitionist, or dead (its Generals shown).
type Sits = Shown | `hidden ${Shown}` | 'ambitionist' | 'hidden ambitionist' | 'dead';

// seat-a shows Wei with `main`; the seats after it sit as `others` says.
function seated(others: Sits[], { main = 't-wing', away }: { main?: string; away?: string[] } = {}): GameState {
  const s = table({ drawPile: [1, 2, 3, 4].map((n) => card(`d${n}`, 'sha')) }, { seats: others.length + 1, generals: { 'seat-a': [main, 'filler-dong-zhuo'] } });
  const sits: Sits[] = ['Wei', ...others];
  s.seats.forEach((seat, i) => {
    const how = sits[i];
    const hidden = how.startsWith('hidden');
    const kingdom = (['Wei', 'Shu', 'Wu', 'Qun'] as const).find((k) => how.endsWith(k));
    seat.kingdom = kingdom ?? (how === 'dead' ? 'Qun' : 'Wei');
    seat.eliminated = how === 'dead';
    if (how.endsWith('ambitionist')) seat.allegiance = 'ambitionist';
    else if (!hidden) seat.allegiance = 'kingdom';
    if (hidden) {
      const pair = seat.kingdom === 'Shu' ? 'Shu' : 'Wei';
      seat.generals = { main: { generalDefinitionId: `t-${pair}-1`, revealed: false }, deputy: { generalDefinitionId: `t-${pair}-2`, revealed: false } };
    }
  });
  if (away) s.turn.away = away;
  return s;
}

const optionIds = (s: GameState) => s.pendingChoice!.options.map((o) => o.id);
const asked = (s: GameState) => s.pendingChoice?.seatId ?? null;
const offers = (s: GameState, skillId = 'wing') => h.legal(s, 'seat-a').some((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === skillId);
const patchSeat = (s: GameState, seatId: string, patch: (seat: GameState['seats'][number]) => object): GameState => ({
  ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, ...patch(x) } : x)),
});
const ROW: Sits[] = ['hidden Wei', 'Shu', 'Wu', 'Wu', 'hidden Wei'];

describe('the formation call of a row', () => {
  it('asks outward from the row, and goes on while they join', () => {
    let s = h.useSkill(seated(ROW), 'seat-a', 'wing');
    expect(s.pendingChoice).toMatchObject({
      id: `formation-call/seat-a/seat-b/${s.log.length}`, seatId: 'seat-b', verb: 'pick', secret: true,
      reason: { kind: 'ability', abilityId: 'wing', owner: { seatId: 'seat-a', slot: 'main' }, targetSeatId: 'seat-b' },
    });
    expect(isFormationCallChoice(s.pendingChoice!)).toBe(true);
    expect(optionIds(s)).toEqual(['join-main', 'join-deputy', 'decline']);
    expect(s.pendingChoice!.options.map((o) => o.shows)).toEqual(['Reveal Main General', 'Reveal Deputy General', 'Refuse'].map((text) => ({ kind: 'label', text })));
    s = h.choose(s, 'join-deputy');
    expect(s.seats[1].generals).toMatchObject({ main: { revealed: false }, deputy: { revealed: true } });
    expect(formationOf(s, 'seat-a')).toEqual(['seat-a', 'seat-b']);
    expect(asked(s)).toBe('seat-f'); // seat-c shows Shu, so that side is done
    s = h.choose(s, 'join-main');
    expect(formationOf(s, 'seat-a')).toEqual(['seat-f', 'seat-a', 'seat-b']);
    expect(asked(s)).toBeNull();
    expect(s.resolutionQueue ?? []).toEqual([]);
  });

  it('asks the next one past a player who joined', () => {
    const s = h.useSkill(seated(['hidden Wei', 'hidden Wei', 'Wu', 'Wu', 'Shu']), 'seat-a', 'wing');
    expect(asked(h.choose(s, 'join-main'))).toBe('seat-c');
  });

  it('stops a side at a refusal, and is offered once per Play Phase', () => {
    let s = h.useSkill(seated(['hidden Wei', 'hidden Wei', 'Wu', 'Wu', 'hidden Wei']), 'seat-a', 'wing');
    s = h.choose(s, 'decline');
    expect(asked(s)).toBe('seat-f');
    s = h.choose(s, 'decline');
    expect(asked(s)).toBeNull();
    expect(offers(s)).toBe(false);
    expect(offers({ ...s, turn: { ...s.turn, phaseUses: undefined } })).toBe(true); // the next Play Phase
  });

  it('shares the one call between two formation skills', () => {
    const t = seated(['hidden Wei', 'Shu', 'Wu', 'hidden Wei', 'Shu'], { main: 't-both' });
    expect([offers(t, 'wing'), offers(t, 'birds')]).toEqual([true, true]);
    const s = h.choose(h.useSkill(t, 'seat-a', 'wing'), 'decline');
    expect(asked(s)).toBeNull();
    expect([offers(s, 'wing'), offers(s, 'birds')]).toEqual([false, false]);
  });

  it('stops once the Kingdom is full', () => {
    const s = h.choose(h.useSkill(seated(['hidden Wei', 'Shu', 'hidden Wei']), 'seat-a', 'wing'), 'join-main');
    expect(kingdomHasRoom(s, 'Wei')).toBe(false);
    expect(asked(s)).toBeNull();
  });

  it('is not offered', () => {
    expect(offers(seated(['hidden Wei', 'Shu', 'Shu']))).toBe(true);
    expect(offers(seated(['hidden Wei', 'Wei', 'Shu']))).toBe(false); // the Kingdom is full
    expect(offers(seated(['hidden Wei', 'Shu', 'dead']))).toBe(false); // 3 alive
    expect(offers(patchSeat(seated(ROW), 'seat-a', () => ({ allegiance: 'ambitionist' })))).toBe(false);
    expect(offers(patchSeat(seated(ROW), 'seat-a', ({ generals }) => ({ generals: { ...generals, main: { ...generals!.main, revealed: false } } })))).toBe(false);
    expect(offers(seated(['Shu', 'hidden Wei', 'Wu', 'hidden Wei', 'Shu']))).toBe(false); // nobody hidden next to the row
  });

  it('gives the usual reveal bonuses', () => {
    const t: GameState = { ...seated(ROW), rules: { firstRevealDraw: true } as GameState['rules'] };
    const s = h.choose(h.useSkill(t, 'seat-a', 'wing'), 'join-main');
    expect(handIds(s, 'seat-b')).toEqual(['d1', 'd2']); // the pair's odd HP draws nothing until both are shown
    expect(asked(s)).toBe('seat-f');
  });

  it('answers "decline" when the time runs out', () => {
    const s = h.useSkill(seated(ROW), 'seat-a', 'wing');
    expect(defaultActionsFor(s, h.legal(s, 'seat-b'), registry)).toEqual([expect.objectContaining({ kind: 'ChooseOptionAction', optionId: FORMATION_CALL_OPTIONS.refuse })]);
  });

  it('asks a player past both ends of the row only once', () => {
    const s = h.useSkill(seated(['Wei', 'Shu', 'hidden Wei', 'dead', 'dead'], { away: ['seat-c'] }), 'seat-a', 'wing');
    expect(asked(s)).toBe('seat-d');
    expect(asked(h.choose(s, 'decline'))).toBeNull();
  });

  it('skips players who are away', () => {
    const others: Sits[] = ['hidden Wei', 'hidden Wei', 'Shu', 'Wu', 'Shu'];
    expect(asked(h.useSkill(seated(others, { away: ['seat-b'] }), 'seat-a', 'wing'))).toBe('seat-c');
    expect(offers(seated(others, { away: ['seat-a'] }))).toBe(false);
  });

  it('is not offered while nobody may reveal', () => {
    const t = seated(ROW);
    const blocked = (seatIds: string[]): GameState => ({ ...t, turn: { ...t.turn, revealBlocks: [{ key: 'k', seatIds }] } });
    expect(offers(blocked(['seat-b', 'seat-f']))).toBe(false);
    expect(asked(h.useSkill(blocked(['seat-b']), 'seat-a', 'wing'))).toBe('seat-f');
  });
});

describe('the formation call of a siege', () => {
  const call = (between: Sits) => seated([between, 'hidden Wei', 'Wu', 'Wu', 'Shu'], { main: 't-birds' });

  it('asks for a siege two seats away', () => {
    expect(asked(h.useSkill(call('Shu'), 'seat-a', 'birds'))).toBe('seat-c');
    expect(asked(h.useSkill(call('ambitionist'), 'seat-a', 'birds'))).toBe('seat-c');
    expect(offers(call('Wei'), 'birds')).toBe(false);
    expect(offers(call('hidden Wei'), 'birds')).toBe(false);
  });

  it('asks on both sides, and a player two seats away on both only once', () => {
    const both = h.useSkill(seated(['Shu', 'hidden Wei', 'Wu', 'hidden Wei', 'Shu'], { main: 't-birds' }), 'seat-a', 'birds');
    expect(asked(both)).toBe('seat-c');
    expect(asked(h.choose(both, 'decline'))).toBe('seat-e');
    expect(asked(h.choose(both, 'join-main'))).toBe('seat-e');
    const same = h.useSkill(seated(['Shu', 'hidden Wei', 'Wu'], { main: 't-birds' }), 'seat-a', 'birds');
    expect(asked(same)).toBe('seat-c');
    expect(asked(h.choose(same, 'decline'))).toBeNull();
  });

  it('never asks the caller, with only one other player at the table', () => {
    expect(offers(seated(['Shu', 'hidden Wei', 'Wu'], { main: 't-birds', away: ['seat-c', 'seat-d'] }), 'birds')).toBe(false);
  });
});

describe('what a formation call gives away', () => {
  const VIEWERS = ['seat-a', 'seat-c', 'seat-d', 'seat-e', 'seat-f'];
  const tableWithB = (b: Sits) => seated([b, 'Shu', 'Wu', 'Wu', 'hidden Wei']);
  // All a viewer gets: its view of the state, the events, and what it may do.
  const seenBy = (s: GameState, viewer: string) => ({
    state: redactStateForSeat(s, viewer), events: redactEventsForSeat(s, s.log, viewer), legal: h.legal(s, viewer),
  });

  it.each<Sits>(['hidden Shu', 'hidden ambitionist'])('gives a %s player only a refusal, and shows others nothing', (other) => {
    let member = h.useSkill(tableWithB('hidden Wei'), 'seat-a', 'wing');
    let outsider = h.useSkill(tableWithB(other), 'seat-a', 'wing');
    expect(optionIds(member)).toHaveLength(3);
    expect(optionIds(outsider)).toEqual(['decline']);
    const same = () => VIEWERS.forEach((viewer) => expect(seenBy(outsider, viewer)).toEqual(seenBy(member, viewer)));
    same();
    expect(redactStateForSeat(outsider, 'seat-a').pendingChoice).toMatchObject({ id: member.pendingChoice!.id, reason: member.pendingChoice!.reason, options: [] });
    // seat-b refuses, then seat-f: the same to the end of the call.
    for (const next of ['seat-f', null]) {
      [member, outsider] = [h.choose(member, 'decline'), h.choose(outsider, 'decline')];
      expect(asked(outsider)).toBe(next);
      same();
    }
  });
});

describe('a formation call when the table changes between questions', () => {
  // seat-b is being asked; seat-f would be next.
  const asking = () => h.useSkill(seated(['hidden Wei', 'Shu', 'Wu', 'hidden Wei', 'hidden Wei']), 'seat-a', 'wing');
  const faceDown = (s: GameState, ...slots: ('main' | 'deputy')[]) =>
    patchSeat(s, 'seat-a', ({ generals }) => ({ generals: { ...generals, ...Object.fromEntries(slots.map((slot) => [slot, { ...generals![slot], revealed: false }])) } }));

  it('goes on after the state is stored and read back', () => {
    const stored = JSON.parse(JSON.stringify(asking())) as GameState;
    expect(stored).toEqual(asking());
    expect(asked(h.choose(stored, 'join-main'))).toBe('seat-f');
  });

  it('passes over a player who has died', () => {
    expect(asked(h.choose(patchSeat(asking(), 'seat-f', () => ({ eliminated: true })), 'decline'))).toBe('seat-e');
  });

  it.each<[string, (s: GameState) => GameState]>([
    ['has died', (s) => patchSeat(s, 'seat-a', () => ({ eliminated: true }))],
    ['is away', (s) => ({ ...s, turn: { ...s.turn, away: ['seat-a'] } })],
    ['shows no Kingdom', (s) => faceDown(s, 'main', 'deputy')],
    ['has the General with the skill face down', (s) => faceDown(s, 'main')],
    ['has lost all skills', (s) => patchSeat(s, 'seat-a', () => ({ silenced: true }))],
    ['has lost the skills of that General', (s) => patchSeat(s, 'seat-a', () => ({ silencedSlots: ['main'] }))],
  ])('ends when the caller %s', (_what, change) => {
    const s = h.choose(change(asking()), 'decline');
    expect(asked(s)).toBeNull();
    expect(s.resolutionQueue ?? []).toEqual([]);
  });

  it('ends with the game when a join wins it', () => {
    // An 8-seat table, so that a Kingdom may hold 4: three show Wei, seat-d is its last hidden player, the rest are dead.
    const six = seated(['Wei', 'Wei', 'hidden Wei', 'dead', 'dead']);
    const dead = ['seat-g', 'seat-h'].map((id, i) => ({ ...six.seats[5], id, index: 6 + i }));
    const real = harness(guozhanMode); // `h` never ends a game
    const s = real.useSkill({ ...six, seats: [...six.seats, ...dead] }, 'seat-a', 'wing');
    expect(asked(s)).toBe('seat-d');
    const won = real.choose(s, 'join-main');
    expect(won.result).toMatchObject({ winningKingdom: 'Wei', winningSeatIds: ['seat-a', 'seat-b', 'seat-c', 'seat-d'] });
    expect(won.pendingChoice ?? null).toBeNull();
    expect(won.resolutionQueue ?? []).toEqual([]);
  });

  it('ends when fewer than 4 players are left', () => {
    const s = ['seat-c', 'seat-d', 'seat-e'].reduce((x, id) => patchSeat(x, id, () => ({ eliminated: true })), asking());
    expect(asked(h.choose(s, 'decline'))).toBeNull();
  });
});

describe('withFormationCall', () => {
  it("keeps the skill's own steps", () => {
    const own: SkillDefinition = withFormationCall({ id: 'wing', onStep: (_s, step) => [used(step.owner, step.step)] }, 'row');
    const owner = { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: 'wing' } as const;
    expect(own.formation).toBe('row');
    expect(own.onStep!(seated(ROW), skillStep(owner, 'mine'), registry)).toEqual([used(owner, 'mine')]);
  });
});
