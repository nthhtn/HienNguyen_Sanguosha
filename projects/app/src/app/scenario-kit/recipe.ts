import {
  Action,
  ContentRegistry,
  GameState,
  Phase,
  createGame,
  getActiveSeatId,
  getLegalActions,
  moveCard,
  pairMaxHp,
  resolve,
} from 'engine';
import { BotTurnMemory, botViewOf, ruleBasedPolicy } from 'bots';
import { botNameDisplay, drawBotNameIds, guozhanMode, identityMode, modeById, modeIdOfState } from 'content';
import { botName } from 'protocol';

// Recipe helpers for dev scenarios: pure functions over a GameState that set up a situation. They edit state
// directly where the engine has no move for it, then let the engine run (see the dev scenarios design).

// A new game stopped at General selection: seat-0 is the human, the rest are bots.
// `addOnPackIds`: the add-on packs it is played with.
export function freshGame(registry: ContentRegistry, seed: number, seatCount: number, addOnPackIds: string[] = []): GameState {
  return newGame(guozhanMode, registry, seed, seatCount, { judgmentNotice: true, logPasses: true, partnerReward: true, ...(addOnPackIds.length > 0 ? { addOnPackIds } : {}) });
}

// The same for Identity: Lord, Loyalists, Rebels and a Traitor, one General each. Seat-0's role is the seed's.
export function freshIdentityGame(registry: ContentRegistry, seed: number, seatCount: number): GameState {
  return newGame(identityMode, registry, seed, seatCount, { judgmentNotice: true, logPasses: true });
}

// The first seed, counting from 1, that deals seat-0 `role` at this table: a scenario that needs you to be the Lord, say,
// builds the same game every time without a magic seed.
export function identityGameWhereSeat0Is(registry: ContentRegistry, role: string, seatCount: number): GameState {
  for (let seed = 1; seed <= 200; seed++) {
    const state = freshIdentityGame(registry, seed, seatCount);
    if (state.seats.find((s) => s.id === 'seat-0')?.role === role) return state;
  }
  throw new Error(`No seed in 1 to 200 deals seat-0 the ${role} at ${seatCount} seats`);
}

function newGame(mode: Parameters<typeof createGame>[0], registry: ContentRegistry, seed: number, seatCount: number, rules: Parameters<typeof createGame>[4]): GameState {
  const seatIds = Array.from({ length: seatCount }, (_, i) => `seat-${i}`);
  const created = createGame(mode, registry, seatIds, seed, rules);
  const botNameIds = drawBotNameIds(seatCount - 1, [], () => 0.5);
  // A bot keeps its name id as a real game does (GameService.startGame), so the board shows its name in the viewer's language.
  const players = created.players.map((p) => {
    if (p.seatId === 'seat-0') return { ...p, kind: 'human' as const };
    const botNameId = botNameIds.shift()!;
    return { ...p, kind: 'bot' as const, name: botName(botNameDisplay(botNameId, 'en')!), botNameId };
  });
  return { ...created, players };
}

// A game past General selection (the Generals chosen by the rule-based bots' policy), at the first turn's Start.
export function playableGame(registry: ContentRegistry, seed: number, seatCount: number, addOnPackIds: string[] = []): GameState {
  let state = freshGame(registry, seed, seatCount, addOnPackIds);
  while (state.phase === 'GeneralSelection') state = takeMove(state, registry, new Map());
  return state;
}

// The same for an Identity game: every seat has chosen its General (the Lord first), at the first turn's Start.
export function playableIdentityGame(registry: ContentRegistry, seed: number, seatCount: number): GameState {
  let state = freshIdentityGame(registry, seed, seatCount);
  while (state.phase === 'GeneralSelection') state = takeMove(state, registry, new Map());
  return state;
}

type Memories = Map<string, BotTurnMemory>;

function takeMove(state: GameState, registry: ContentRegistry, memories: Memories): GameState {
  const seatId = getActiveSeatId(state);
  if (!seatId) throw new Error('No seat is due to act');
  const legal = getLegalActions(state, seatId, registry);
  const decision = ruleBasedPolicy.decide(botViewOf(state, seatId), seatId, legal, registry, memories.get(seatId) ?? null);
  memories.set(seatId, decision.memory);
  return act(state, registry, decision.action);
}

