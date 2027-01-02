import { Action, ChoiceOption, GameState, PendingChoice } from 'engine';
import { vi } from '../i18n/vi';
import { makeTranslator, Translator } from '../i18n/translator';
import { choiceDialogOptions, choiceOptionLabel, describeChoice } from './choice-description';

const players = [
  { id: 'p0', seatId: 'seat-0', kind: 'human' as const, name: 'Hing' },
  { id: 'p1', seatId: 'seat-1', kind: 'bot' as const, name: 'Seat 1' },
];
const choice = (as: string, verb: 'take' | 'discard', targetSeatId?: string): PendingChoice => ({
  id: 'c', seatId: 'seat-0', verb, options: [],
  reason: { kind: 'choice', card: { as, colour: 'black', physical: [] }, userSeatId: 'seat-0', ...(targetSeatId ? { targetSeatId } : {}) },
});
const state = (pendingChoice?: PendingChoice): GameState => ({
  seats: [], zones: [], log: [], pendingResponse: null, result: null, generalSelection: null, phase: 'Play', players,
  turn: { turnNumber: 1, ownerSeatId: 'seat-0', extraTurnStack: [] }, rng: { seed: 1, counter: 0 },
  ...(pendingChoice ? { pendingChoice } : {}),
});

describe('describeChoice', () => {
  const skill = (skillId: string, verb: PendingChoice['verb'], targetSeatId?: string, options: ChoiceOption[] = [{ id: 'seat-1', shows: { kind: 'seat', seatId: 'seat-1' }, effects: [] }]): PendingChoice => ({
    id: 'k', seatId: 'seat-0', verb, options,
    reason: { kind: 'ability', owner: { kind: 'general', seatId: 'seat-0', slot: 'main', skillId }, abilityId: skillId, ...(targetSeatId ? { targetSeatId } : {}) },
  });

  it("Sudden Attack: choose one of the seat's cards to discard", () => {
    expect(describeChoice(state(skill('sudden-attack', 'discard', 'seat-1')), 'seat-0')).toEqual({ title: 'Sudden Attack', prompt: 'Choose a card to discard from Seat 1', confirmLabel: 'Discard' });
  });

  it("Eagle's Flight: the prompt shows both Compete cards, and its labels are translated", () => {
    const eagle = 'kingdomWars:eagles-flight';
    const next = (rank: number) => ({ kind: 'SkillStepEffect' as const, owner: { kind: 'general' as const, seatId: 'seat-0', slot: 'deputy' as const, skillId: 'heavens-justice' }, step: 'compete-shown', data: { target: 'seat-1', userCard: 'x', targetCard: 'y', asked: ['seat-0'], ranks: { user: rank, target: 10 } } });
    const options: ChoiceOption[] = [
      { id: 'rank-up', shows: { kind: 'label', text: 'Raise by 3' }, effects: [next(12)] },
      { id: 'rank-down', shows: { kind: 'label', text: 'Lower by 3' }, effects: [next(6)] },
    ];
    const s: GameState = {
      ...state(skill(eagle, 'pick', 'seat-1', options)),
      log: [{ kind: 'CardShownEvent', seatId: 'seat-0', card: { instanceId: 'x', definitionId: 'shan', suit: 'heart', rank: 9 } }, { kind: 'CardShownEvent', seatId: 'seat-1', card: { instanceId: 'y', definitionId: 'sha', suit: 'spade', rank: 10 } }],
    };
    const viTr = makeTranslator(vi, 'vi');
    expect(describeChoice(s, 'seat-0')).toEqual({ title: "Eagle's Flight", prompt: "Your card: 9 ♥. Seat 1's card: 10 ♠", confirmLabel: 'Choose' });
    expect(describeChoice(s, 'seat-0', viTr)).toMatchObject({ title: 'Ưng dương', prompt: 'Lá của bạn: 9 ♥. Lá của Người chơi 1: 10 ♠' });
    expect(options.map((o) => choiceOptionLabel(o.shows, players, undefined, undefined, o.id))).toEqual(['Raise by 3', 'Lower by 3']);
    expect(options.map((o) => choiceOptionLabel(o.shows, players, undefined, viTr, o.id))).toEqual(['Tăng 3', 'Giảm 3']);
  });

  it('Fight to the Death: a card of the player, in its own words', () => {
    expect(describeChoice(state(skill('kingdomWars:fight-to-the-death', 'discard', 'seat-1')), 'seat-0')).toEqual({ title: 'Fight to the Death', prompt: 'Choose a card of Seat 1', confirmLabel: 'Discard' });
  });

  it('Extortion: a card of the player; the Collapse it leads to: its own words', () => {
    expect(describeChoice(state(skill('kingdomWars:extortion', 'take', 'seat-1')), 'seat-0')).toEqual({ title: 'Extortion', prompt: 'Choose a card of Seat 1', confirmLabel: 'Take' });
    expect(describeChoice(state(skill('kingdomWars:collapse', 'pick', undefined, [])), 'seat-0')).toEqual({ title: 'Collapse', prompt: 'Choose how Collapse costs you', confirmLabel: 'Choose' });
  });

  it('Pierce the Heart: its target picks one of two labels', () => {
    expect(describeChoice(state(skill('kingdomWars:pierce-the-heart', 'pick', 'seat-0', [])), 'seat-0')).toMatchObject({ title: 'Pierce the Heart', confirmLabel: 'Choose' });
  });

  it('Rouse the Tiger: the seat its target damages', () => {
    expect(describeChoice(state(skill('rouse-the-tiger', 'pick', 'seat-1')), 'seat-0')).toEqual({ title: 'Rouse the Tiger', prompt: 'Choose a seat for Seat 1 to damage', confirmLabel: 'Choose' });
  });

  it('Bewilder: believe or doubt the claim', () => {
    const doubt: PendingChoice = {
      id: 'b', seatId: 'seat-0', verb: 'pick',
      reason: { kind: 'ability', owner: { kind: 'general', seatId: 'seat-1', slot: 'main', skillId: 'bewilder' }, abilityId: 'bewilder', cardId: 'sha' },
      options: [{ id: 'believe', shows: { kind: 'label', text: 'Believe' }, effects: [] }, { id: 'doubt', shows: { kind: 'label', text: 'Doubt' }, effects: [] }],
    };
    expect(describeChoice(state(doubt), 'seat-0')).toEqual({ title: 'Bewilder', prompt: 'Seat 1 claims Slash. Believe or doubt?', confirmLabel: 'Choose' });
  });

  it("a skill's take (Feedback): choose a card to take from the seat", () => {
    const feedback: PendingChoice = {
      id: 'f', seatId: 'seat-0', verb: 'take', options: [],
      reason: { kind: 'ability', owner: { kind: 'general', seatId: 'seat-0', slot: 'main', skillId: 'feedback' }, abilityId: 'feedback', targetSeatId: 'seat-1' },
    };
    expect(describeChoice(state(feedback), 'seat-0')).toEqual({ title: 'Feedback', prompt: 'Choose a card to take from Seat 1', confirmLabel: 'Take' });
  });

  it('Gender Swords’ target: discard a hand card, or let the user draw', () => {
    const gs: PendingChoice = {
      id: 'gs', seatId: 'seat-0', verb: 'discard',
      reason: { kind: 'choice', card: { as: 'gender-swords', colour: 'black', physical: [] }, userSeatId: 'seat-1', targetSeatId: 'seat-0' },
      options: [{ id: 'decline', shows: { kind: 'decline' }, effects: [] }],
    };
    expect(describeChoice(state(gs), 'seat-0')).toEqual({
      title: 'Gender Swords',
      prompt: 'Discard a hand card, Or let Seat 1 draw 1 card',
      confirmLabel: 'Discard',
      declineLabel: 'Let Seat 1 Draw',
    });
    expect(choiceOptionLabel({ kind: 'decline' }, players, 'Let Seat 1 Draw')).toBe('Let Seat 1 Draw');
  });

  it('names the Tool, says what to do, and labels the button Take or Discard', () => {
    expect(describeChoice(state(choice('steal', 'take', 'seat-1')), 'seat-0')).toEqual({ title: 'Steal', prompt: 'Choose a card to take from Seat 1', confirmLabel: 'Take' });
    expect(describeChoice(state(choice('break', 'discard', 'seat-1')), 'seat-0')).toEqual({ title: 'Break', prompt: 'Choose a card to discard from Seat 1', confirmLabel: 'Discard' });
    expect(describeChoice(state(choice('harvest', 'take')), 'seat-0')).toEqual({ title: 'Harvest', prompt: 'Choose a card to take', confirmLabel: 'Take' });
  });

  it("a Tool's label choice (Drowning): choose one, with translated options", () => {
    const options: ChoiceOption[] = [
      { id: 'drowning-discard', shows: { kind: 'label', text: 'Discard All Your Equipment' }, effects: [] },
      { id: 'drowning-damage', shows: { kind: 'label', text: 'Take 1 Thunder Damage' }, effects: [] },
    ];
    const pick: PendingChoice = { ...choice('drowning', 'discard', 'seat-0'), verb: 'pick', options };
    const viTr = makeTranslator(vi, 'vi');
    expect(describeChoice(state(pick), 'seat-0')).toEqual({ title: 'Drowning', prompt: 'Choose one', confirmLabel: 'Choose' });
    expect(describeChoice(state(pick), 'seat-0', viTr)).toMatchObject({ prompt: 'Chọn một', confirmLabel: 'Chọn' });
    expect(options.map((o) => choiceOptionLabel(o.shows, players, undefined, viTr, o.id))).toEqual(['Bỏ toàn bộ trang bị', 'Chịu 1 sát thương sét']);
    expect(options.map((o) => choiceOptionLabel(o.shows, players, undefined, undefined, o.id))).toEqual(['Discard All Your Equipment', 'Take 1 Thunder Damage']);
  });

  it("Pierce the Heart's label choice has translated options", () => {
    const options: ChoiceOption[] = [
      { id: 'pierced-discard', shows: { kind: 'label', text: 'Discard All Equipment and Lose 1 HP' }, effects: [] },
      { id: 'pierced-remove', shows: { kind: 'label', text: 'Remove the Deputy General' }, effects: [] },
    ];
    const viTr = makeTranslator(vi, 'vi');
    expect(options.map((o) => choiceOptionLabel(o.shows, players, undefined, viTr, o.id))).toEqual(['Bỏ mọi trang bị và mất 1 Sinh lực', 'Loại bỏ Phó tướng']);
    expect(options.map((o) => choiceOptionLabel(o.shows, players, undefined, undefined, o.id))).toEqual(['Discard All Equipment and Lose 1 HP', 'Remove the Deputy General']);
  });

  it("Alliance Feast's label choice has translated options", () => {
    const options: ChoiceOption[] = [
      { id: 'feast-recover', shows: { kind: 'label', text: 'Recover 1 HP' }, effects: [] },
      { id: 'feast-draw', shows: { kind: 'label', text: 'Draw 1 Card and Unchain' }, effects: [] },
    ];
    const viTr = makeTranslator(vi, 'vi');
    expect(options.map((o) => choiceOptionLabel(o.shows, players, undefined, viTr, o.id))).toEqual(['Hồi 1 Sinh lực', 'Rút 1 lá và tháo xích']);
    expect(options.map((o) => choiceOptionLabel(o.shows, players, undefined, undefined, o.id))).toEqual(['Recover 1 HP', 'Draw 1 Card and Unchain']);
  });

  it("Imperial Order's label choice has translated options", () => {
    const label = (id: string, text: string): ChoiceOption => ({ id, shows: { kind: 'label', text }, effects: [] });
    const options = [
      label('order-reveal-main', 'Reveal Main General, Draw 1'), label('order-reveal-deputy', 'Reveal Deputy General, Draw 1'),
      label('order-discard', 'Discard an Equipment Card'), label('order-lose-hp', 'Lose 1 HP'),
    ];
    const viTr = makeTranslator(vi, 'vi');
    expect(options.map((o) => choiceOptionLabel(o.shows, players, undefined, viTr, o.id))).toEqual(['Lật Chủ tướng, rút 1 lá', 'Lật Phó tướng, rút 1 lá', 'Bỏ một lá trang bị', 'Mất 1 Sinh lực']);
  });

  it('is null when the viewer has no choice to make', () => {
    expect(describeChoice(state(choice('steal', 'take', 'seat-1')), 'seat-1')).toBeNull();
    expect(describeChoice(state(), 'seat-0')).toBeNull();
  });
  it('Upheaval: a seat to Slash, or pass', () => {
    const options: ChoiceOption[] = [
      { id: 'seat-1', shows: { kind: 'seat', seatId: 'seat-1' }, effects: [] },
      { id: 'pass', shows: { kind: 'label', text: 'Pass (Lose 1 HP)' }, effects: [] },
    ];
    expect(describeChoice(state(skill('upheaval', 'pick', undefined, options)), 'seat-0')).toEqual({ title: 'Upheaval', prompt: 'Choose a seat to play a Slash at, or pass', confirmLabel: 'Choose' });
  });

  it('Collapse and Brave Spirit: their own words', () => {
    const labels: ChoiceOption[] = [{ id: 'a', shows: { kind: 'label', text: 'A' }, effects: [] }, { id: 'b', shows: { kind: 'label', text: 'B' }, effects: [] }];
    expect(describeChoice(state(skill('collapse', 'pick', undefined, labels)), 'seat-0')).toEqual({ title: 'Collapse', prompt: 'Choose how Collapse costs you', confirmLabel: 'Choose' });
    expect(describeChoice(state(skill('brave-spirit', 'pick', 'seat-1', labels)), 'seat-0')).toEqual({ title: 'Brave Spirit', prompt: 'Choose how Seat 1 draws and discards', confirmLabel: 'Choose' });
  });

  it('Grain Supply: which Farm, and who gets it', () => {
    const farms: ChoiceOption[] = [{ id: 'f1', shows: { kind: 'card', card: { instanceId: 'f1', definitionId: 'shan', suit: 'spade', rank: 3 } }, effects: [] }];
    const pick = state(skill('kingdomWars:grain-supply', 'pick', 'seat-1', farms));
    expect(describeChoice(pick, 'seat-0')).toEqual({ title: 'Grain Supply', prompt: 'Choose a Farm to give Seat 1', confirmLabel: 'Choose' });
    expect(describeChoice(pick, 'seat-0', makeTranslator(vi, 'vi'))).toMatchObject({ title: 'Tư lương', prompt: 'Chọn một Điền để đưa cho Người chơi 1' });
  });

  it('Kingdom Wars Sorrow: which of the killer’s Generals, offered as Main and Deputy, never by name', () => {
    const slots: ChoiceOption[] = [
      { id: 'main', shows: { kind: 'label', text: 'Main General' }, effects: [] },
      { id: 'deputy', shows: { kind: 'label', text: 'Deputy General' }, effects: [] },
    ];
    expect(describeChoice(state(skill('kingdomWars:sorrow', 'pick', 'seat-1', slots)), 'seat-0')).toEqual({ title: 'Sorrow', prompt: "Choose which of Seat 1's Generals loses its skills", confirmLabel: 'Choose' });
    expect(slots.map((o) => choiceOptionLabel(o.shows, players, undefined, undefined, o.id))).toEqual(['Main General', 'Deputy General']);
  });

  it('Exile, Brave Spirit and Alliance seat picks name what the seat does', () => {
    const seats: ChoiceOption[] = [{ id: 'seat-1', shows: { kind: 'seat', seatId: 'seat-1' }, effects: [] }];
    expect(describeChoice(state(skill('exile', 'pick', undefined, seats)), 'seat-0')!.prompt).toBe('Choose a seat to turn over');
    expect(describeChoice(state(skill('brave-spirit', 'pick', undefined, seats)), 'seat-0')!.prompt).toBe('Choose a seat to draw and discard cards');
    expect(describeChoice(state(skill('alliance', 'pick', 'seat-1', seats)), 'seat-0')!.prompt).toBe('Choose a seat to swap hands with Seat 1');
  });

  it('names the card being given, with its face', () => {
    const card = { instanceId: 'c1', definitionId: 'sha', suit: 'spade' as const, rank: 7 };
    const seats: ChoiceOption[] = [{ id: 'seat-1', shows: { kind: 'seat', seatId: 'seat-1' }, effects: [], card }];
    expect(describeChoice(state(skill('kingdomWars:bequeathed-strategy', 'pick', undefined, seats)), 'seat-0')!.prompt).toBe('Choose a seat to give Slash (7 ♠) to');
  });
});

