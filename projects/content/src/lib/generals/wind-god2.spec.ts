import type { GameState } from 'engine';
import { card, handIds, harness, hp, ids, table, TableOptions } from './skills.testing';

const h = harness();
const at = (seatId: string, general: string): TableOptions['generals'] => ({ [seatId]: [general, 'filler-meng-huo', true] });
const guan = (cards: Record<string, ReturnType<typeof card>[]> = {}, o: TableOptions = {}) => table(cards, { generals: at('seat-a', 'god-guan-yu'), ...o });
const conversions = (s: GameState, seatId: string) => h.legal(s, seatId).filter((a) => a.kind === 'UseConversionAction');
const alive = (s: GameState, id: string) => !s.seats.find((x) => x.id === id)!.eliminated;

describe('God Guan Yu — War God', () => {
  it('a heart in hand is a Sha, offered against any seat whatever the range', () => {
    const s = guan({ 'seat-a:hand': [card('h1', 'peach', 'heart', 3)] }, { seats: 6 });
    const targets = conversions(s, 'seat-a').flatMap((a) => (a.kind === 'UseConversionAction' ? [a.pickTargets?.eligibleIds ?? a.targets.map((t) => (t.kind === 'seat' ? t.seatId : ''))] : [])).flat();
    expect(targets).toContain('seat-d'); // the far side of a 6-seat table
  });

  it('a heart cannot be played as itself: a heart Peach is not offered as Peach', () => {
    const s = guan({ 'seat-a:hand': [card('h1', 'peach', 'heart', 3), card('p2', 'peach', 'spade', 4)] }, { hp: { 'seat-a': 2 } });
    const plays = h.legal(s, 'seat-a').filter((a) => a.kind === 'PlayCardAction').map((a) => (a.kind === 'PlayCardAction' ? a.cardInstanceId : ''));
    expect(plays).toContain('p2');
    expect(plays).not.toContain('h1');
  });

  it('a heart answers a Sha-demanding window as a Sha, never a Shan', () => {
    const s = h.play(guan({ 'seat-a:hand': [card('h1', 'shan', 'heart', 3)], 'seat-b:hand': [card('s1', 'sha')] }, { owner: 'seat-b' }), 's1', 'seat-a');
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'RespondAction' && a.cardInstanceId === 'h1')).toBe(false);
  });
});

describe('God Guan Yu — Fighting Soul', () => {
  const hitBy = (s: GameState, source: string, amount: number) =>
    h.run(s, [{ kind: 'DamageEffect', damage: { source: { kind: 'seat', seatId: source }, target: { kind: 'seat', seatId: 'seat-a' }, amount, nature: 'normal', cause: { skillId: 'test' } } } as never]);
  const marked = (s: GameState, id: string) => s.seats.find((x) => x.id === id)!.marks?.['nightmare'] ?? 0;

  it('gives the damage source a Nightmare Token for each unit of damage', () => {
    const s = hitBy(guan({}), 'seat-b', 2);
    expect(marked(s, 'seat-b')).toBe(2);
    expect(marked(hitBy(guan({}), 'seat-a', 1), 'seat-a')).toBe(0);
  });

  const seatWithTokens = (tokens: Record<string, number>, deck: ReturnType<typeof card>[]) => {
    const s = guan({ drawPile: deck });
    return { ...s, seats: s.seats.map((x) => (tokens[x.id] ? { ...x, marks: { nightmare: tokens[x.id] } } : x)) };
  };
  const dies = (s: GameState) => h.run(s, [{ kind: 'EliminateSeatEffect', seatId: 'seat-a' }]);

  it('at his death the seat with the most tokens judges: a non-Peach kills it at once', () => {
    let s = dies(seatWithTokens({ 'seat-b': 1, 'seat-c': 3 }, [card('j1', 'sha', 'club', 4)]));
    s = s.pendingChoice ? h.choose(s, 'seat-c') : s;
    s = s.judgmentView ? h.act(s, { kind: 'AcknowledgeJudgmentAction', seatId: s.turn.ownerSeatId } as never) : s;
    expect(alive(s, 'seat-c')).toBe(false);
    expect(alive(s, 'seat-b')).toBe(true);
  });

  it('a Peach on the judgment saves it', () => {
    let s = dies(seatWithTokens({ 'seat-c': 3 }, [card('j1', 'peach', 'heart', 4)]));
    s = s.judgmentView ? h.act(s, { kind: 'AcknowledgeJudgmentAction', seatId: s.turn.ownerSeatId } as never) : s;
    expect(alive(s, 'seat-c')).toBe(true);
  });

  it('with a tie, Guan Yu chooses who judges', () => {
    const s = dies(seatWithTokens({ 'seat-b': 2, 'seat-c': 2 }, [card('j1', 'sha', 'club', 4)]));
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(expect.arrayContaining(['seat-b', 'seat-c']));
  });
});
void handIds; void hp; void ids;
