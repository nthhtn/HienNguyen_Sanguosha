import { FORMATION_CALL_OPTIONS, withFormationCall } from 'content';
import { getLegalActions } from 'engine';
import type { Action, GameState, Kingdom, SkillDefinition } from 'engine';
import { ruleBasedPolicy } from './rule-based';
import { act, card, decideWaste, decideWith, registry, table } from './testing';

// Stand-in formation Generals: The call alone, with no other skill beside it.
const wing = withFormationCall({ id: 'wing' }, 'row');
// Stands in for a siege: its owner's Sha at seat-a needs two Shan.
const birds: SkillDefinition = {
  id: 'birds', formation: 'siege',
  modifiers: { doubleShanFor: (_s, owner, attacker, target) => attacker === owner && target === 'seat-a' },
};
registry.generals.set('t-wing', { id: 't-wing', kingdom: 'Wei', maxHp: 4, skills: [wing] });
registry.generals.set('t-birds', { id: 't-birds', kingdom: 'Wei', maxHp: 4, skills: [birds] });

// Every seat that shows a General plays for its Kingdom; a hidden one has no allegiance yet.
const allied = (s: GameState): GameState => ({ ...s, seats: s.seats.map((x) => (x.generals?.main.revealed ? { ...x, allegiance: 'kingdom' as const } : x)) });
// seat-a (Wei) holds a Sha and the call; seat-b shows no General and belongs to `hidden`.
const calling = (hidden: Kingdom) => allied(table(
  { 'seat-a:hand': [card('s', 'sha')] },
  { generals: { 'seat-a': ['t-wing', 'filler-dong-zhuo'], 'seat-b': ['filler-xu-huang', 'filler-dong-zhuo', false] }, kingdoms: { 'seat-b': hidden, 'seat-c': 'Shu', 'seat-d': 'Wu' } },
));
const isCall = (a: Action) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === 'wing';
const asked = (hidden: Kingdom) => {
  const s = calling(hidden);
  const next = act(s, getLegalActions(s, 'seat-a', registry).find(isCall)!);
  expect(next.pendingChoice?.seatId).toBe('seat-b');
  return next;
};

describe('the formation call', () => {
  it('is made before any attack', () => {
    const s = calling('Wei');
    expect(getLegalActions(s, 'seat-a', registry).some((a) => a.kind === 'PlayCardAction')).toBe(true);
    expect(isCall(decideWith(ruleBasedPolicy, s))).toBe(true);
  });
  it('is joined by a bot of that Kingdom', () => {
    expect(decideWith(ruleBasedPolicy, asked('Wei'))).toMatchObject({ kind: 'ChooseOptionAction', optionId: FORMATION_CALL_OPTIONS.main });
  });
  it('is declined by a bot of another Kingdom', () => {
    expect(decideWith(ruleBasedPolicy, asked('Qun'))).toMatchObject({ kind: 'ChooseOptionAction', optionId: FORMATION_CALL_OPTIONS.refuse });
  });
});

describe('a Sha that needs two Shan because of a siege', () => {
  // seat-d and seat-b (Wei) besiege seat-a (Shu); seat-b owns the siege skill and attacks.
  const besieged = () => allied(table(
    { 'seat-a:hand': [card('d', 'shan')], 'seat-b:hand': [card('s', 'sha')] },
    { owner: 'seat-b', hp: { 'seat-a': 1 }, generals: { 'seat-b': ['t-birds', 'filler-dong-zhuo'] }, kingdoms: { 'seat-a': 'Shu', 'seat-b': 'Wei', 'seat-c': 'Wu', 'seat-d': 'Wei' } },
  ));

  it('does not take the only Shan of a bot with the waste policy', () => {
    const s = besieged();
    const sha = getLegalActions(s, 'seat-b', registry).find((a) => a.kind === 'PlayCardAction' && a.targets[0]?.kind === 'seat' && a.targets[0].seatId === 'seat-a')!;
    const hit = act(s, sha);
    expect(hit.pendingResponse?.respondingSeatId).toBe('seat-a');
    expect(getLegalActions(hit, 'seat-a', registry).some((a) => a.kind === 'RespondAction')).toBe(true);
    expect(decideWaste(hit).kind).toBe('PassAction');
  });
});
