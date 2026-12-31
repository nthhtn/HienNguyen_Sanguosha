import { buildContentRegistry } from 'content';
import { getActiveSeatId, redactStateForSeat } from 'engine';
import { BoardScenario, ScreenScenario } from '../scenario';
import { SCENARIOS, findScenario } from './index';

const registry = buildContentRegistry();
const boards = SCENARIOS.filter((s): s is BoardScenario => s.kind === 'board');

describe('dev scenarios', () => {
  it('every scenario id is unique', () => {
    const ids = SCENARIOS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('findScenario finds by id and is undefined for an unknown id', () => {
    expect(findScenario(SCENARIOS[0].id)).toBe(SCENARIOS[0]);
    expect(findScenario('no-such-scenario')).toBeUndefined();
  });

  it.each(boards.map((s) => [s.id, s] as const))('%s builds and reaches its window', (id, scenario) => {
    const state = scenario.build(registry);
    expect({ id, reached: scenario.reaches(state) }).toEqual({ id, reached: true });
  });

  it.each(boards.map((s) => [s.id, s] as const))('%s builds the same state every time (Reset repeats it)', (_id, scenario) => {
    expect(JSON.stringify(scenario.build(registry))).toEqual(JSON.stringify(scenario.build(registry)));
  });

  it.each(boards.map((s) => [s.id, s] as const))('%s leaves no bot move due unless it says so', (id, scenario) => {
    const state = scenario.build(registry);
    const active = getActiveSeatId(state);
    const botDue = active !== null && state.players.find((p) => p.seatId === active)?.kind === 'bot';
    expect({ id, botDue }).toEqual({ id, botDue: scenario.botDue === true });
  });

  it('Play Board has its ten scenarios, three for the phone board, one for an Identity table, one with a Kingdom Wars Lord and one with a Soldier', () => {
    const ids = SCENARIOS.filter((s) => s.group === 'Play Board').map((s) => s.id);
    expect(ids).toEqual(['play-own-turn', 'play-other-turn', 'play-equipment', 'play-six-seats', 'phone-4', 'phone-8', 'phone-12', 'identity-board', 'lord-board', 'soldier-board']);
  });

  it('the Soldier board scenario has a removed Deputy at seat 1, with a skill gained in that place', () => {
    const state = (findScenario('soldier-board') as BoardScenario).build(registry);
    const seat = state.seats[1];
    expect(state.seats).toHaveLength(4);
    expect(seat.generals!.deputy).toMatchObject({ removed: 'kingdomWars:zhang-liao', revealed: true });
    expect(seat.gainedSkills).toEqual([{ slot: 'deputy', skillId: 'kingdomWars:benevolence' }]);
  });

  it('the Identity board scenario is an Identity game: your own role, the Lord\'s public and the rest hidden from you', () => {
    const state = findScenario('identity-board')!.kind === 'board' ? (findScenario('identity-board') as BoardScenario).build(registry) : null;
    expect(state).not.toBeNull();
    const view = redactStateForSeat(state!, 'seat-0');
    const shown = view.seats.filter((s) => s.role !== undefined).map((s) => s.id);
    const lord = state!.seats.find((s) => s.role === 'lord')!.id;
    expect(new Set(shown)).toEqual(new Set(['seat-0', lord]));
  });

  it('the Identity selection scenario has you as the Lord choosing first, at a table that gives the Lord the HP bonus', () => {
    const scenario = findScenario('identity-selection') as BoardScenario;
    const state = scenario.build(registry);
    const lord = state.seats.find((s) => s.role === 'lord')!;
    expect(lord.id).toBe('seat-0');
    expect(state.generalSelection?.hpBonus).toEqual({ 'seat-0': 1 });
    expect(state.seats.length).toBeGreaterThanOrEqual(5);
  });

  it('Response Windows has its seven scenarios', () => {
    const ids = SCENARIOS.filter((s) => s.group === 'Response Windows').map((s) => s.id);
    expect(ids).toEqual(['respond-sha', 'respond-wuxie', 'respond-duel', 'respond-barbarians', 'respond-arrows', 'respond-dying-peach', 'respond-discard']);
  });

  it('Choice Prompts has its scenarios', () => {
    const ids = SCENARIOS.filter((s) => s.group === 'Choice Prompts').map((s) => s.id);
    expect(ids).toEqual(['choice-start-popup', 'choice-lord', 'choice-pick-card', 'choice-judgment', 'choice-skill-optional', 'choice-pick-seat', 'choice-compete', 'choice-partners-full-hp', 'choice-partners-damaged', 'luo-first-ask', 'luo-judge-again', 'luo-chain-end', 'luo-demonic-talent', 'fantasy-hidden-spade']);
  });

  it('Resolution Notices has a scenario for each card and skill that gets one', () => {
    const ids = SCENARIOS.filter((s) => s.group === 'Resolution Notices').map((s) => s.id);
    expect(ids).toEqual(['notice-blaze-hit', 'notice-blaze-miss', 'notice-harvest', 'notice-coerce', 'notice-resurgence']);
  });

  it('Other Screens has the General selection, the Identity selection and one Game Over page', () => {
    const ids = SCENARIOS.filter((s) => s.group === 'Other Screens').map((s) => s.id);
    expect(ids).toEqual(['general-selection', 'identity-selection', 'game-over']);
  });

  it('the Game Over page is a screen scenario, not one scenario per ending', () => {
    const screens = SCENARIOS.filter((s): s is ScreenScenario => s.kind === 'screen');
    expect(screens.map((s) => s.id)).toEqual(['game-over']);
  });
});
