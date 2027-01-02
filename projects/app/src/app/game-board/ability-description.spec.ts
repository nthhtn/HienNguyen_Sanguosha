import { Action, CardInstance, GameState, PendingChoice, PendingSelection } from 'engine';
import { buildContentRegistry } from 'content';
import { englishTranslator, makeTranslator } from '../i18n/translator';
import { vi } from '../i18n/vi';
import { describeArrangement, describeAsk, describeSelection } from './ability-description';

const axe: CardInstance = { instanceId: 'ax', definitionId: 'axe', suit: 'diamond', rank: 5 };
const peach: CardInstance = { instanceId: 'p1', definitionId: 'peach', suit: 'heart', rank: 3 };
const sha: CardInstance = { instanceId: 's2', definitionId: 'sha', suit: 'spade', rank: 7 };
const owner = { kind: 'equipment' as const, seatId: 'seat-0', cardInstanceId: 'ax' };

function state(o: { pendingChoice?: PendingChoice; pendingSelection?: PendingSelection } = {}): GameState {
  return {
    seats: [], log: [], pendingResponse: null, result: null, generalSelection: null, phase: 'Play',
    players: [
      { id: 'p0', seatId: 'seat-0', kind: 'human', name: 'Hing' },
      { id: 'p1', seatId: 'seat-1', kind: 'bot', name: 'Seat 1' },
      { id: 'p2', seatId: 'seat-2', kind: 'bot', name: 'Seat 2' },
    ],
    zones: [
      { id: 'seat-0:hand', kind: 'hand', ownerSeatId: 'seat-0', cards: [peach, sha] },
      { id: 'seat-0:equip', kind: 'equip', ownerSeatId: 'seat-0', cards: [axe] },
    ],
    turn: { turnNumber: 1, ownerSeatId: 'seat-0', extraTurnStack: [] }, rng: { seed: 1, counter: 0 },
    ...o,
  };
}
const ask = (abilityId: string, targetSeatId?: string): PendingChoice => ({
  id: 'ask', seatId: 'seat-0', verb: 'use',
  reason: { kind: 'ability', owner, abilityId, ...(targetSeatId ? { targetSeatId } : {}) },
  options: [{ id: 'use', shows: { kind: 'use' }, effects: [] }, { id: 'decline', shows: { kind: 'decline' }, effects: [] }],
});
const asked: Action[] = ['use', 'decline'].map((optionId) => ({ kind: 'ChooseOptionAction', seatId: 'seat-0', choiceId: 'ask', optionId }));

