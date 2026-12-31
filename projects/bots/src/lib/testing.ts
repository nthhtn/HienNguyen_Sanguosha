// The bot specs' shared table and drivers (not exported from the package).
import { getLegalActions, resolve } from 'engine';
import type { Action, CardInstance, CardPlayedEvent, Damage, DamageDealtEvent, Effect, EngineEvent, GameModeDefinition, GameState, GeneralOwner, Kingdom, PendingChoice } from 'engine';
import { buildContentRegistry } from 'content';
import { botViewOf } from './bot-view';
import type { BotPolicy } from './policy';
import { ruleBasedPicksKwPolicy, ruleBasedV3Policy, ruleBasedWastePolicy } from './rule-based';

// Test-only stand-ins (as content's fillers.testing.ts): `filler-<id>` has the
// real General's kingdom, gender and max HP, and no skills.
const FILLER_IDS = [
  'cai-wenji', 'cao-pi', 'deng-ai', 'dian-wei', 'dong-zhuo', 'jia-xu', 'jiang-wei', 'liu-shan',
  'lu-su', 'meng-huo', 'pang-de', 'pang-tong', 'sun-ce', 'sun-jian', 'taishi-ci', 'xu-huang',
  'xun-yu', 'yuan-shao', 'zhang-he', 'zhang-zhao-and-zhang-hong', 'zhu-rong', 'zuo-ci',
];
export const registry = buildContentRegistry();
for (const id of FILLER_IDS) {
  const real = registry.generals.get(id)!;
  registry.generals.set(`filler-${id}`, { id: `filler-${id}`, kingdom: real.kingdom, maxHp: real.maxHp, ...(real.gender ? { gender: real.gender } : {}), skills: [] });
}
export const mode: GameModeDefinition = { id: 'stub', setup: (() => { throw new Error('unused'); }) as GameModeDefinition['setup'], checkWinCondition: () => null, triggers: [] };
export const ctx = { registry, mode };
export const card = (instanceId: string, definitionId: string, suit: CardInstance['suit'] = 'spade', rank = 7): CardInstance => ({ instanceId, definitionId, suit, rank });

export interface Options {
  generals?: Record<string, [string, string, boolean?]>;
  kingdoms?: Record<string, Kingdom>;
  hp?: Record<string, number>;
  maxHp?: Record<string, number>;
  owner?: string;
  // How many seats (seat-a ... seat-h): 4 by default.
  seats?: number;
  // Every seat gets a secret pile under its Treasure (`seat-a:treasure`), as Wooden Ox makes.
  treasures?: boolean;
}
// Four seats (Wei, Shu, Wu, Qun by default) at 4/4 HP, all Generals revealed; seat-a's Play Phase.
export function table(cards: Record<string, CardInstance[]> = {}, o: Options = {}): GameState {
  const ids = ['seat-a', 'seat-b', 'seat-c', 'seat-d', 'seat-e', 'seat-f', 'seat-g', 'seat-h'].slice(0, o.seats ?? 4);
  const kingdoms: Kingdom[] = ['Wei', 'Shu', 'Wu', 'Qun', 'Wei', 'Shu', 'Wu', 'Qun'];
  return {
    seats: ids.map((id, index) => {
      const [main, deputy, revealed = true] = o.generals?.[id] ?? ['filler-xu-huang', 'filler-dong-zhuo'];
      return {
        id, index, kingdom: o.kingdoms?.[id] ?? kingdoms[index], eliminated: false,
        generals: { main: { generalDefinitionId: main, revealed }, deputy: { generalDefinitionId: deputy, revealed } },
        combinedHp: o.hp?.[id] ?? 4, maxCombinedHp: o.maxHp?.[id] ?? 4,
        hand: { zoneId: `${id}:hand` }, equipped: { zoneId: `${id}:equip` }, judgment: { zoneId: `${id}:judgment` }, stash: { zoneId: `${id}:stash` },
        ...(o.treasures ? { underTreasure: { zoneId: `${id}:treasure` } } : {}),
      };
    }),
    players: [], turn: { turnNumber: 1, ownerSeatId: o.owner ?? 'seat-a', extraTurnStack: [] }, phase: 'Play',
    zones: [
      { id: 'drawPile', kind: 'drawPile', cards: cards['drawPile'] ?? [] },
      { id: 'discardPile', kind: 'discardPile', cards: [] },
      { id: 'processing', kind: 'processing', cards: cards['processing'] ?? [] },
      ...ids.flatMap((id) => [
        { id: `${id}:hand`, kind: 'hand' as const, ownerSeatId: id, cards: cards[`${id}:hand`] ?? [] },
        { id: `${id}:equip`, kind: 'equip' as const, ownerSeatId: id, cards: cards[`${id}:equip`] ?? [] },
        { id: `${id}:judgment`, kind: 'judgment' as const, ownerSeatId: id, cards: cards[`${id}:judgment`] ?? [] },
        { id: `${id}:stash`, kind: 'pile' as const, ownerSeatId: id, cards: cards[`${id}:stash`] ?? [] },
        ...(o.treasures ? [{ id: `${id}:treasure`, kind: 'pile' as const, ownerSeatId: id, secret: true as const, cards: cards[`${id}:treasure`] ?? [] }] : []),
      ]),
    ],
    pendingResponse: null, log: [], rng: { seed: 1, counter: 0 }, result: null, generalSelection: null,
  };
}