describe('the Hulao Gate death penalty', () => {
  const penalty: PendingChoice = {
    id: 'c', seatId: 'seat-0', verb: 'pick', reason: { kind: 'death-penalty' },
    options: [
      { id: 'recover', shows: { kind: 'label', text: 'Recover 1 HP' }, effects: [] },
      { id: 'draw', shows: { kind: 'label', text: 'Draw 1 Card' }, effects: [] },
    ],
  };

  it('is titled, and its two options keep their words', () => {
    expect(describeChoice(state(penalty), 'seat-0')).toEqual({ title: 'Death Penalty', prompt: 'An Ally has fallen: choose one', confirmLabel: 'Choose' });
    const legal = penalty.options.map((o): Action => ({ kind: 'ChooseOptionAction', seatId: 'seat-0', choiceId: 'c', optionId: o.id }));
    expect(choiceDialogOptions(penalty.options, legal, players).map((o) => o.label)).toEqual(['Recover 1 HP', 'Draw 1 Card']);
  });

  it('shows both options in Vietnamese, the 1-card draw under the id of the 2-card one', () => {
    const legal = penalty.options.map((o): Action => ({ kind: 'ChooseOptionAction', seatId: 'seat-0', choiceId: 'c', optionId: o.id }));
    const tr = makeTranslator(vi, 'vi');
    expect(choiceDialogOptions(penalty.options, legal, players, undefined, [], tr).map((o) => o.label)).toEqual(['Hồi 1 Sinh lực', 'Rút 1 lá bài']);
    expect(describeChoice(state(penalty), 'seat-0', tr)!.title).toBe('Phạt trận vong');
  });
});