describe('describeAsk', () => {
  it("Eagle's Flight: the ask shows both Compete cards, and what an earlier change made of the other", () => {
    const eagle = { kind: 'general' as const, seatId: 'seat-0', slot: 'main' as const, skillId: 'kingdomWars:eagles-flight' };
    const competing = { kind: 'general' as const, seatId: 'seat-1', slot: 'main' as const, skillId: 'heavens-justice' };
    const at = (ranks?: { user: number; target: number }): GameState => {
      const next = { kind: 'SkillStepEffect' as const, owner: competing, step: 'compete-shown', data: { target: 'seat-0', userCard: 'p1', targetCard: 's2', asked: ['seat-0'], ...(ranks ? { ranks } : {}) } };
      const choice = ask('kingdomWars:eagles-flight', 'seat-1');
      const s = state({ pendingChoice: { ...choice, reason: { kind: 'ability', owner: eagle, abilityId: eagle.skillId, targetSeatId: 'seat-1' }, options: choice.options.map((o) => (o.id === 'decline' ? { ...o, effects: [next] } : o)) } });
      return { ...s, log: [{ kind: 'CardShownEvent', seatId: 'seat-1', card: peach }, { kind: 'CardShownEvent', seatId: 'seat-0', card: sha }] };
    };
    expect(describeAsk(at(), 'seat-0', asked)).toMatchObject({ title: "Eagle's Flight", hint: "Your card: 7 ♠. Seat 1's card: 3 ♥. Raise or lower the number of your card by 3" });
    expect(describeAsk(at({ user: 6, target: 7 }), 'seat-0', asked)).toMatchObject({ hint: "Your card: 7 ♠. Seat 1's card: 6 ♥. Raise or lower the number of your card by 3" });
    expect(describeAsk(at(), 'seat-0', asked, makeTranslator(vi, 'vi'))).toMatchObject({ title: 'Ưng dương', hint: 'Lá của bạn: 7 ♠. Lá của Người chơi 1: 3 ♥. Tăng hoặc giảm 3 số của lá bài của bạn' });
  });

  it('Dragon Phoenix: the ask names the target, and its target picks with the usual words', () => {
    const phoenix = 'dragon-phoenix';
    expect(describeAsk(state({ pendingChoice: ask(phoenix, 'seat-1') }), 'seat-0', asked)).toMatchObject({ title: 'Dragon Phoenix', hint: 'Make Seat 1 discard a card?' });
    expect(describeAsk(state({ pendingChoice: ask(phoenix, 'seat-1') }), 'seat-0', asked, makeTranslator(vi, 'vi'))).toMatchObject({ title: 'Phi Long Đoạt Phượng', hint: 'Bắt Người chơi 1 bỏ một lá bài?' });
    const pendingSelection: PendingSelection = {
      id: 'pick', seatId: 'seat-0', reason: { kind: 'ability', owner: { ...owner, seatId: 'seat-1' }, abilityId: phoenix }, of: 'cards', eligibleIds: ['p1', 's2'], min: 1, max: 1, then: { kind: 'discard' },
    };
    const template: Action = { kind: 'SelectAction', seatId: 'seat-0', selectionId: 'pick', ids: [] };
    expect(describeSelection(state({ pendingSelection }), 'seat-0', [template])).toMatchObject({ title: 'Dragon Phoenix', prompt: 'Choose 1 card to discard', confirmLabel: 'Discard', cancel: null });
  });

  it('an ask about a card names the card and its target, the viewer too; with a hidden General it says what using it does', () => {
    const cardAsk = (target: string, reveals?: 'main'): PendingChoice => ({
      id: 'ask', seatId: 'seat-0', verb: 'use',
      reason: { kind: 'ability', owner: { kind: 'general', seatId: 'seat-0', slot: 'main', skillId: 'kingdomWars:thousand-illusions' }, abilityId: 'kingdomWars:thousand-illusions', targetSeatId: target, cardId: 'sha' },
      options: [{ id: 'use', shows: { kind: 'use', ...(reveals ? { reveals } : {}) }, effects: [] }, { id: 'decline', shows: { kind: 'decline' }, effects: [] }],
    });
    const seats: GameState['seats'] = [{
      id: 'seat-0', index: 0, kingdom: 'Qun', combinedHp: 3, maxCombinedHp: 3, eliminated: false,
      generals: { main: { generalDefinitionId: 'kingdomWars:yu-ji', revealed: false }, deputy: { generalDefinitionId: 'zhang-fei', revealed: false } },
      hand: { zoneId: 'seat-0:hand' }, equipped: { zoneId: 'seat-0:equip' }, judgment: { zoneId: 'seat-0:judgment' },
    }];
    const said = (choice: PendingChoice) => describeAsk({ ...state({ pendingChoice: choice }), seats }, 'seat-0', asked);
    expect(said(cardAsk('seat-1'))).toMatchObject({ prompt: 'Discard an Illusion to cancel Slash on Seat 1?', hint: null });
    expect(said(cardAsk('seat-0'))).toMatchObject({ prompt: 'Discard an Illusion to cancel Slash on Hing?' });
    expect(said(cardAsk('seat-1', 'main'))).toMatchObject({ prompt: expect.stringContaining('Yu Ji'), hint: 'Discard an Illusion to cancel Slash on Seat 1?' });
  });

  it('names the ability and its target, says what it does, and shows the worn card', () => {
    expect(describeAsk(state({ pendingChoice: ask('axe', 'seat-1') }), 'seat-0', asked)).toEqual({
      title: 'Axe',
      prompt: 'Use Axe on Seat 1?',
      hint: 'Discard 2 cards to make your Slash hit Seat 1',
      card: axe,
      generalId: null,
      useLabel: 'Use',
      use: asked[0],
      decline: asked[1],
    });
  });

  it('a hidden General’s skill: shows the General and asks to reveal it', () => {
    const general = { kind: 'general' as const, seatId: 'seat-0', slot: 'main' as const, skillId: 'fighting-saint' };
    const revealAsk: PendingChoice = {
      id: 'ask', seatId: 'seat-0', verb: 'use',
      reason: { kind: 'ability', owner: general, abilityId: 'fighting-saint' },
      options: [{ id: 'use', shows: { kind: 'use', reveals: 'main' }, effects: [] }, { id: 'decline', shows: { kind: 'decline' }, effects: [] }],
    };
    const seated = state({ pendingChoice: revealAsk });
    seated.seats = [{
      id: 'seat-0', index: 0, kingdom: 'Shu', combinedHp: 4, maxCombinedHp: 4, eliminated: false,
      generals: { main: { generalDefinitionId: 'guan-yu', revealed: false }, deputy: { generalDefinitionId: 'zhang-fei', revealed: true } },
      hand: { zoneId: 'seat-0:hand' }, equipped: { zoneId: 'seat-0:equip' }, judgment: { zoneId: 'seat-0:judgment' },
    }];
    expect(describeAsk(seated, 'seat-0', asked)).toMatchObject({
      title: 'Fighting Saint',
      prompt: 'Reveal Guan Yu to use Fighting Saint?',
      useLabel: 'Reveal and Use',
      generalId: 'guan-yu',
      card: null,
    });
  });

  it('a skill strengthened by a banner says what it does now', () => {
    const registry = buildContentRegistry();
    registry.generals.set('t-lord', { id: 't-lord', kingdom: 'Shu', maxHp: 4, skills: [{ id: 't-banner', compulsory: true, modifiers: { strengthensKingdom: true } }] });
    const seated = state({
      pendingChoice: { ...ask('iron-cavalry', 'seat-1'), reason: { kind: 'ability', owner: { kind: 'general', seatId: 'seat-0', slot: 'main', skillId: 'iron-cavalry' }, abilityId: 'iron-cavalry', targetSeatId: 'seat-1' } },
    });
    seated.seats = ['kingdomWars:ma-chao', 'kingdomWars:cao-ren', 't-lord'].map((id, index) => ({
      id: `seat-${index}`, index, kingdom: index === 1 ? 'Wei' : 'Shu', combinedHp: 4, maxCombinedHp: 4, eliminated: false,
      generals: { main: { generalDefinitionId: id, revealed: true } },
      hand: { zoneId: `seat-${index}:hand` }, equipped: { zoneId: `seat-${index}:equip` }, judgment: { zoneId: `seat-${index}:judgment` },
    }));
    const hint = (s: GameState) => describeAsk(s, 'seat-0', asked, englishTranslator, registry)?.hint;
    expect(hint(seated)).toBe("Judge: unless it is a spade, Seat 1 can't play a Dodge against this Slash");
    seated.seats[2].eliminated = true;
    expect(hint(seated)).toBe("Judge: on red, Seat 1 can't play a Dodge against this Slash");
  });

  it('leaves out a target that is the viewer', () => {
    expect(describeAsk(state({ pendingChoice: ask('eight-trigrams', 'seat-0') }), 'seat-0', asked)).toMatchObject({ prompt: 'Use Eight Trigrams?' });
  });

  it('is null for another seat’s ask, or for a choice that isn’t an ask', () => {
    expect(describeAsk(state({ pendingChoice: ask('axe') }), 'seat-1', asked)).toBeNull();
    expect(describeAsk(state({ pendingChoice: { ...ask('axe'), verb: 'discard', reason: { kind: 'choice', card: { as: 'break', colour: 'black', physical: [] }, userSeatId: 'seat-0' } } }), 'seat-0', asked)).toBeNull();
  });
});