export const actor = (s: GameState) => s.pendingChoice?.seatId ?? s.pendingSelection?.seatId ?? s.pendingResponse?.respondingSeatId ?? s.turn.ownerSeatId;
// What `policy` does for the seat that has to act in `s`, from that seat's redacted view.
export const decideWith = (policy: BotPolicy, s: GameState): Action => {
  const seatId = actor(s);
  return policy.decide(botViewOf(s, seatId), seatId, getLegalActions(s, seatId, registry), registry, null).action;
};
export const decide = (s: GameState): Action => decideWith(ruleBasedV3Policy, s);
export const decideWaste = (s: GameState): Action => decideWith(ruleBasedWastePolicy, s);
export const decidePicksKw = (s: GameState): Action => decideWith(ruleBasedPicksKwPolicy, s);
export const act = (s: GameState, action: Action) => resolve(s, action, ctx).state;
export const general = (seatId: string, skillId: string): GeneralOwner => ({ kind: 'general', seatId, slot: 'main', skillId });
// An ask of `skillId` for seat-a, about `targetSeatId`; Don't queues `otherwise`.
export const asking = (s: GameState, skillId: string, targetSeatId?: string, otherwise: Effect[] = []): GameState => {
  const choice: PendingChoice = {
    id: 'ask', seatId: 'seat-a', verb: 'use',
    reason: { kind: 'ability', owner: general('seat-a', skillId), abilityId: skillId, ...(targetSeatId ? { targetSeatId } : {}) },
    options: [{ id: 'use', shows: { kind: 'use' }, effects: [] }, { id: 'decline', shows: { kind: 'decline' }, effects: otherwise }],
  };
  return { ...s, pendingChoice: choice };
};
export const picked = (a: Action) => (a.kind === 'ChooseOptionAction' ? a.optionId : a.kind === 'SelectAction' ? a.ids : a.kind);
export const useSkill = (s: GameState, skillId: string) => {
  const action = getLegalActions(s, 'seat-a', registry).find((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && a.owner.skillId === skillId)!;
  return act(s, action);
};


// Identity fixtures. Seats are named by letter ('a' is seat-a).
const sid = (letter: string): string => `seat-${letter}`;
type PlayExtra = { physical?: CardInstance[]; inResponseTo?: CardPlayedEvent['inResponseTo'] };
// `from` played a card as `as` at `to`, in the public log.
export const play = (from: string, as: string, to: string[], extra: PlayExtra = {}): EngineEvent =>
  ({ kind: 'CardPlayedEvent', seatId: sid(from), card: { as, colour: 'red', physical: extra.physical ?? [] }, targets: to.map((t) => ({ kind: 'seat' as const, seatId: sid(t) })), ...(extra.inResponseTo ? { inResponseTo: extra.inResponseTo } : {}) }) as CardPlayedEvent;
export const damage = (from: string, to: string, cause?: Damage['cause'], amount = 1): EngineEvent =>
  ({ kind: 'DamageDealtEvent', damage: { source: { kind: 'seat', seatId: sid(from) }, target: { kind: 'seat', seatId: sid(to) }, amount, nature: 'normal', ...(cause ? { cause } : {}) } }) as DamageDealtEvent;
// An Identity table of `n` seats: `roles` by letter (a seat left out is hidden, as a bot's view has it), and the letters
// of the dead, whose roles are public.
export function identityTable(n: number, roles: Record<string, string>, log: EngineEvent[] = [], dead: string[] = [], o: Options = {}): GameState {
  const s = table({}, { ...o, seats: n });
  const seats = s.seats.map((x) => {
    const letter = x.id.slice('seat-'.length);
    return { ...x, ...(roles[letter] ? { role: roles[letter] } : {}), ...(roles[letter] === 'lord' ? { roleRevealed: true as const } : {}), ...(dead.includes(letter) ? { eliminated: true, roleRevealed: true as const } : {}) };
  });
  return { ...s, seats, log };
}
export const seatOf = (s: GameState, letter: string) => s.seats.find((x) => x.id === sid(letter))!;
