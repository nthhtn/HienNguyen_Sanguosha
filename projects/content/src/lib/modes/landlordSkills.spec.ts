import type { CardInstance, GameState } from 'engine';
import { abilityLog, askedAbout, card, handIds, harness, ids, table } from '../generals/skills.testing';
import { landlordMode, LANDLORD_SKILL_IDS } from './landlord';
import { domineer, LANDLORD_SKILLS, soar } from './landlordSkills';
import { buildContentRegistry } from '../registry';
import { abilityHint, abilityName, choicePromptText, selectionText } from '../display';

// Landlord's own triggers (Draw Phase, Judgment Phase), never ending the game.
const h = harness({ ...landlordMode, checkWinCondition: () => null });
const LANDLORD_SKILLS_GAINED = LANDLORD_SKILL_IDS.map((skillId) => ({ slot: 'main' as const, skillId }));
// `seatId` holds Soar and Domineer, as the Landlord does once its General is chosen.
const asLandlord = (s: GameState, seatId = 'seat-a'): GameState => ({ ...s, seats: s.seats.map((x) => (x.id === seatId ? { ...x, gainedSkills: LANDLORD_SKILLS_GAINED } : x)) });
// Spades: a judged Capture skips the Play Phase.
const pile = Array.from({ length: 20 }, (_, i) => card(`d${i}`, 'shan', 'spade', (i % 13) + 1));
const cards = (n: number, prefix = 'k') => Array.from({ length: n }, (_, i) => card(`${prefix}${i}`, 'shan', 'club'));
const playSkipped = (s: GameState) => s.log.some((e) => e.kind === 'PhaseSkippedEvent' && e.seatId === 'seat-a' && e.phase === 'Play');
const judged = (s: GameState) => s.log.some((e) => e.kind === 'JudgmentEvent');

// Seat-a's turn about to start (seat-d ends its own): seat-a is the Landlord unless `landlord` says otherwise.
function startOfTurn(hand: CardInstance[], judgment: CardInstance[], landlord = 'seat-a'): GameState {
  return h.settle(asLandlord(table({ drawPile: pile, 'seat-a:hand': hand, 'seat-a:judgment': judgment }, { phase: 'End', owner: 'seat-d' }), landlord));
}

describe('Landlord skills', () => {
  it('are in the registry under their ids, Domineer compulsory and Soar not', () => {
    const registry = buildContentRegistry();
    expect(LANDLORD_SKILLS.map((s) => s.id)).toEqual(['soar', 'domineer']);
    expect(registry.skills?.get('soar')).toBe(soar);
    expect(registry.skills?.get('domineer')).toBe(domineer);
    expect(domineer.compulsory).toBe(true);
    expect(soar.compulsory).toBeFalsy();
  });

  it('have their names, hint and prompts in English and Vietnamese', () => {
    expect([abilityName('soar'), abilityName('domineer')]).toEqual(['Soar', 'Domineer']);
    expect([abilityName('soar', 'vi'), abilityName('domineer', 'vi')]).toEqual(['Phi dương', 'Bạt hỗ']);
    expect(abilityHint('soar')).toBe('Discard 2 hand cards to discard 1 card from your judgment area');
    expect(selectionText('soar')).toEqual({ prompt: 'Choose 2 hand cards to discard', confirm: 'Discard' });
    expect(choicePromptText('soar')).toBe('Choose a card in your judgment area to discard');
    expect(abilityHint('soar', 'vi')).toBe('Bỏ 2 lá bài trên tay để bỏ 1 lá bài trong khu phán xét');
  });
});

describe('Domineer', () => {
  it('Domineer draws 1 at the start of the Prepare Phase', () => {
    const s = h.settle(asLandlord(table({ drawPile: pile, 'seat-a:hand': cards(1) }, { phase: 'End', owner: 'seat-d' })));
    // The draw comes between the Prepare Phase and the Judgment Phase.
    const startDraw = s.log.findIndex((e) => e.kind === 'PhaseChangedEvent' && e.seatId === 'seat-a' && e.phase === 'Start');
    const judgmentPhase = s.log.findIndex((e) => e.kind === 'PhaseChangedEvent' && e.seatId === 'seat-a' && e.phase === 'Judgment');
    const drawnBetween = s.log.slice(startDraw, judgmentPhase).filter((e) => e.kind === 'CardsDrawnEvent' && e.seatId === 'seat-a');
    expect(drawnBetween).toHaveLength(1);
    expect(abilityLog(s).some((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === 'domineer')).toBe(true);
    // No ask: the turn runs on to its Play Phase (1 + 1 + 2 cards).
    expect(s.phase).toBe('Play');
    expect(handIds(s, 'seat-a')).toHaveLength(4);
  });

  it('Domineer allows a second Sha in the Play Phase', () => {
    const shas = [card('s1', 'sha'), card('s2', 'sha'), card('s3', 'sha')];
    let s = asLandlord(table({ 'seat-a:hand': shas }));
    s = h.pass(h.play(s, 's1', 'seat-b'));
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 's2')).toBe(true);
    s = h.pass(h.play(s, 's2', 'seat-b'));
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 's3')).toBe(false);
  });

  it('Domineer only works for its holder', () => {
    const shas = [card('s1', 'sha'), card('s2', 'sha')];
    // Seat-b is the Landlord; seat-a, a Peasant, plays.
    let s = asLandlord(table({ 'seat-a:hand': shas }), 'seat-b');
    s = h.pass(h.play(s, 's1', 'seat-b'));
    expect(h.legal(s, 'seat-a').some((a) => a.kind === 'PlayCardAction' && a.cardInstanceId === 's2')).toBe(false);
    // Seat-a's turn start draws nothing for Domineer.
    const started = h.settle(asLandlord(table({ drawPile: pile, 'seat-a:hand': cards(1) }, { phase: 'End', owner: 'seat-d' }), 'seat-b'));
    expect(abilityLog(started).some((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === 'domineer')).toBe(false);
    expect(handIds(started, 'seat-a')).toHaveLength(3);
  });
});