describe('describeSelection', () => {
  const template: Action = { kind: 'SelectAction', seatId: 'seat-0', selectionId: 's1', ids: [] };
  const cancel: Action = { kind: 'CancelSelectionAction', seatId: 'seat-0', selectionId: 's1' };
  const selection = (abilityId: string, over: Partial<PendingSelection>): PendingSelection => ({
    id: 's1', seatId: 'seat-0', reason: { kind: 'ability', owner, abilityId }, of: 'cards', eligibleIds: [], min: 2, max: 2, then: { kind: 'discard' }, ...over,
  });
  const describe2 = (sel: PendingSelection, legal: Action[] = [template, cancel]) => describeSelection(state({ pendingSelection: sel }), 'seat-0', legal);

  it("a skill's selection uses the skill's words", () => {
    const owner = { kind: 'general' as const, seatId: 'seat-0', slot: 'main' as const, skillId: 'bestowed-rouse' };
    const sel: PendingSelection = {
      id: 'sel', seatId: 'seat-0', reason: { kind: 'ability', owner, abilityId: 'bestowed-rouse' }, of: 'cards', eligibleIds: [], min: 1, max: 2,
      then: { kind: 'give', toSeatIds: ['seat-1'] }, onCancel: [],
    };
    expect(describe2(sel)).toMatchObject({ title: 'Bestowed Rouse', prompt: 'Choose drawn cards to give away', confirmLabel: 'Give', cancelLabel: 'Keep the Rest' });
  });

  it('Amass: the discard window is titled with the card, not the generic Choose', () => {
    const sel = selection('amass', { reason: { kind: 'card-effect', card: { as: 'amass', colour: 'black', physical: [] }, userSeatId: 'seat-0' } });
    expect(describe2(sel)!.title).toBe('Amass');
  });

  it('passes on the picks the engine refuses', () => {
    const barred = [{ colour: 'red' as const, ids: ['p1'], freedBy: ['s2'] }];
    expect(describe2(selection('serpent-spear', { eligibleIds: ['p1', 's2'], barred }))!.barred).toEqual(barred);
  });

  it('Axe: choose 2 cards to discard, shown face up, with Cancel', () => {
    expect(describe2(selection('axe', { eligibleIds: ['p1', 's2'] }))).toEqual({
      title: 'Axe', prompt: 'Choose 2 cards to discard', confirmLabel: 'Discard', cancelLabel: 'Cancel', min: 2, max: 2,
      items: [{ id: 'p1', card: peach, label: 'Peach (3 ♥)' }, { id: 's2', card: sha, label: 'Slash (7 ♠)' }],
      template, cancel,
    });
  });

  it('Serpent Spear: 2 hand cards to use as Slash', () => {
    const sel = selection('serpent-spear', { eligibleIds: ['p1', 's2'], then: { kind: 'use-card', as: 'sha', targets: [], counted: true } });
    expect(describe2(sel)).toMatchObject({ title: 'Serpent Spear', prompt: 'Choose 2 hand cards to use as Slash', confirmLabel: 'Use' });
  });

  it('Green Dragon Blade: a Slash to play at its target', () => {
    const sel = selection('green-dragon-blade', { eligibleIds: ['s2'], min: 1, max: 1, then: { kind: 'use-card', targets: [{ kind: 'seat', seatId: 'seat-1' }], counted: false, free: true } });
    expect(describe2(sel)).toMatchObject({ prompt: 'Choose a Slash to play at Seat 1', confirmLabel: 'Use' });
  });

  it('Alliance: its discard selection (step swap) says what to discard; another skill’s swap does not', () => {
    const alliance = { kind: 'general' as const, seatId: 'seat-0', slot: 'main' as const, skillId: 'alliance' };
    const make = (skillId: string, abilityId: string) => selection(abilityId, { reason: { kind: 'ability', owner: { ...alliance, skillId }, abilityId }, eligibleIds: ['s2'], min: 1, max: 1, then: { kind: 'skill-step', step: { kind: 'SkillStepEffect', owner: { ...alliance, skillId }, step: 'swap', data: {} } } });
    expect(describe2(make('alliance', 'alliance'), [template])).toMatchObject({ prompt: 'Choose cards to discard for Alliance', confirmLabel: 'Discard' });
    expect(describe2(make('other-skill', 'other-skill'), [template])!.prompt).not.toBe('Choose cards to discard for Alliance');
  });

  it('competing: both seats are asked for a hand card to compete with', () => {
    const general = { kind: 'general' as const, seatId: 'seat-0', slot: 'main' as const, skillId: 'rouse-the-tiger' };
    for (const step of ['compete-user', 'compete-target']) {
      const sel = selection('rouse-the-tiger', { reason: { kind: 'ability', owner: general, abilityId: 'rouse-the-tiger', targetSeatId: 'seat-1' }, eligibleIds: ['s2'], min: 1, max: 1, then: { kind: 'skill-step', step: { kind: 'SkillStepEffect', owner: general, step, data: {} } } });
      expect(describe2(sel, [template])).toMatchObject({ title: 'Rouse the Tiger', prompt: 'Choose a hand card to compete with', confirmLabel: 'Compete' });
    }
  });

  it('Blaze: the target shows a card; the user may discard a match', () => {
    const blaze = { as: 'blaze', colour: 'red' as const, physical: [] };
    const step = (name: string) => ({ kind: 'CardStepEffect' as const, step: name, card: blaze, userSeatId: 'seat-1', target: { kind: 'seat' as const, seatId: 'seat-0' } });
    const reason = { kind: 'choice' as const, card: blaze, userSeatId: 'seat-1', targetSeatId: 'seat-0' };
    const shown = selection('x', { reason, eligibleIds: ['s2'], min: 1, max: 1, then: { kind: 'card-step', step: step('blaze-shown') } });
    expect(describe2(shown, [template])).toMatchObject({ title: 'Blaze', prompt: 'Choose a hand card to show', confirmLabel: 'Show' });
    const hit = selection('x', { reason, eligibleIds: ['s2'], min: 1, max: 1, then: { kind: 'card-step', step: step('blaze-hit') } });
    expect(describe2(hit)).toMatchObject({ title: 'Blaze', prompt: 'Discard a card of the same suit to deal 1 damage', confirmLabel: 'Discard', cancelLabel: 'Cancel' });
  });

  it('a seat item carries the seat’s Generals and force, for the portrait', () => {
    const generals = { main: { generalDefinitionId: 'cao-cao', revealed: true }, deputy: { generalDefinitionId: 'hidden', revealed: false } };
    const withSeat = { ...state({ pendingSelection: selection('x', { of: 'seats', eligibleIds: ['seat-1'], min: 1, max: 1 }) }), seats: [{ id: 'seat-1', kingdom: 'Wei', generals }] } as unknown as GameState;
    const item = describeSelection(withSeat, 'seat-0', [template])!.items[0];
    expect(item.generals).toEqual(generals);
    expect(item.force).toBe('Wei');
    expect(describe2(selection('x', { eligibleIds: ['s2'] }), [template])!.items[0].generals).toBeUndefined();
  });

  it('the Fire skills’ own selections', () => {
    const general = (skillId: string) => ({ kind: 'general' as const, seatId: 'seat-0', slot: 'main' as const, skillId });
    const sel = (skillId: string, of: 'cards' | 'seats') => selection(skillId, { reason: { kind: 'ability', owner: general(skillId), abilityId: skillId }, of, eligibleIds: [], min: 1, max: 1, then: { kind: 'skill-step', step: { kind: 'SkillStepEffect', owner: general(skillId), step: 'chosen', data: {} } } });
    expect(describe2(sel('shackle', 'cards'))).toMatchObject({ prompt: 'Choose a club to discard, then draw 1', confirmLabel: 'Recast' });
    expect(describe2(sel('assault', 'cards'))).toMatchObject({ prompt: 'Choose a Weapon to discard, or none to lose 1 HP', confirmLabel: 'Confirm' });
    expect(describe2(sel('rouse-the-tiger', 'seats'))).toMatchObject({ prompt: 'Choose a seat with more HP to compete with', confirmLabel: 'Choose' });
    expect(describe2(sel('heavens-justice', 'seats'))).toMatchObject({ prompt: 'Choose a seat to compete with', confirmLabel: 'Choose' });
  });

  it('Guardian Aid: what each of its picks is for, in both languages', () => {
    const owner = { kind: 'general' as const, seatId: 'seat-0', slot: 'main' as const, skillId: 'kingdomWars:guardian-aid' };
    const pick = (step: string, tr?: ReturnType<typeof makeTranslator>) =>
      describeSelection(
        state({ pendingSelection: { id: 'g', seatId: 'seat-0', reason: { kind: 'ability', owner, abilityId: owner.skillId }, of: 'cards', eligibleIds: [], min: 1, max: 1, then: { kind: 'skill-step', step: { kind: 'SkillStepEffect', owner, step } } } }),
        'seat-0', [{ kind: 'SelectAction', seatId: 'seat-0', selectionId: 'g', ids: [] }], tr
      );
    const steps = ['receiver', 'place', 'discard', 'discard-own'];
    expect(steps.map((s) => pick(s)!.prompt)).toEqual(['Choose an Equipment card', 'Choose who receives it', 'Choose whose card to discard', 'Choose a card to discard']);
    expect(steps.map((s) => pick(s, makeTranslator(vi, 'vi'))!.prompt)).toEqual(['Chọn một lá Trang bị', 'Chọn người nhận trang bị', 'Chọn người bị bỏ bài', 'Chọn một lá bài để bỏ']);
  });

  it('has no Cancel when the engine offers none, and is null for another seat', () => {
    expect(describe2(selection('axe', { eligibleIds: ['p1', 's2'] }), [template])?.cancel).toBeNull();
    expect(describeSelection(state({ pendingSelection: selection('axe', {}) }), 'seat-1', [])).toBeNull();
  });

  it('prompts for giving cards and for replacing a judgment', () => {
    const general = { kind: 'general' as const, seatId: 'seat-0', slot: 'main' as const, skillId: 'kindness' };
    const base: PendingSelection = { id: 'g', seatId: 'seat-0', reason: { kind: 'ability', owner: general, abilityId: 'kindness' }, of: 'cards', eligibleIds: ['p1'], min: 1, max: 2, then: { kind: 'give', toSeatIds: ['seat-1'] } };
    const template: Action[] = [{ kind: 'SelectAction', seatId: 'seat-0', selectionId: 'g', ids: [] }];
    expect(describeSelection(state({ pendingSelection: base }), 'seat-0', template)).toMatchObject({ title: 'Kindness', prompt: 'Choose cards to give', confirmLabel: 'Give' });
    const judgment = { seatId: 'seat-1', reader: { kind: 'card' as const, card: { as: 'capture', colour: 'red' as const, physical: [] } }, card: sha };
    const replace: PendingSelection = { ...base, reason: { ...base.reason, abilityId: 'devil' } as PendingSelection['reason'], then: { kind: 'replace-judgment', judgment, owner: general, abilityId: 'devil' } };
    expect(describeSelection(state({ pendingSelection: replace }), 'seat-0', template)).toMatchObject({ title: 'Devil', prompt: 'Choose a hand card to replace the judgment', confirmLabel: 'Replace' });
  });
});