describe('choiceOptionLabel', () => {
  it('labels a hand by its owner and size, and a card by its name and face', () => {
    expect(choiceOptionLabel({ kind: 'hidden-hand', seatId: 'seat-1', count: 3 }, players)).toBe("Seat 1's Hand (3 Cards)");
    expect(choiceOptionLabel({ kind: 'hidden-hand', seatId: 'seat-1', count: 1 }, players)).toBe("Seat 1's Hand (1 Card)");
    expect(choiceOptionLabel({ kind: 'card', card: { instanceId: 'l', definitionId: 'silver-lion', suit: 'club', rank: 1 } }, players)).toBe('Silver Lion (A ♣)');
  });
});

describe('choiceDialogOptions', () => {
  const pick = (optionId: string): Action => ({ kind: 'ChooseOptionAction', seatId: 'seat-0', choiceId: 'c', optionId });
  const lion = { instanceId: 'lion-1', definitionId: 'silver-lion', suit: 'club' as const, rank: 1 };
  const options: ChoiceOption[] = [
    { id: 'hand', shows: { kind: 'hidden-hand', seatId: 'seat-1', count: 3 }, effects: [] },
    { id: 'lion-1', shows: { kind: 'card', card: lion }, effects: [] },
  ];

  it('shows a hand as one face-down card per card in it, each picking the hand at random', () => {
    const shown = choiceDialogOptions(options, [pick('hand'), pick('lion-1')], players);
    const hand = shown.filter((o) => o.faceDown);
    expect(hand.map((o) => o.id)).toEqual(['hand#1', 'hand#2', 'hand#3']);
    expect(hand.map((o) => o.label)).toEqual(['Hand Card 1', 'Hand Card 2', 'Hand Card 3']);
    expect(hand.every((o) => o.action === shown[0].action && !o.card)).toBe(true);
    expect(hand[0].action).toEqual(pick('hand'));
  });

  it('keeps each face-up card as its own option', () => {
    expect(choiceDialogOptions(options, [pick('hand'), pick('lion-1')], players)[3]).toEqual({ id: 'lion-1', action: pick('lion-1'), card: lion, label: 'Silver Lion (A ♣)' });
  });

  it('drops an option the engine does not offer', () => {
    expect(choiceDialogOptions(options, [pick('lion-1')], players).map((o) => o.id)).toEqual(['lion-1']);
  });
});

