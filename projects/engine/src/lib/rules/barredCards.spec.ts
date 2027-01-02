import { redactStateForSeat } from '../domain/redact';
import type { CardInstance, GameState, PendingSelection } from '../domain/types';
import type { ContentRegistry } from '../registry/types';
import { createRng } from '../rng/rng';
import { barredColours, barredPicks, colourPickedBarred, handCardBarred, picksBarred, unbarredCards } from './barredCards';
import { colourBarredFlag } from './cardFlags';
import { validateSelection } from './selection';

const card = (instanceId: string, suit: CardInstance['suit']): CardInstance => ({ instanceId, definitionId: 'x', suit, rank: 5 });
const [h1, h2, s1, o1, o2] = [card('h1', 'heart'), card('h2', 'diamond'), card('s1', 'spade'), card('o1', 'heart'), card('o2', 'heart')];
// Seat a's General reads spades as hearts.
const registry: ContentRegistry = { cards: new Map(), generals: new Map([['reader', { id: 'reader', name: 'R', kingdom: 'Wu', maxHp: 4, gender: 'female', skills: [{ id: 'reads', modifiers: { suitAs: { spade: 'heart' } } }] }]]) as never };

function table(flags: Record<string, boolean> | undefined, general = 'none'): GameState {
  const seat = (id: string, index: number) => ({
    id, index, kingdom: 'Wu' as const, combinedHp: 4, maxCombinedHp: 4, eliminated: false,
    generals: { main: { generalDefinitionId: id === 'a' ? general : 'none', revealed: true }, deputy: { generalDefinitionId: 'none', revealed: true } },
    hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` }, underTreasure: { zoneId: `${id}:treasure` },
  });
  return {
    seats: [seat('a', 0), seat('b', 1)], players: [], turn: { turnNumber: 1, ownerSeatId: 'b', extraTurnStack: [], ...(flags ? { flags } : {}) }, phase: 'Play',
    zones: [
      { id: 'a:hand', kind: 'hand', ownerSeatId: 'a', cards: [h1, h2, s1] },
      { id: 'a:equip', kind: 'equip', ownerSeatId: 'a', cards: [] },
      { id: 'a:treasure', kind: 'pile', ownerSeatId: 'a', secret: true, cards: [o1, o2] },
      { id: 'b:hand', kind: 'hand', ownerSeatId: 'b', cards: [] },
    ],
    pendingResponse: null, log: [], rng: createRng(1), result: null, generalSelection: null,
  };
}
const red = { [colourBarredFlag('a', 'red')]: true };
const ids = (cards: CardInstance[]) => cards.map((c) => c.instanceId);

it('bars the hand cards of the colour for that seat alone, as its skills read the suit', () => {
  const barred = (s: GameState, seatId = 'a') => [h1, h2, s1, o1].filter((c) => handCardBarred(s, seatId, c, registry)).map((c) => c.instanceId);
  expect([barred(table(undefined)), barred(table(red)), barred(table(red), 'b'), barred(table(red, 'reader'))]).toEqual([[], ['h1', 'h2'], [], ['h1', 'h2', 's1']]);
  expect([barredColours(table(red), 'a'), barredColours(table(red), 'b')]).toEqual([['red'], []]);
  const dead = table(red);
  expect(barredColours({ ...dead, seats: dead.seats.map((s) => ({ ...s, eliminated: s.id === 'a' })) }, 'a')).toEqual([]);
});

it('of cards used together, a barred one needs one of another colour', () => {
  const s = table(red);
  expect(barredPicks(s, 'a', [h1, h2, s1, o1], registry)).toEqual([{ colour: 'red', ids: ['h1', 'h2'], freedBy: ['s1'] }]);
  expect(barredPicks(s, 'a', [s1, o1], registry)).toEqual([]);
  const left = (cards: CardInstance[], count: number, oneColour = false) => ids(unbarredCards(s, 'a', cards, count, oneColour, registry));
  expect([left([h1, h2, s1, o1], 2), left([h1, h2, o1], 2), left([h1, s1], 1), left([h1, s1, o1], 2, true)]).toEqual([['h1', 'h2', 's1', 'o1'], ['o1'], ['s1'], ['s1', 'o1']]);
  // Both colours barred: two hand cards of different colours have no colour, so they are free.
  const both = table({ ...red, [colourBarredFlag('a', 'black')]: true });
  const barred = barredPicks(both, 'a', [h1, h2, s1], registry);
  expect([picksBarred({ barred }, ['h1', 'h2']), picksBarred({ barred }, ['h1', 's1'])]).toEqual([true, false]);
  expect([colourPickedBarred({ barred }, ['h1', 'h2']), colourPickedBarred({ barred }, ['h1', 's1']), colourPickedBarred({}, ['h1'])]).toEqual(['red', null, null]);
});

it('a selection refuses a barred pick, and only the picker sees what it bars', () => {
  const selection: PendingSelection = {
    id: 'p', seatId: 'a', reason: { kind: 'death-penalty' }, of: 'cards', eligibleIds: ['h1', 'h2', 's1'], min: 2, max: 2, barred: [{ colour: 'red', ids: ['h1', 'h2'], freedBy: ['s1'] }],
    then: { kind: 'effects', effects: [] } as never,
  };
  const s = { ...table(red), pendingSelection: selection };
  const pick = (...picked: string[]) => validateSelection(s, { kind: 'SelectAction', seatId: 'a', selectionId: 'p', ids: picked });
  expect([pick('h1', 's1'), pick('h1', 'h2')]).toEqual([null, 'Cards of that colour can’t be used this turn']);
  expect(redactStateForSeat(s, 'a').pendingSelection?.barred).toEqual(selection.barred);
  expect('barred' in redactStateForSeat(s, 'b').pendingSelection!).toBe(false);
});