describe('describeArrangement', () => {
  const owner = { kind: 'general' as const, seatId: 'seat-0', slot: 'main' as const, skillId: 'astrology' };
  const template: Action = { kind: 'ArrangeCardsAction', seatId: 'seat-0', arrangementId: 'arr', top: [], bottom: [] };
  it('names the skill and shows the cards being arranged, in order', () => {
    const s = state();
    s.zones = [...s.zones, { id: 'drawPile', kind: 'drawPile', cards: [sha, peach] }];
    s.pendingArrangement = { id: 'arr', seatId: 'seat-0', reason: { kind: 'ability', owner, abilityId: 'astrology' }, cardInstanceIds: ['s2', 'p1'] };
    expect(describeArrangement(s, 'seat-0', [template])).toEqual({
      title: 'Astrology',
      prompt: 'Put each card on top of the draw pile or at the bottom. Left to right is the order they go in.',
      cards: [sha, peach],
      template,
    });
    expect(describeArrangement(s, 'seat-1', [])).toBeNull();
  });

  it('says how many cards to take, and with nothing left over says no more', () => {
    const s = state();
    const taking: Action = { ...template, taken: [] };
    s.zones = [...s.zones, { id: 'drawPile', kind: 'drawPile', cards: [sha, peach] }];
    const reason = { kind: 'ability' as const, owner: { ...owner, skillId: 'kingdomWars:quiet-respect' }, abilityId: 'kingdomWars:quiet-respect' };
    s.pendingArrangement = { id: 'arr', seatId: 'seat-0', reason, cardInstanceIds: ['s2', 'p1'], take: 1 };
    expect(describeArrangement(s, 'seat-0', [taking])).toEqual({
      title: 'Quiet Respect', prompt: 'Take 1 card. The others go to the bottom of the draw pile.', cards: [sha, peach], template: taking, take: 1,
    });
    s.pendingArrangement = { ...s.pendingArrangement, take: 2 };
    expect(describeArrangement(s, 'seat-0', [taking])!.prompt).toBe('Take 2 cards.');
  });
});