describe('ability asks', () => {
  it('labels the Use and Don’t options', () => {
    expect(choiceOptionLabel({ kind: 'use' }, [])).toBe('Use');
    expect(choiceOptionLabel({ kind: 'decline' }, [])).toBe("Don't");
  });
});

describe('describeChoice for a skill’s pick or give', () => {
  const owner = { kind: 'general' as const, seatId: 'seat-1', slot: 'main' as const, skillId: 'kindness' };
  const pick = (verb: 'pick' | 'give', options: ChoiceOption[]): PendingChoice => ({ id: 'p', seatId: 'seat-0', verb, options, reason: { kind: 'ability', owner, abilityId: 'kindness' } });

  it('give: who gets the cards', () => {
    expect(describeChoice(state(pick('give', [{ id: 'seat-1', shows: { kind: 'seat', seatId: 'seat-1' }, effects: [] }])), 'seat-0')).toEqual({
      title: 'Kindness', prompt: 'Choose who gets the cards', confirmLabel: 'Give',
    });
  });

  it('pick: a seat, a suit, or one of several things', () => {
    const say = (options: ChoiceOption[]) => describeChoice(state(pick('pick', options)), 'seat-0')?.prompt;
    expect(say([{ id: 'seat-1', shows: { kind: 'seat', seatId: 'seat-1' }, effects: [] }])).toBe('Choose a seat');
    expect(say([{ id: 'heart', shows: { kind: 'suit', suit: 'heart' }, effects: [] }])).toBe('Name a suit');
    expect(say([{ id: 'done', shows: { kind: 'label', text: 'Done' }, effects: [] }, { id: 'seat-1', shows: { kind: 'seat', seatId: 'seat-1' }, effects: [] }])).toBe('Choose one');
  });

  it('labels seats by name, suits by symbol and name, labels by their text; a seat carries its force', () => {
    expect(choiceOptionLabel({ kind: 'seat', seatId: 'seat-1' }, players)).toBe('Seat 1');
    expect(choiceOptionLabel({ kind: 'suit', suit: 'heart' }, players)).toBe('♥ Heart');
    expect(choiceOptionLabel({ kind: 'label', text: 'Discard 2 Hand Cards' }, players)).toBe('Discard 2 Hand Cards');
    const seats = [{ id: 'seat-1', index: 1, kingdom: 'Wu' as const, combinedHp: 3, maxCombinedHp: 3, eliminated: false, generals: null, hand: { zoneId: 'h' }, equipped: { zoneId: 'e' }, judgment: { zoneId: 'j' } }];
    const legal: Action[] = [{ kind: 'ChooseOptionAction', seatId: 'seat-0', choiceId: 'p', optionId: 'seat-1' }, { kind: 'ChooseOptionAction', seatId: 'seat-0', choiceId: 'p', optionId: 'spade' }];
    const options: ChoiceOption[] = [{ id: 'seat-1', shows: { kind: 'seat', seatId: 'seat-1' }, effects: [] }, { id: 'spade', shows: { kind: 'suit', suit: 'spade' }, effects: [] }];
    expect(choiceDialogOptions(options, legal, players, undefined, seats)).toEqual([
      { id: 'seat-1', action: legal[0], label: 'Seat 1', force: 'Wu', generals: null },
      { id: 'spade', action: legal[1], label: '♠ Spade', suit: 'spade' },
    ]);
  });
});