describe('Soar', () => {
  it('Soar asks at the start of the Judgment Phase', () => {
    let s = startOfTurn(cards(2), [card('cap', 'capture')]);
    expect(askedAbout(s)).toBe('soar');
    // Asked before anything is judged.
    expect(judged(s)).toBe(false);
    s = h.use(s);
    // 2 hand cards (of 3, with Domineer's draw), then the judgment card.
    expect(s.pendingSelection).toMatchObject({ seatId: 'seat-a', of: 'cards', min: 2, max: 2 });
    expect([...s.pendingSelection!.eligibleIds].sort()).toEqual(['d0', 'k0', 'k1']);
    s = h.select(s, 'k0', 'k1');
    expect(s.pendingChoice?.options.map((o) => o.id)).toEqual(['cap']);
    s = h.choose(s, 'cap');
    expect(ids(s, 'discardPile')).toEqual(expect.arrayContaining(['k0', 'k1', 'cap']));
    expect(ids(s, 'seat-a:judgment')).toEqual([]);
    expect(judged(s)).toBe(false);
    expect(playSkipped(s)).toBe(false);
    expect(s.phase).toBe('Play');
    expect(abilityLog(s).some((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === 'soar')).toBe(true);
  });

  it('Soar lets the Landlord pick which judgment card goes', () => {
    let s = h.use(startOfTurn(cards(2), [card('cap', 'capture'), card('lt', 'lightning')]));
    s = h.select(s, 'k0', 'k1');
    expect(s.pendingChoice?.options.map((o) => o.id).sort()).toEqual(['cap', 'lt']);
    s = h.choose(s, 'lt');
    expect(ids(s, 'discardPile')).toContain('lt');
    // Capture stays and is judged (a spade: the Play Phase is skipped).
    expect(judged(s)).toBe(true);
    expect(playSkipped(s)).toBe(true);
  });

  it('Soar counts the card Domineer draws', () => {
    // 1 hand card + Domineer's draw = 2 at the start of the Judgment Phase.
    expect(askedAbout(startOfTurn(cards(1), [card('cap', 'capture')]))).toBe('soar');
  });

  it('Soar is not asked', () => {
    // Not with 1 hand card at the start of the Judgment Phase (an empty hand + Domineer's draw).
    expect(askedAbout(startOfTurn([], [card('cap', 'capture')]))).not.toBe('soar');
    // Not with an empty judgment area.
    expect(askedAbout(startOfTurn(cards(3), []))).not.toBe('soar');
    // Not in another seat's turn: seat-b, the Landlord, holds the Capture; seat-a's turn starts.
    const other = h.settle(asLandlord(table({ drawPile: pile, 'seat-a:hand': cards(3), 'seat-b:hand': cards(3, 'b'), 'seat-b:judgment': [card('cap', 'capture')] }, { phase: 'End', owner: 'seat-d' }), 'seat-b'));
    expect(askedAbout(other)).not.toBe('soar');
    expect(abilityLog(other).some((e) => e.kind === 'AbilityUsedEvent' && e.abilityId === 'soar')).toBe(false);
  });

  it('Soar is not asked when the Judgment Phase is skipped', () => {
    const before = asLandlord(table({ drawPile: pile, 'seat-a:hand': cards(3), 'seat-a:judgment': [card('cap', 'capture')] }, { phase: 'End', owner: 'seat-d' }));
    // Seat-a's turn has begun, its Judgment Phase flagged to skip; its Start is entered next.
    const s = h.run({ ...before, phase: 'Start', turn: { ...before.turn, turnNumber: 2, ownerSeatId: 'seat-a', flags: { skipJudgment: true } } }, [
      { kind: 'SkillStepEffect', owner: { kind: 'general', seatId: 'seat-a', slot: 'main', skillId: 'soar' }, step: 'offer' },
    ]);
    expect(askedAbout(s)).not.toBe('soar');
  });

  it('Soar declined: the judgment resolves as usual', () => {
    const s = h.decline(startOfTurn(cards(2), [card('cap', 'capture')]));
    expect(handIds(s, 'seat-a')).toEqual(expect.arrayContaining(['k0', 'k1']));
    expect(judged(s)).toBe(true);
    expect(playSkipped(s)).toBe(true);
  });

  it('Soar cancelled at the hand card pick: nothing is discarded and the judgment resolves', () => {
    const s = h.cancel(h.use(startOfTurn(cards(2), [card('cap', 'capture')])));
    expect(handIds(s, 'seat-a')).toEqual(expect.arrayContaining(['k0', 'k1']));
    expect(judged(s)).toBe(true);
  });
});