it('an ask of a removed General’s skill still shows that General', () => {
  const pendingChoice: PendingChoice = {
    id: 'ask', seatId: 'seat-0', verb: 'use',
    reason: { kind: 'ability', owner: { kind: 'general', seatId: 'seat-0', slot: 'deputy', skillId: 'x' }, abilityId: 'x' },
    options: [{ id: 'use', shows: { kind: 'use' }, effects: [] }, { id: 'decline', shows: { kind: 'decline' }, effects: [] }],
  };
  const seats: GameState['seats'] = [{
    id: 'seat-0', index: 0, kingdom: 'Wei', combinedHp: 3, maxCombinedHp: 3, eliminated: false,
    generals: { main: { generalDefinitionId: 'guan-yu', revealed: true }, deputy: { generalDefinitionId: 'kingdomWars:soldier-wei-male', revealed: true, removed: 'kingdomWars:zhang-liao' } },
    hand: { zoneId: 'seat-0:hand' }, equipped: { zoneId: 'seat-0:equip' }, judgment: { zoneId: 'seat-0:judgment' },
  }];
  expect(describeAsk({ ...state({ pendingChoice }), seats }, 'seat-0', asked)).toMatchObject({ generalId: 'kingdomWars:zhang-liao' });
});

it.each([
  ['en', englishTranslator, 'Bold Resolve', 'Take back Slash?'],
  ['vi', makeTranslator(vi, 'vi'), 'Dũng quyết', 'Lấy lại Sát?'],
] as const)('an ask of a skill the player holds names no General, and asks about the card (%s)', (_locale, tr, title, prompt) => {
  const pendingChoice: PendingChoice = {
    id: 'ask', seatId: 'seat-0', verb: 'use',
    reason: { kind: 'ability', owner: { kind: 'general', seatId: 'seat-0', slot: 'main', skillId: 'kingdomWars:bold-resolve' }, abilityId: 'kingdomWars:bold-resolve', targetSeatId: 'seat-0', cardId: 'sha' },
    options: [{ id: 'use', shows: { kind: 'use' }, effects: [] }, { id: 'decline', shows: { kind: 'decline' }, effects: [] }],
  };
  const seats: GameState['seats'] = [{
    id: 'seat-0', index: 0, kingdom: 'Wei', combinedHp: 3, maxCombinedHp: 3, eliminated: false,
    generals: { main: { generalDefinitionId: 'guan-yu', revealed: false }, deputy: { generalDefinitionId: 'zhang-fei', revealed: false } },
    gainedSkills: [{ slot: 'main', skillId: 'kingdomWars:bold-resolve', ofPlayer: true }],
    hand: { zoneId: 'seat-0:hand' }, equipped: { zoneId: 'seat-0:equip' }, judgment: { zoneId: 'seat-0:judgment' },
  }];
  expect(describeAsk({ ...state({ pendingChoice }), seats }, 'seat-0', asked, tr)).toMatchObject({ generalId: null, title, prompt, hint: null });
});