describe('a seat option’s portrait', () => {
  it('carries the seat’s Generals, so the dialog can show them', () => {
    const generals = { main: { generalDefinitionId: 'cao-cao', revealed: true }, deputy: { generalDefinitionId: 'hidden', revealed: false } };
    const seats = [{ id: 'seat-1', index: 1, kingdom: 'Wei' as const, combinedHp: 3, maxCombinedHp: 3, eliminated: false, generals, hand: { zoneId: 'h' }, equipped: { zoneId: 'e' }, judgment: { zoneId: 'j' } }];
    const legal: Action[] = [{ kind: 'ChooseOptionAction', seatId: 'seat-0', choiceId: 'p', optionId: 'seat-1' }];
    const options: ChoiceOption[] = [{ id: 'seat-1', shows: { kind: 'seat', seatId: 'seat-1' }, effects: [] }];
    expect(choiceDialogOptions(options, legal, players, undefined, seats)[0].generals).toEqual(generals);
  });
});

describe('Trident Glaive’s seat pick', () => {
  it('asks to choose a seat, with a Choose button, not a card to discard', () => {
    const glaive: PendingChoice = {
      id: 'trident-glaive-seat-0-3', seatId: 'seat-0', verb: 'pick', options: [{ id: 'seat-2', shows: { kind: 'seat', seatId: 'seat-2' }, effects: [] }],
      reason: { kind: 'ability', owner: { kind: 'equipment', seatId: 'seat-0', cardInstanceId: 'tg' }, abilityId: 'trident-glaive', targetSeatId: 'seat-1' },
    };
    expect(describeChoice(state(glaive), 'seat-0')).toEqual({ title: 'Trident Glaive', prompt: 'Choose a seat', confirmLabel: 'Choose' });
  });
});

