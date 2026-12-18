import { createGame, resolve, getActingSeatIds, getLegalActions, skillsInPlay } from 'engine';
import type { ContentRegistry, GameState, SkillDefinition } from 'engine';
import { buildContentRegistry } from '../registry';
import { identityPool } from './identity';
import { landlordMode, LANDLORD_SKILL_IDS } from './landlord';
import { landlordResult, LANDLORD_SEATS } from './landlordRules';
import { modeIdOfState } from './index';

const seatsOf = (n: number) => Array.from({ length: n }, (_, i) => `seat-${i}`);
const base = buildContentRegistry();
// Soar and Domineer come in a later task: two bare definitions stand in for them.
const registry: ContentRegistry = { ...base, skills: new Map<string, SkillDefinition>([['soar', { id: 'soar' }], ['domineer', { id: 'domineer' }]]) };
const landlordOf = (state: GameState) => state.seats.find((s) => s.role === 'landlord')!;

const pick = (state: GameState, seatId: string, mainId?: string) => {
  const action = getLegalActions(state, seatId, registry).find((a) => a.kind === 'ChooseGeneralsAction' && (mainId === undefined || a.mainId === mainId))!;
  return resolve(state, action, { registry, mode: landlordMode }).state;
};
function chooseAll(state: GameState): GameState {
  while (state.phase === 'GeneralSelection') state = pick(state, getActingSeatIds(state)[0]);
  return state;
}

describe('Landlord mode setup', () => {
  it('has the id landlord and 3 seats', () => {
    expect(landlordMode.id).toBe('landlord');
    expect(LANDLORD_SEATS).toBe(3);
    expect(landlordMode.maxSeats!(registry)).toBe(3);
    expect([...LANDLORD_SKILL_IDS]).toEqual(['soar', 'domineer']);
  });

  it('refuses any seat count but 3', () => {
    expect(() => createGame(landlordMode, registry, seatsOf(4), 1)).toThrow();
    expect(() => createGame(landlordMode, registry, seatsOf(2), 1)).toThrow();
  });

  it('refuses a deck other than identity', () => {
    expect(() => createGame(landlordMode, registry, seatsOf(3), 1, { deck: 'kingdomWars' })).toThrow();
  });

  it('seats the Landlord named by the rules', () => {
    const state = createGame(landlordMode, registry, seatsOf(3), 1, { landlordSeatId: 'seat-2' });
    expect(state.seats.map((s) => s.role)).toEqual(['peasant', 'peasant', 'landlord']);
    expect(state.seats.every((s) => s.roleRevealed === true)).toBe(true);
    expect(state.turn.ownerSeatId).toBe('seat-2');
    expect(state.generalSelection!.firstSeatId).toBe('seat-2');
  });

  it('draws the Landlord at random when the rules name none', () => {
    const landlords = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) landlords.add(landlordOf(createGame(landlordMode, registry, seatsOf(3), seed)).id);
    expect(landlords.size).toBe(3);
    expect(landlordOf(createGame(landlordMode, registry, seatsOf(3), 5)).id).toBe(landlordOf(createGame(landlordMode, registry, seatsOf(3), 5)).id);
  });

  it('deals 5 to the Landlord, then 3 to each Peasant without the Landlord\'s pick', () => {
    const state = createGame(landlordMode, registry, seatsOf(3), 3, { landlordSeatId: 'seat-0' });
    const c = state.generalSelection!.candidates;
    expect(c['seat-0']).toHaveLength(5);
    expect(c['seat-1']).toEqual([]);
    expect(c['seat-2']).toEqual([]);
    const chosen = pick(state, 'seat-0');
    const landlordPick = chosen.seats[0].generals!.main.generalDefinitionId;
    const later = chosen.generalSelection!.candidates;
    expect(later['seat-1']).toHaveLength(3);
    expect(later['seat-2']).toHaveLength(3);
    const all = [...later['seat-1'], ...later['seat-2']];
    expect(new Set(all).size).toBe(6);
    expect(all).not.toContain(landlordPick);
  });

  it('never deals a God General, and deals OKF Generals when ticked', () => {
    const state = createGame(landlordMode, registry, seatsOf(3), 2, { landlordSeatId: 'seat-0', addOnPackIds: ['god', 'okf'] });
    const dealt = chooseAllCandidates(state);
    expect(dealt.every((id) => registry.generals.get(id)!.pack !== 'god')).toBe(true);
    expect(identityPool(registry, ['okf']).length).toBeGreaterThan(identityPool(registry).length);
  });

  it('gives the Landlord +1 max HP, +1 HP and both skills on choosing', () => {
    const state = createGame(landlordMode, registry, seatsOf(3), 4, { landlordSeatId: 'seat-1' });
    expect(state.generalSelection!.hpBonus).toEqual({ 'seat-1': 1 });
    const done = chooseAll(state);
    const seat = landlordOf(done);
    const printed = registry.generals.get(seat.generals!.main.generalDefinitionId)!.maxHp;
    expect(seat.maxCombinedHp).toBe(printed + 1);
    expect(seat.combinedHp).toBe(printed + 1);
    expect(seat.gainedSkills).toEqual(expect.arrayContaining([{ slot: 'main', skillId: 'soar' }, { slot: 'main', skillId: 'domineer' }]));
    const peasant = done.seats.find((s) => s.role === 'peasant')!;
    expect(peasant.gainedSkills ?? []).toEqual([]);
    expect(peasant.maxCombinedHp).toBe(registry.generals.get(peasant.generals!.main.generalDefinitionId)!.maxHp);
  });

  it('leaves Lord skills inert', () => {
    const state = createGame(landlordMode, registry, seatsOf(3), 4, { landlordSeatId: 'seat-0' });
    const seated = { ...state, seats: state.seats.map((s) => (s.role === 'landlord' ? { ...s, generals: { main: { generalDefinitionId: 'cao-cao', revealed: true } } } : s)) };
    expect(skillsInPlay(seated, 'seat-0', registry).some((s) => s.skill.id === 'escort')).toBe(false);
  });
});

