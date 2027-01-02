import { ContentRegistry, GameState, getActiveSeatId } from 'engine';
import { BoardScenario } from '../scenario';
import { equip, give, placeJudgment, playableGame, playableIdentityGame, revealGenerals, setGenerals, setTurn } from '../recipe';

const SEED = 7;

const cardsOf = (state: GameState, zoneId: string) => state.zones.find((z) => z.id === zoneId)?.cards.map((c) => c.definitionId) ?? [];
const handOf = (state: GameState, seatId: string) => cardsOf(state, `${seatId}:hand`);
const playPhaseOf = (state: GameState, seatId: string) => getActiveSeatId(state) === seatId && state.phase === 'Play';

const FULL_HAND = ['sha', 'sha', 'shan', 'peach', 'steal', 'duel', 'wuxie'];

const LORD = 'kingdomWars:lord-liu-bei';

// You are Lord Liu Bei wearing his weapon; the Generals with the five strengthened skills are of your Kingdom, a rival is known and two seats are hidden.
function lordTable(registry: ContentRegistry): GameState {
  let state = playableGame(registry, SEED, 6, ['formation']);
  const pairs: Record<string, [string, string]> = {
    'seat-0': [LORD, 'kingdomWars:zhang-fei'],
    'seat-1': ['kingdomWars:guan-yu', 'kingdomWars:zhao-yun'],
    'seat-2': ['kingdomWars:ma-chao', 'kingdomWars:huang-zhong'],
    'seat-3': ['kingdomWars:cao-cao', 'kingdomWars:sima-yi'],
  };
  for (const [seatId, [main, deputy]] of Object.entries(pairs)) state = revealGenerals(setGenerals(state, registry, seatId, main, deputy), seatId);
  const seats = state.seats.map((s) => (s.id in pairs ? { ...s, allegiance: 'kingdom' as const } : s));
  seats[0] = { ...seats[0], generals: { ...seats[0].generals!, main: { ...seats[0].generals!.main, lord: true } } };
  state = { ...state, seats };
  return give(equip(setTurn(state, 'seat-0', 'Play'), 'seat-0', 'dragon-phoenix'), 'seat-0', ['sha', 'shan', 'peach']);
}

// Seat 1's Deputy General was removed: a Soldier stands in his place, with a skill gained there.
function soldierTable(registry: ContentRegistry): GameState {
  let state = playableGame(registry, SEED, 4, ['momentum']);
  const pairs: Record<string, [string, string]> = {
    'seat-0': ['kingdomWars:guan-yu', 'kingdomWars:zhang-fei'],
    'seat-1': ['kingdomWars:cao-cao', 'kingdomWars:zhang-liao'],
    'seat-2': ['kingdomWars:ma-chao', 'kingdomWars:huang-zhong'],
    'seat-3': ['kingdomWars:sima-yi', 'kingdomWars:xiahou-dun'],
  };
  for (const [seatId, [main, deputy]] of Object.entries(pairs)) state = revealGenerals(setGenerals(state, registry, seatId, main, deputy), seatId);
  const seats = state.seats.map((s) => ({ ...s, allegiance: 'kingdom' as const }));
  const { main, deputy } = seats[1].generals!;
  seats[1] = {
    ...seats[1],
    generals: { main, deputy: { generalDefinitionId: 'kingdomWars:soldier-wei-male', revealed: true, removed: deputy!.generalDefinitionId } },
    gainedSkills: [{ slot: 'deputy', skillId: 'kingdomWars:benevolence' }],
  };
  return give(setTurn({ ...state, seats }, 'seat-0', 'Play'), 'seat-0', ['sha', 'shan', 'peach']);
}