describe('Ascertain’s secret look', () => {
  let stageId = 'ascertain-pick-b1-seat-1-0';
  const look = (options: ChoiceOption[]): PendingChoice => ({
    id: stageId, seatId: 'seat-0', verb: 'pick', secret: true, options,
    reason: { kind: 'choice', card: { as: 'ascertain', colour: 'black', physical: [] }, userSeatId: 'seat-0', targetSeatId: 'seat-1' },
  });
  const label = (id: string, text: string): ChoiceOption => ({ id, shows: { kind: 'label', text }, effects: [] });
  const peach = { instanceId: 'b1', definitionId: 'peach', suit: 'heart' as const, rank: 4 };
  const done = label('done', 'Done');

  it('asks what to look at, then says what is shown', () => {
    const titled = (c: PendingChoice) => describeChoice(state(c), 'seat-0');
    expect(titled(look([label('main', 'Main General'), label('hand', 'Hand Cards')]))).toEqual({ title: 'Ascertain', prompt: "Choose which of Seat 1's cards to look at", confirmLabel: 'Choose' });
    expect(titled(look([{ id: 'b1', shows: { kind: 'card', card: peach }, effects: [] }, done]))!.prompt).toBe("These are Seat 1's hand cards");
    expect(titled(look([done]))!.prompt).toBe('Seat 1 has no hand cards');
    expect(titled(look([{ id: 'general', shows: { kind: 'general', generalId: 'cao-cao' }, effects: [] }, done]))!.prompt).toBe("This is Seat 1's hidden General");
  });

  it('is not a look when the secret pick is about the chooser (Imperial Order)', () => {
    const own = look([label('order-reveal-main', 'Reveal Main General, Draw 1'), label('order-lose-hp', 'Lose 1 HP')]);
    const order: PendingChoice = { ...own, reason: { kind: 'choice', card: { as: 'imperial-order', colour: 'black', physical: [] }, userSeatId: 'seat-1', targetSeatId: 'seat-0' } };
    expect(describeChoice(state(order), 'seat-0')).toEqual({ title: 'Imperial Order', prompt: 'Choose one', confirmLabel: 'Choose' });
  });

  it('closes the look stage with Done, and the pick stage with Choose', () => {
    stageId = 'ascertain-look-b1-seat-1-1';
    expect(describeChoice(state(look([done])), 'seat-0')!.confirmLabel).toBe('Done');
    stageId = 'ascertain-pick-b1-seat-1-0';
    expect(describeChoice(state(look([label('main', 'Main General'), label('hand', 'Hand Cards')])), 'seat-0')!.confirmLabel).toBe('Choose');
  });

  it('labels the options, and shows a General by name with its art', () => {
    expect(choiceOptionLabel({ kind: 'general', generalId: 'cao-cao' }, players)).toBe('Cao Cao');
    const options = look([label('main', 'Main General'), label('deputy', 'Deputy General'), label('hand', 'Hand Cards'), { id: 'general', shows: { kind: 'general', generalId: 'cao-cao' }, effects: [] }, done]).options;
    const legal: Action[] = options.map((o) => ({ kind: 'ChooseOptionAction', seatId: 'seat-0', choiceId: 'a', optionId: o.id }));
    const shown = choiceDialogOptions(options, legal, players);
    expect(shown.map((o) => o.label)).toEqual(['Main General', 'Deputy General', 'Hand Cards', 'Cao Cao', 'Done']);
    expect(shown[3].generalId).toBe('cao-cao');
  });
});

