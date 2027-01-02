import { generalDisplayData } from 'content';
import { englishTranslator } from '../i18n/translator';
import { abilityDisplayName } from '../labels';
import { judgmentDescription, keepsChainPopupOpen } from './judgment-description';
import { card, cardReader, publicOf, registry, seven, skillDescription, skillReader, table, view, xiahouOwner } from './judgment-description.testing';

const describeIt = (state: ReturnType<typeof table>) => judgmentDescription(publicOf(state), registry, englishTranslator);

describe('judgmentDescription', () => {
  it('is null without a judgment view', () => {
    expect(describeIt(table(undefined))).toBeNull();
  });

  it('a skill judgment names the General, the skill and the owner’s force', () => {
    const state = table(view(skillReader(), 'seat-0', card('j', 'club', 5), { data: { sourceSeatId: 'seat-1' } }));
    expect(describeIt(state)).toMatchObject({
      force: 'Wei',
      judgedSeatName: 'Hing',
      // Unyielding's verdict is read from the damage source, the seat the cost lands on.
      affectedSeatName: 'Bo',
      card: card('j', 'club', 5),
      settled: true,
      source: { kind: 'skill', generalId: 'xiahou-dun', generalName: 'Xiahou Dun', abilityName: abilityDisplayName('unyielding') },
    });
    const source = describeIt(state)!.source;
    expect(source.kind === 'skill' && source.skillText).toBeTruthy();
  });

  it('a skill strengthened by a banner shows its stronger text, rule and outcome', () => {
    const owner = { kind: 'general' as const, seatId: 'seat-1', slot: 'main' as const, skillId: 'iron-cavalry' };
    const withBanner = {
      ...registry,
      generals: new Map([...registry.generals, ['kingdomWars:cao-hong', { id: 'kingdomWars:cao-hong', kingdom: 'Shu' as const, maxHp: 4, skills: [{ id: 't-banner', compulsory: true, modifiers: { strengthensKingdom: true as const } }] }]]),
    };
    const base = table(view(skillReader(owner), 'seat-1', card('j', 'club', 5)));
    const state = {
      ...base,
      seats: base.seats.map((s) => ({ ...s, kingdom: 'Shu' as const, generals: { ...s.generals!, main: { generalDefinitionId: s.id === 'seat-1' ? 'ma-chao' : 'kingdomWars:cao-hong', revealed: true } } })),
    };
    const said = (r: typeof registry) => {
      const d = judgmentDescription(publicOf(state), r, englishTranslator)!;
      return { rule: d.rule, outcome: d.outcome, text: d.source.kind === 'skill' ? d.source.skillText : null };
    };
    expect(said(withBanner)).toEqual({
      rule: 'Anything but a spade means the Sha cannot be dodged.',
      outcome: 'The Slash cannot be dodged',
      text: 'When your Sha targets a player, you may judge. If the result is not a spade, they cannot use Shan against this Sha.',
    });
    const plain = said(registry);
    expect(plain).toMatchObject({ rule: 'A red card means the Sha cannot be dodged.', outcome: 'The Slash can still be dodged' });
    expect(plain.text).toMatch(/red/);
  });

  it('finds the text of a skill whose printed name is not the skill’s own (Ma Chao in Kingdom Wars)', () => {
    const owner = { kind: 'general' as const, seatId: 'seat-1', slot: 'main' as const, skillId: 'iron-cavalry' };
    const base = table(view(skillReader(owner), 'seat-1', card('j', 'club', 5)));
    const state = { ...base, seats: base.seats.map((s) => (s.id === 'seat-1' ? { ...s, generals: { ...s.generals!, main: { generalDefinitionId: 'kingdomWars:ma-chao', revealed: true } } } : s)) };
    const source = describeIt(state)!.source;
    expect(source.kind === 'skill' && source.skillText).toBe(generalDisplayData('kingdomWars:ma-chao')!.skills.find((s) => s.id === 'iron-cavalry')!.text);
  });

  it('a card judgment names the card and the judged seat, in the judged seat’s force', () => {
    const description = describeIt(table(view(cardReader('lightning'), 'seat-1', card('j', 'spade', 5))));
    expect(description).toMatchObject({ force: 'Shu', judgedSeatName: 'Bo', affectedSeatName: 'Bo', source: { kind: 'card', cardName: 'Lightning', seatName: 'Bo' } });
  });

  it('a seat that has shown no General is the neutral force', () => {
    const description = describeIt(table(view(cardReader('lightning'), 'seat-1', card('j', 'spade', 5)), { hidden: true }));
    expect(description?.force).toBe('none');
  });

  it('lists each replacement as a line naming its owner, the skill and both faces', () => {
    const changes = [
      { owner: xiahouOwner, abilityId: 'unyielding', card: card('r1', 'heart', 7), replaced: card('j', 'club', 5) },
      { owner: xiahouOwner, abilityId: 'unyielding', card: card('r2', 'spade', 13), replaced: card('r1', 'heart', 7) },
    ];
    const description = describeIt(table(view(skillReader(), 'seat-0', card('r2', 'spade', 13), { changes, data: { sourceSeatId: 'seat-1' } })));
    expect(description!.changes).toEqual([
      { text: `Hing's ${abilityDisplayName('unyielding')} replaced 5 ♣ with 7 ♥`, card: card('r1', 'heart', 7) },
      { text: `Hing's ${abilityDisplayName('unyielding')} replaced 7 ♥ with K ♠`, card: card('r2', 'spade', 13) },
    ]);
  });

  it('settled: the consequence from the real game state, and no waiting line', () => {
    const description = describeIt(table(view(skillReader(), 'seat-0', card('j', 'club', 5), { data: { sourceSeatId: 'seat-1' } })));
    expect(description).toMatchObject({ outcome: 'Bo discards 2 cards or takes 1 damage', waiting: null });
    const short = describeIt(table(view(skillReader(), 'seat-0', card('j', 'club', 5), { data: { sourceSeatId: 'seat-1' } }), { handOfSeat1: 1 }));
    expect(short?.outcome).toBe('Bo takes 1 damage');
  });

  it('a Lightning that strikes names the judged seat', () => {
    expect(describeIt(table(view(cardReader('lightning'), 'seat-1', card('j', 'spade', 5))))?.outcome).toBe('Bo takes 3 thunder damage');
  });

  it('unsettled: no consequence, and the waiting line never says who is deciding (that would show who holds a skill)', () => {
    const unsettled = view(skillReader(), 'seat-0', card('j', 'club', 5), { settled: false, data: { sourceSeatId: 'seat-1' } });
    const deciding = describeIt(table(unsettled, { pending: { pendingChoice: { id: 'c', seatId: 'seat-1', options: [] } as never } }));
    expect(deciding).toMatchObject({ settled: false, outcome: null, waiting: 'Waiting for the judgment to be resolved' });
    expect(describeIt(table(unsettled))?.waiting).toBe('Waiting for the judgment to be resolved');
  });

  it('a reader without an outcome entry has no consequence, and does not throw', () => {
    const description = describeIt(table(view(cardReader('sha'), 'seat-0', card('j', 'club', 5))));
    expect(description).toMatchObject({ settled: true, outcome: null, waiting: null });
  });

  describe('what the popup plays', () => {
    const lightning = (suit: 'spade' | 'heart', rank = 5, over: object = {}) => describeIt(table(view(cardReader('lightning'), 'seat-1', card('j', suit, rank), over)));

    it('carries the verdict, the effect and the rule line from content', () => {
      expect(lightning('spade')).toMatchObject({ verdict: 'bad', effect: { kind: 'damage', amount: 3, subject: 'seat' } });
      expect(lightning('spade')?.rule).toContain('A spade from 2 to 9 deals 3 thunder damage');
      expect(lightning('heart')).toMatchObject({ verdict: 'good', effect: { kind: 'pass-on' } });
    });

    it('is neutral with no stamp to draw when neither reading means anything', () => {
      const duel = describeIt(table(view(skillReader({ kind: 'general', seatId: 'seat-0', slot: 'main', skillId: 'dueling-heroes' }), 'seat-0', card('j', 'heart', 5))));
      expect(duel).toMatchObject({ verdict: 'neutral', effect: { kind: 'none' } });
    });

    it('reads the damage subject’s HP from the public state', () => {
      expect(lightning('spade')?.hp).toEqual({ seatName: 'Bo', current: 4, max: 4 });
    });

    it('has no HP unless the effect is damage', () => {
      expect(lightning('heart')?.hp).toBeNull();
    });

    it('has a null maximum when the table shows none for that seat', () => {
      const state = table(view(cardReader('lightning'), 'seat-1', card('j', 'spade', 5)));
      state.seats[1] = { ...state.seats[1], maxCombinedHp: 0 };
      expect(describeIt(state)?.hp).toEqual({ seatName: 'Bo', current: 4, max: null });
    });

    it('unsettled: no verdict, effect or HP yet, but the rule line is there', () => {
      const unsettled = lightning('spade', 5, { settled: false });
      expect(unsettled).toMatchObject({ verdict: null, effect: null, hp: null });
      expect(unsettled?.rule).toBeTruthy();
    });

    it('lists the cards that were replaced, oldest first, and keeps only the last three', () => {
      const chain = ['a', 'b', 'c', 'd'].map((id, i) => ({ owner: xiahouOwner, abilityId: 'devil', card: card(`r${id}`, 'heart', i + 2), replaced: card(id === 'a' ? 'j' : `r${['a', 'b', 'c'][i - 1]}`, 'club', i + 1) }));
      const description = describeIt(table(view(cardReader('lightning'), 'seat-1', card('rd', 'heart', 5), { changes: chain })));
      expect(description!.replaced.map((c) => c.instanceId)).toEqual(['ra', 'rb', 'rc']);
      expect(description!.changes).toHaveLength(4);
    });
  });

  it('a chain reader’s view lists the cards set aside and says whether the chain goes on', () => {
    const aside = [card('a1', 'spade', 3), card('a2', 'club', 4)];
    const description = describeIt(table(view(skillReader(), 'seat-0', aside[1], { aside, continuing: true })));
    expect(description).toMatchObject({ aside, continuing: true });
  });

  it('a view with no chain has nothing set aside and does not continue', () => {
    expect(describeIt(table(view(cardReader('lightning'), 'seat-1', card('j', 'spade', 5))))).toMatchObject({ aside: [], continuing: false });
  });

  it('names the judgment by the card first turned up, so a replacement keeps it and the next judgment changes it', () => {
    const first = card('j', 'club', 5);
    const replaced = view(skillReader(), 'seat-0', card('r1', 'heart', 7), { changes: [{ owner: xiahouOwner, abilityId: 'unyielding', card: card('r1', 'heart', 7), replaced: first }] });
    expect(describeIt(table(replaced))!.key).toBe('j');
    expect(describeIt(table(view(skillReader(), 'seat-0', first)))!.key).toBe('j');
    expect(describeIt(table(view(skillReader(), 'seat-0', card('k', 'club', 6))))!.key).toBe('k');
  });
});