export function act(state: GameState, registry: ContentRegistry, action: Action): GameState {
  return resolve(state, action, { registry, mode: modeById(modeIdOfState(state)) }).state;
}

// Plays the active seat's rule-based moves until `done` holds.
export function stepUntil(state: GameState, registry: ContentRegistry, done: (s: GameState) => boolean, maxSteps = 200): GameState {
  const memories: Memories = new Map();
  let current = state;
  for (let i = 0; i < maxSteps; i++) {
    if (done(current)) return current;
    if (current.result) break;
    current = takeMove(current, registry, memories);
  }
  if (done(current)) return current;
  throw new Error('stepUntil: window not reached');
}

// Moves the first card of `definitionId` found outside `toZoneId` into it.
function moveByDefinition(state: GameState, definitionId: string, toZoneId: string): GameState {
  const card = state.zones
    .filter((z) => z.id !== toZoneId)
    .sort((a, b) => Number(b.kind === 'drawPile') - Number(a.kind === 'drawPile'))
    .flatMap((z) => z.cards)
    .find((c) => c.definitionId === definitionId);
  if (!card) throw new Error(`No ${definitionId} card to move`);
  return { ...state, zones: moveCard(state.zones, card.instanceId, toZoneId) };
}

const seatOf = (state: GameState, seatId: string) => {
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat) throw new Error(`No seat ${seatId}`);
  return seat;
};

export function give(state: GameState, seatId: string, definitionIds: string[]): GameState {
  const zoneId = seatOf(state, seatId).hand.zoneId;
  return definitionIds.reduce((s, id) => moveByDefinition(s, id, zoneId), state);
}

// Gives the seat `count` cards of `definitionId`. A real card is moved when one is left in the draw or discard pile (never one
// another seat holds); when there are fewer (a lesson that needs three Wuxie from a deck with one), a copy of a card of that kind is made.
export function giveCopies(state: GameState, seatId: string, definitionId: string, count: number): GameState {
  const zoneId = seatOf(state, seatId).hand.zoneId;
  let current = state;
  for (let i = 0; i < count; i++) {
    if (current.zones.some((z) => (z.kind === 'drawPile' || z.kind === 'discardPile') && z.cards.some((c) => c.definitionId === definitionId))) {
      current = moveByDefinition(current, definitionId, zoneId);
      continue;
    }
    const template = current.zones.flatMap((z) => z.cards).find((c) => c.definitionId === definitionId);
    if (!template) throw new Error(`No ${definitionId} card to copy`);
    const taken = new Set(current.zones.flatMap((z) => z.cards.map((c) => c.instanceId)));
    let n = 1;
    while (taken.has(`${template.instanceId}-copy-${n}`)) n++;
    const copy = { ...template, instanceId: `${template.instanceId}-copy-${n}` };
    current = { ...current, zones: current.zones.map((z) => (z.id === zoneId ? { ...z, cards: [...z.cards, copy] } : z)) };
  }
  return current;
}

// Moves every card in the seat's hand to the discard pile, so the seat holds nothing that could answer a window.
export function emptyHand(state: GameState, seatId: string): GameState {
  const hand = state.zones.find((z) => z.id === seatOf(state, seatId).hand.zoneId);
  const discard = state.zones.find((z) => z.kind === 'discardPile');
  if (!discard) throw new Error('No discard pile');
  return { ...state, zones: (hand?.cards ?? []).reduce((zones, c) => moveCard(zones, c.instanceId, discard.id), state.zones) };
}

// `seatId` plays the `definitionId` card from its hand at the seats `targetSeatIds`, as a real PlayCardAction.
export function playCard(state: GameState, registry: ContentRegistry, seatId: string, definitionId: string, targetSeatIds: string[] = []): GameState {
  const hand = state.zones.find((z) => z.id === seatOf(state, seatId).hand.zoneId);
  const card = hand?.cards.find((c) => c.definitionId === definitionId);
  if (!card) throw new Error(`${seatId} holds no ${definitionId}`);
  return act(state, registry, {
    kind: 'PlayCardAction',
    seatId,
    cardInstanceId: card.instanceId,
    targets: targetSeatIds.map((id) => ({ kind: 'seat' as const, seatId: id })),
  });
}

export function equip(state: GameState, seatId: string, definitionId: string): GameState {
  return moveByDefinition(state, definitionId, seatOf(state, seatId).equipped.zoneId);
}