describe('Noble Candour’s looks', () => {
  const card = (instanceId: string) => ({ instanceId, definitionId: 'peach', suit: 'heart' as const, rank: 4 });
  const shownCard = (id: string, disabled = false): ChoiceOption => ({ id, shows: { kind: 'card', card: card(id) }, effects: [], ...(disabled ? { disabled: true as const } : {}) });
  const general = (id: string, generalId: string): ChoiceOption => ({ id, shows: { kind: 'general', generalId }, effects: [] });
  const label = (id: string, text: string): ChoiceOption => ({ id, shows: { kind: 'label', text }, effects: [] });
  const done = label('done', 'Done');
  // `ownerSeatId` uses it on `targetSeatId`; seat-0 is the viewer, who chooses.
  const choice = (options: ChoiceOption[], ownerSeatId: string, targetSeatId: string, look = false): PendingChoice => ({
    id: 'nc', seatId: 'seat-0', verb: 'pick', secret: true, options, ...(look ? { look: true as const } : {}),
    reason: { kind: 'ability', owner: { kind: 'general', seatId: ownerSeatId, slot: 'main', skillId: 'kingdomWars:noble-candour' }, abilityId: 'kingdomWars:noble-candour', targetSeatId },
  });
  const said = (c: PendingChoice) => [undefined, makeTranslator(vi, 'vi')].map((tr) => describeChoice(state(c), 'seat-0', tr)!);

  it('the player it is used on is told whose hand it is', () => {
    const [en, vn] = said(choice([shownCard('a1'), done], 'seat-1', 'seat-0', true));
    expect(en).toEqual({ title: 'Noble Candour', prompt: 'Seat 1 shows you their hand', confirmLabel: 'Done' });
    expect(vn).toEqual({ title: 'Thượng nghĩa', prompt: 'Người chơi 1 cho bạn xem bài trên tay', confirmLabel: 'Xong' });
  });

  it('the choice of what to look at', () => {
    const options = [label('look-hand', 'Look at Their Hand'), label('look-generals', 'Look at Their Generals')];
    expect(said(choice(options, 'seat-0', 'seat-1')).map((d) => [d.prompt, d.confirmLabel])).toEqual([['Choose one', 'Choose'], ['Chọn một', 'Chọn']]);
    expect(options.map((o) => choiceOptionLabel(o.shows, players, undefined, undefined, o.id))).toEqual(['Look at Their Hand', 'Look at Their Generals']);
    expect(options.map((o) => choiceOptionLabel(o.shows, players, undefined, makeTranslator(vi, 'vi'), o.id))).toEqual(['Xem bài trên tay', 'Xem Tướng đang úp']);
  });

  it('their hand: whose it is, and that a black card may go, if one can', () => {
    const close = label('decline', 'Done');
    expect(said(choice([shownCard('b1', true), shownCard('b2'), close], 'seat-0', 'seat-1')).map((d) => [d.prompt, d.confirmLabel])).toEqual([
      ["These are Seat 1's hand cards. You may discard a black card", 'Choose'],
      ['Đây là bài trên tay của Người chơi 1. Bạn có thể bỏ một lá đen', 'Chọn'],
    ]);
    expect(said(choice([shownCard('b1', true), close], 'seat-0', 'seat-1')).map((d) => [d.prompt, d.confirmLabel])).toEqual([["These are Seat 1's hand cards", 'Done'], ['Đây là bài trên tay của Người chơi 1', 'Xong']]);
    expect(choiceOptionLabel(close.shows, players, undefined, makeTranslator(vi, 'vi'), 'decline')).toBe('Xong');
  });

  it('their face-down Generals, one or both', () => {
    expect(said(choice([general('main', 'cao-cao'), general('deputy', 'dian-wei'), done], 'seat-0', 'seat-1', true)).map((d) => [d.prompt, d.confirmLabel])).toEqual([
      ["These are Seat 1's hidden Generals", 'Done'], ['Đây là các Tướng úp của Người chơi 1', 'Xong'],
    ]);
    expect(said(choice([general('main', 'cao-cao'), done], 'seat-0', 'seat-1', true))[0].prompt).toBe("This is Seat 1's hidden General");
  });
});

