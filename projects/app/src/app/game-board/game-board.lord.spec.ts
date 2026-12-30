import { WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { buildContentRegistry } from 'content';
import { Action, GameState, getLegalActions, redactStateForSeat } from 'engine';
import { findScenario } from '../dev/scenarios';
import { BoardScenario } from '../dev/scenario';
import { act, setHp } from '../dev/recipe';
import { GameService } from '../game.service';
import { GameBoard } from './game-board';
import { foldEvent } from './playback/displayed-state';
import { PlaybackSpeed } from '../playback-speed.service';

const registry = buildContentRegistry();
const scenario = (id: string) => (findScenario(id) as BoardScenario).build(registry);
const LORD = 'kingdomWars:lord-liu-bei';
const asLord = (state: GameState, slots: Array<'main' | 'deputy'> = ['main']): GameState => act(state, registry, { kind: 'ConfirmRevealsAction', seatId: 'seat-0', slots, asLord: true });

describe('a Lord on the real board', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [GameBoard], providers: [provideRouter([{ path: 'setup', children: [] }])] }).compileComponents();
    TestBed.inject(PlaybackSpeed).speed.set('instant');
  });
  afterEach(() => document.querySelector('.cdk-overlay-container')?.replaceChildren());

  async function open(state: GameState) {
    const game = TestBed.inject(GameService);
    game.startFromState(state);
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    await fixture.whenStable();
    return { game, fixture, el: fixture.nativeElement as HTMLElement };
  }
  const dialog = () => document.querySelector('.cdk-overlay-container app-start-reveal-dialog')!;
  const tile = (slot: string) => dialog().querySelector(`button.general[data-slot="${slot}"]`) as HTMLButtonElement;

  it.each<[string, string[], boolean]>([['the Lord alone', ['lord'], false], ['the Lord and the Deputy', ['deputy', 'lord'], true]])('the popup reveals %s', async (_what, picks, deputyShown) => {
    const { game, fixture, el } = await open(scenario('choice-lord'));
    for (const pick of picks) tile(pick).click();
    fixture.detectChanges();
    (dialog().querySelector('button.confirm') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(game.lastError()).toBeNull();
    const { main, deputy } = game.state()!.seats[0].generals!;
    expect([main.generalDefinitionId, main.lord, deputy!.revealed]).toEqual([LORD, true, deputyShown]);
    expect(el.querySelectorAll('app-lord-badge')).toHaveLength(1);
    expect(el.querySelector('[data-seat-id="seat-0"] app-lord-badge')!.textContent!.trim()).toBe('Lord');
  });

  it('a plain reveal of Liu Bei stays Liu Bei, with no badge', async () => {
    const { game, fixture, el } = await open(scenario('choice-lord'));
    tile('main').click();
    fixture.detectChanges();
    (dialog().querySelector('button.confirm') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(game.state()!.seats[0].generals!.main).toMatchObject({ generalDefinitionId: 'kingdomWars:liu-bei', revealed: true });
    expect(el.querySelector('app-lord-badge')).toBeNull();
  });

  it('is not offered in a game without the pack', async () => {
    const state = scenario('choice-lord');
    const { addOnPackIds: _packs, ...rules } = state.rules!;
    await open({ ...state, rules });
    expect(tile('main')).not.toBeNull();
    expect(tile('lord')).toBeNull();
  });
});

// What the board shows after the last beat is the state itself: nothing about a Lord waits for the end of the playback.
describe('a Lord’s events, folded one by one', () => {
  const folded = (before: GameState, after: GameState, viewer: string) => {
    const [from, to] = [redactStateForSeat(before, viewer), redactStateForSeat(after, viewer)];
    return { shown: to.log.slice(from.log.length).reduce((state, event) => foldEvent(state, event, to), from), to };
  };
  const parts = (state: GameState) => state.seats.map(({ kingdom, allegiance, generals, combinedHp, maxCombinedHp, lostSkills, gainedSkills }) => ({ kingdom, allegiance, generals, combinedHp, maxCombinedHp, lostSkills, gainedSkills }));

  it.each(['seat-0', 'seat-1'])('his reveal, as %s sees it', (viewer) => {
    const before = scenario('choice-lord');
    const { shown, to } = folded(before, asLord(before, ['main', 'deputy']), viewer);
    expect(parts(shown)).toEqual(parts(to));
  });

  it('his Edict: the skill lost shows with its own event', () => {
    const start = setHp(scenario('lord-board'), 'seat-0', 1);
    let state: GameState = act({ ...start, turn: { ...start.turn, ownerSeatId: 'seat-1' }, zones: start.zones.map((z) => (z.id === 'seat-1:hand' ? { ...z, cards: [{ instanceId: 'sha-x', definitionId: 'sha', suit: 'club', rank: 9 }] } : z)) }, registry, {
      kind: 'PlayCardAction', seatId: 'seat-1', cardInstanceId: 'sha-x', targets: [{ kind: 'seat', seatId: 'seat-0' }],
    });
    for (let i = 0; i < 20 && !state.log.some((e) => e.kind === 'SkillLostEvent'); i++) {
      const legal = ['seat-0', 'seat-1', 'seat-2', 'seat-3', 'seat-4', 'seat-5'].flatMap((id): Action[] => getLegalActions(state, id, registry));
      state = act(state, registry, legal.find((a) => a.kind === 'ChooseOptionAction' && a.optionId === 'use') ?? legal.find((a) => a.kind === 'PassAction') ?? legal[0]);
    }
    expect(state.log.some((e) => e.kind === 'SkillLostEvent')).toBe(true);
    const { shown, to } = folded(start, state, 'seat-2');
    expect(shown.seats[0].lostSkills).toEqual([{ slot: 'main', skillId: 'kingdomWars:bestowed-command' }]);
    expect(shown.seats[0].lostSkills).toEqual(to.seats[0].lostSkills);
  });
});

describe('the General Selection', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [GameBoard], providers: [provideRouter([{ path: 'setup', children: [] }])] }).compileComponents();
  });

  // The selection's hint once `mainId` is picked as Main General, from a hand of Shu candidates.
  async function hintAfterPicking(mainId: string, addOnPackIds: string[]): Promise<string> {
    const game = TestBed.inject(GameService);
    game.startFromState(scenario('general-selection'));
    (game as unknown as { _state: WritableSignal<GameState> })._state.update((state) => ({
      ...state,
      rules: { ...state.rules, ...(addOnPackIds.length > 0 ? { addOnPackIds } : {}) },
      generalSelection: { ...state.generalSelection!, candidates: { ...state.generalSelection!.candidates, 'seat-0': ['kingdomWars:liu-bei', 'kingdomWars:zhang-fei', 'kingdomWars:guan-yu'] } },
    }));
    const fixture = TestBed.createComponent(GameBoard);
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector(`[data-general-id="${mainId}"]`) as HTMLElement).click();
    fixture.detectChanges();
    return el.querySelector('app-general-selection .hint')!.textContent!.trim();
  }
  const MAY_BECOME = 'He may become the Lord on your first turn.';

  it.each<[string, string, string[], boolean]>([
    ['says so of Liu Bei with the pack', 'kingdomWars:liu-bei', ['formation'], true],
    ['says nothing of him without it', 'kingdomWars:liu-bei', [], false],
    ['says nothing of another General', 'kingdomWars:guan-yu', ['formation'], false],
  ])('%s', async (_what, mainId, packs, says) => {
    expect((await hintAfterPicking(mainId, packs)) === MAY_BECOME).toBe(says);
  });
});