export const PLAY_BOARD_SCENARIOS: BoardScenario[] = [
  {
    kind: 'board',
    id: 'play-own-turn',
    group: 'Play Board',
    title: 'preview.play-own-turn.title',
    description: 'preview.play-own-turn.description',
    seatCount: 4,
    build: (registry) => give(setTurn(playableGame(registry, SEED, 4), 'seat-0', 'Play'), 'seat-0', FULL_HAND),
    reaches: (s) => playPhaseOf(s, 'seat-0') && FULL_HAND.every((id) => handOf(s, 'seat-0').includes(id)),
  },
  {
    kind: 'board',
    id: 'play-other-turn',
    group: 'Play Board',
    title: 'preview.play-other-turn.title',
    description: 'preview.play-other-turn.description',
    seatCount: 4,
    botDue: true,
    build: (registry) => setTurn(playableGame(registry, SEED, 4), 'seat-1', 'Play'),
    reaches: (s) => playPhaseOf(s, 'seat-1'),
  },
  {
    kind: 'board',
    id: 'play-equipment',
    group: 'Play Board',
    title: 'preview.play-equipment.title',
    description: 'preview.play-equipment.description',
    seatCount: 4,
    build: (registry) => {
      let state = setTurn(playableGame(registry, SEED, 4), 'seat-0', 'Play');
      for (const id of ['crossbow', 'eight-trigrams', 'red-hare']) state = equip(state, 'seat-0', id);
      return give(placeJudgment(state, 'seat-0', 'lightning'), 'seat-0', ['sha', 'peach']);
    },
    reaches: (s) =>
      playPhaseOf(s, 'seat-0') &&
      ['crossbow', 'eight-trigrams', 'red-hare'].every((id) => cardsOf(s, 'seat-0:equip').includes(id)) &&
      cardsOf(s, 'seat-0:judgment').includes('lightning'),
  },
  {
    kind: 'board',
    id: 'play-six-seats',
    group: 'Play Board',
    title: 'preview.play-six-seats.title',
    description: 'preview.play-six-seats.description',
    seatCount: 6,
    build: (registry) => give(setTurn(playableGame(registry, SEED, 6), 'seat-0', 'Play'), 'seat-0', ['sha', 'shan', 'peach']),
    reaches: (s) => s.seats.length === 6 && playPhaseOf(s, 'seat-0'),
  },
  {
    kind: 'board',
    id: 'phone-4',
    group: 'Play Board',
    title: 'preview.phone-4.title',
    description: 'preview.phone-4.description',
    seatCount: 4,
    build: (registry) => {
      let state = setTurn(playableGame(registry, SEED, 4), 'seat-0', 'Play');
      for (const id of ['crossbow', 'red-hare']) state = equip(state, 'seat-0', id);
      state = placeJudgment(state, 'seat-1', 'lightning');
      return give(state, 'seat-0', FULL_HAND);
    },
    reaches: (s) => s.seats.length === 4 && playPhaseOf(s, 'seat-0') && FULL_HAND.every((id) => handOf(s, 'seat-0').includes(id)),
  },
  {
    kind: 'board',
    id: 'phone-8',
    group: 'Play Board',
    title: 'preview.phone-8.title',
    description: 'preview.phone-8.description',
    seatCount: 8,
    build: (registry) => {
      let state = setTurn(playableGame(registry, SEED, 8), 'seat-0', 'Play');
      for (const id of ['crossbow', 'red-hare']) state = equip(state, 'seat-0', id);
      state = placeJudgment(state, 'seat-1', 'lightning');
      return give(state, 'seat-0', FULL_HAND);
    },
    reaches: (s) => s.seats.length === 8 && playPhaseOf(s, 'seat-0') && FULL_HAND.every((id) => handOf(s, 'seat-0').includes(id)),
  },
  {
    kind: 'board',
    id: 'phone-12',
    group: 'Play Board',
    title: 'preview.phone-12.title',
    description: 'preview.phone-12.description',
    seatCount: 12,
    build: (registry) => {
      let state = setTurn(playableGame(registry, SEED, 12), 'seat-0', 'Play');
      for (const id of ['crossbow', 'red-hare']) state = equip(state, 'seat-0', id);
      state = placeJudgment(state, 'seat-1', 'lightning');
      return give(state, 'seat-0', FULL_HAND);
    },
    reaches: (s) => s.seats.length === 12 && playPhaseOf(s, 'seat-0') && FULL_HAND.every((id) => handOf(s, 'seat-0').includes(id)),
  },
  {
    kind: 'board',
    id: 'identity-board',
    group: 'Play Board',
    title: 'preview.identity-board.title',
    description: 'preview.identity-board.description',
    seatCount: 5,
    build: (registry) => give(setTurn(playableIdentityGame(registry, SEED, 5), 'seat-0', 'Play'), 'seat-0', ['sha', 'shan', 'peach', 'duel']),
    reaches: (s) => s.seats.length === 5 && s.seats.some((seat) => seat.role === 'lord') && playPhaseOf(s, 'seat-0'),
  },
  {
    kind: 'board',
    id: 'lord-board',
    group: 'Play Board',
    title: 'preview.lord-board.title',
    description: 'preview.lord-board.description',
    seatCount: 6,
    build: lordTable,
    reaches: (s) => s.seats[0].generals?.main.lord === true && playPhaseOf(s, 'seat-0') && cardsOf(s, 'seat-0:equip').includes('dragon-phoenix'),
  },
  {
    kind: 'board',
    id: 'soldier-board',
    group: 'Play Board',
    title: 'preview.soldier-board.title',
    description: 'preview.soldier-board.description',
    seatCount: 4,
    build: soldierTable,
    reaches: (s) => !!s.seats[1].generals?.deputy?.removed && playPhaseOf(s, 'seat-0'),
  },
];