describe('the Peasant reward', () => {
  const reward: PendingChoice = {
    id: 'pr', seatId: 'seat-0', verb: 'pick', reason: { kind: 'peasant-reward' },
    options: [
      { id: 'recover', shows: { kind: 'label', text: 'Recover 1 HP' }, effects: [] },
      { id: 'draw', shows: { kind: 'label', text: 'Draw 2 Cards' }, effects: [] },
    ],
  };

  it('is titled Peasant Reward and asks for a reward', () => {
    expect(describeChoice(state(reward), 'seat-0')).toEqual({ title: 'Peasant Reward', prompt: 'Your fellow Peasant has fallen: choose a reward', confirmLabel: 'Choose' });
  });
});

describe('the Synergistic Partners reward', () => {
  const reward: PendingChoice = {
    id: 'pr', seatId: 'seat-0', verb: 'pick', reason: { kind: 'partner-reward' },
    options: [
      { id: 'recover', shows: { kind: 'label', text: 'Recover 1 HP' }, effects: [], disabled: true },
      { id: 'draw', shows: { kind: 'label', text: 'Draw 2 Cards' }, effects: [] },
    ],
  };
  const pick = (optionId: string): Action => ({ kind: 'ChooseOptionAction', seatId: 'seat-0', choiceId: 'pr', optionId });

  it('is titled Synergistic Partners and asks for a reward', () => {
    expect(describeChoice(state(reward), 'seat-0')).toEqual({ title: 'Synergistic Partners', prompt: 'Your Generals are Synergistic Partners: choose a reward', confirmLabel: 'Choose' });
  });

  it('shows a disabled option that has no legal action, next to the enabled one', () => {
    const shown = choiceDialogOptions(reward.options, [pick('draw')], players);
    expect(shown.map((o) => [o.id, o.label, o.disabled ?? false])).toEqual([['recover', 'Recover 1 HP', true], ['draw', 'Draw 2 Cards', false]]);
  });
});

describe('a formation call’s question', () => {
  const asked = (ids: readonly string[]): PendingChoice => {
    const texts: Record<string, string> = { 'join-main': 'Reveal Main General', 'join-deputy': 'Reveal Deputy General', decline: 'Refuse' };
    return {
      id: 'formation-call/seat-0/seat-1/4', seatId: 'seat-1', verb: 'pick', secret: true,
      reason: { kind: 'ability', owner: { kind: 'general', seatId: 'seat-0', slot: 'main', skillId: 't-wing' }, abilityId: 't-wing', targetSeatId: 'seat-1' },
      options: ids.map((id) => ({ id, shows: { kind: 'label', text: texts[id] }, effects: [] })),
    };
  };
  const table = (choice: PendingChoice): GameState => ({ ...state(choice), players: [{ ...players[0], name: 'Seat 0' }, players[1]] });

  it.each([[['join-main', 'join-deputy', 'decline']], [['decline']]])('names who calls, with %j on offer', (ids) => {
    expect(describeChoice(table(asked(ids)), 'seat-1')).toEqual({ title: 'Formation Call', prompt: 'Seat 0 calls on you to reveal a General and join their formation', confirmLabel: 'Choose' });
  });

  it('is nobody else’s to read', () => {
    expect(describeChoice(table(asked(['decline'])), 'seat-0')).toBeNull();
  });

  it('words its options in both languages', () => {
    const labels = (tr?: Translator) => asked(['join-main', 'join-deputy', 'decline']).options.map((o) => choiceOptionLabel(o.shows, players, undefined, tr, o.id));
    expect(labels()).toEqual(['Reveal Main General', 'Reveal Deputy General', 'Refuse']);
    expect(labels(makeTranslator(vi))).toEqual(['Lật Chủ tướng', 'Lật Phó tướng', 'Từ chối']);
  });
});