export function placeJudgment(state: GameState, seatId: string, definitionId: string): GameState {
  return moveByDefinition(state, definitionId, seatOf(state, seatId).judgment.zoneId);
}

// The seat holds exactly these two Generals, both face down, at full HP, in the main General's Kingdom.
export function setGenerals(state: GameState, registry: ContentRegistry, seatId: string, mainId: string, deputyId: string): GameState {
  const main = registry.generals.get(mainId);
  const deputy = registry.generals.get(deputyId);
  if (!main || !deputy) throw new Error(`Unknown General ${main ? deputyId : mainId}`);
  const maxHp = pairMaxHp(main, deputy);
  return {
    ...state,
    seats: state.seats.map((s) =>
      s.id === seatId
        ? {
            ...s,
            kingdom: main.kingdom,
            generals: { main: { generalDefinitionId: mainId, revealed: false }, deputy: { generalDefinitionId: deputyId, revealed: false } },
            maxCombinedHp: maxHp,
            combinedHp: maxHp,
          }
        : s
    ),
  };
}

// The seat's Generals, `slots` of them, face up.
export function revealGenerals(state: GameState, seatId: string, slots: Array<'main' | 'deputy'> = ['main', 'deputy']): GameState {
  return {
    ...state,
    seats: state.seats.map((s) =>
      s.id === seatId && s.generals
        ? { ...s, generals: { main: { ...s.generals.main, revealed: s.generals.main.revealed || slots.includes('main') }, ...(s.generals.deputy ? { deputy: { ...s.generals.deputy, revealed: s.generals.deputy.revealed || slots.includes('deputy') } } : {}) } }
        : s
    ),
  };
}

// The draw pile's top cards are, in order, the first card of each wanted suit (cards already put on top stay put),
// so the judgments that follow turn up black and red in the order the scenario needs.
export function stackDrawPile(state: GameState, suits: Array<'spade' | 'heart' | 'club' | 'diamond'>): GameState {
  const pile = state.zones.find((z) => z.kind === 'drawPile');
  if (!pile) throw new Error('No draw pile');
  const rest = [...pile.cards];
  const top = suits.map((suit) => {
    const at = rest.findIndex((c) => c.suit === suit);
    if (at < 0) throw new Error(`No ${suit} card left in the draw pile`);
    return rest.splice(at, 1)[0];
  });
  return { ...state, zones: state.zones.map((z) => (z.id === pile.id ? { ...z, cards: [...top, ...rest] } : z)) };
}

// Gives the seat `count` cards of `suit` from the draw pile, never one of `avoid` (a card that would answer a window).
export function giveOfSuit(state: GameState, seatId: string, suit: 'spade' | 'heart' | 'club' | 'diamond', count: number, avoid: string[] = ['shan', 'peach', 'wuxie']): GameState {
  const hand = seatOf(state, seatId).hand.zoneId;
  let zones = state.zones;
  for (let i = 0; i < count; i++) {
    const card = zones.filter((z) => z.id !== hand).flatMap((z) => z.cards).find((c) => c.suit === suit && !avoid.includes(c.definitionId));
    if (!card) throw new Error(`No ${suit} card to give`);
    zones = moveCard(zones, card.instanceId, hand);
  }
  return { ...state, zones };
}

export function setHp(state: GameState, seatId: string, hp: number): GameState {
  return { ...state, seats: state.seats.map((s) => (s.id === seatId ? { ...s, combinedHp: hp } : s)) };
}

// The seat's turn, in `phase`, with nothing pending.
export function setTurn(state: GameState, seatId: string, phase: Phase): GameState {
  seatOf(state, seatId);
  const {
    resolutionQueue: _queue,
    pendingChoice: _choice,
    pendingSelection: _selection,
    pendingArrangement: _arrangement,
    judgmentView: _judgment,
    ...rest
  } = state;
  return { ...rest, phase, pendingResponse: null, turn: { ...state.turn, ownerSeatId: seatId } };
}

export type WindowKind = 'response' | 'choice' | 'selection' | 'arrangement' | 'judgment';

export function windowOf(state: GameState): WindowKind | null {
  if (state.pendingResponse) return 'response';
  if (state.pendingChoice) return 'choice';
  if (state.pendingSelection) return 'selection';
  if (state.pendingArrangement) return 'arrangement';
  if (state.judgmentView) return 'judgment';
  return null;
}