function chooseAllCandidates(state: GameState): string[] {
  const ids = [...state.generalSelection!.candidates['seat-0']];
  const after = pick(state, 'seat-0');
  for (const list of Object.values(after.generalSelection!.candidates)) ids.push(...list);
  return ids;
}

describe('landlordResult', () => {
  const table = (...out: string[]): GameState => {
    const state = createGame(landlordMode, registry, seatsOf(3), 1, { landlordSeatId: 'seat-0' });
    return { ...state, seats: state.seats.map((s) => (out.includes(s.id) ? { ...s, eliminated: true } : s)) };
  };

  it('is null while the Landlord and a Peasant live', () => {
    expect(landlordResult(table())).toBeNull();
    expect(landlordResult(table('seat-1'))).toBeNull();
  });

  it('the Peasants win when the Landlord dies, even if one is out', () => {
    const r = landlordResult(table('seat-0', 'seat-1'))!;
    expect(r.winningSide).toBe('peasant');
    expect(r.winningSeatIds.sort()).toEqual(['seat-1', 'seat-2']);
    expect(r.losingSeatIds).toEqual(['seat-0']);
    expect(r.seatRoles).toEqual({ 'seat-0': 'landlord', 'seat-1': 'peasant', 'seat-2': 'peasant' });
  });

  it('the Landlord wins when both Peasants are out', () => {
    const r = landlordResult(table('seat-1', 'seat-2'))!;
    expect(r.winningSide).toBe('landlord');
    expect(r.winningSeatIds).toEqual(['seat-0']);
  });
});

describe('modeIdOfState', () => {
  it('names the mode from the roles', () => {
    expect(modeIdOfState(createGame(landlordMode, registry, seatsOf(3), 1))).toBe('landlord');
    expect(modeIdOfState({ seats: [{ role: 'lord' }, { role: 'rebel' }] } as GameState)).toBe('identity');
    expect(modeIdOfState({ seats: [{}, {}] } as GameState)).toBe('guozhan');
  });
});