describe('keepsChainPopupOpen', () => {
  const chain = skillDescription({ continuing: true, aside: [seven] });

  it('keeps the popup open between the judgments of a chain, while playback has not reached the next one', () => {
    expect(keepsChainPopupOpen(chain, false)).toBe(true);
  });

  it('lets go once playback has reached the table, and for any judgment that is not a chain in progress', () => {
    expect(keepsChainPopupOpen(chain, true)).toBe(false);
    expect(keepsChainPopupOpen(skillDescription({ continuing: false, aside: [seven] }), false)).toBe(false);
    expect(keepsChainPopupOpen(skillDescription(), false)).toBe(false);
    expect(keepsChainPopupOpen(null, false)).toBe(false);
  });
});

it('names the General whose skill it is after he was removed', () => {
  const state = table(view(skillReader(), 'seat-0', card('j', 'club', 5), { data: { sourceSeatId: 'seat-1' } }));
  const soldier = { generalDefinitionId: 'kingdomWars:soldier-wei-male', revealed: true, removed: 'xiahou-dun' };
  const removed = { ...state, seats: state.seats.map((s) => (s.id === 'seat-0' ? { ...s, generals: { ...s.generals!, main: soldier } } : s)) };
  expect(describeIt(removed)!.source).toMatchObject({ generalId: 'xiahou-dun', generalName: 'Xiahou Dun' });
});
