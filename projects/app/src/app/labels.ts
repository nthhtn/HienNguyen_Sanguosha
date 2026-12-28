import { Action, CardInstance, ContentRegistry, GameState, JudgmentReader, Kingdom, Player, Seat, Target, UsedCard, findSkill, anyRevealed } from 'engine';
import { abilityName, baseGeneralId, botNameDisplay, cardDisplayData, generalDisplayData, isKingdomWarsGeneralId, isRecastPlay } from 'content';
import { botName } from 'protocol';
import type { MessageKey } from './i18n/messages';
import { englishTranslator, localeOf, Translator } from './i18n/translator';

function findCardInstance(state: GameState, cardInstanceId: string): CardInstance | undefined {
  for (const zone of state.zones) {
    const found = zone.cards.find((c) => c.instanceId === cardInstanceId);
    if (found) return found;
  }
  return undefined;
}

// A card's name: the registry's English name, or the language's own name when it has one.
export function registryCardName(registry: ContentRegistry, definitionId: string, tr: Translator = englishTranslator): string {
  const locale = localeOf(tr);
  return (locale === 'en' ? undefined : cardDisplayData(definitionId, locale)?.name) ?? registry.cards.get(definitionId)?.name ?? definitionId;
}

function cardDisplayName(state: GameState, registry: ContentRegistry, cardInstanceId: string, tr: Translator = englishTranslator): string {
  const card = findCardInstance(state, cardInstanceId);
  if (!card) return cardInstanceId;
  return registryCardName(registry, card.definitionId, tr);
}

function capitalise(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

// "seat-0" → "Seat 0": the fallback for a seat with no player name.
function titleCaseId(id: string): string {
  return id.split('-').map(capitalise).join(' ');
}

// A player's name as the viewer reads it. A bot with a name id is "[Bot] " plus its figure's name in the viewer's
// language; anyone else, and a bot whose id is not in the pool (an old "Bot 1"), keeps the name they were stored with.
export function playerName(player: { name: string; kind?: 'human' | 'bot'; botNameId?: string }, tr: Translator = englishTranslator): string {
  const plain = player.botNameId !== undefined && player.kind !== 'human' ? botNameDisplay(player.botNameId, localeOf(tr)) : null;
  return plain === null ? player.name : botName(plain);
}

// The name shown for a seat: its player's name, else "Seat N" in the viewer's
// language for a `seat-<n>` id, else the id in Title Case.
export function seatName(players: readonly Player[], seatId: string, tr: Translator = englishTranslator): string {
  const numbered = /^seat-(\d+)$/.exec(seatId);
  const player = players.find((p) => p.seatId === seatId);
  const name = player && playerName(player, tr);
  // The mode's default name for a seat ("Seat 2") is a placeholder, not a name the player chose.
  if (numbered && (name === undefined || name === `Seat ${numbered[1]}`)) return tr('label.seat', { n: numbered[1] });
  return name ?? titleCaseId(seatId);
}

export function targetLabel(target: Target, players: readonly Player[] = [], tr: Translator = englishTranslator): string {
  const seat = seatName(players, target.seatId, tr);
  if (target.kind === 'seat') return seat;
  return tr(target.generalSlot === 'main' ? 'label.target.main' : 'label.target.deputy', { seat });
}

// The card a used card is named as: a single card used as itself that plays as
// another (a Fire Attack, used as a Sha with the fire nature) by its own name,
// otherwise the card it is used as.
export function shownCardId(used: Pick<UsedCard, 'as' | 'physical' | 'nature' | 'via'>): string {
  return used.nature && !used.via && used.physical.length === 1 ? used.physical[0].definitionId : used.as;
}

export function cardIdDisplayName(cardDefinitionId: string, tr: Translator = englishTranslator): string {
  if (cardDefinitionId === 'hidden') return tr('label.hiddenCard');
  const locale = localeOf(tr);
  return cardDisplayData(cardDefinitionId, locale)?.name ?? titleCaseId(cardDefinitionId);
}

export function cardDefinitionId(state: GameState, cardInstanceId: string): string | undefined {
  return findCardInstance(state, cardInstanceId)?.definitionId;
}

export function generalDisplayName(generalDefinitionId: string, tr: Translator = englishTranslator): string {
  if (generalDefinitionId === 'hidden') return tr('label.hiddenGeneral');
  const locale = localeOf(tr);
  // A Kingdom Wars id is never shown as it is: its own name, else its Identity id's Title Case.
  const kingdomWars = isKingdomWarsGeneralId(generalDefinitionId);
  return (locale === 'en' && !kingdomWars ? undefined : generalDisplayData(generalDefinitionId, locale)?.name) ?? titleCaseId(baseGeneralId(generalDefinitionId));
}

// The force colour a seat is shown in: its kingdom once known, else 'none'
// (hidden, or a seat that belongs to no force).
export type Force = 'Wei' | 'Shu' | 'Wu' | 'Qun' | 'God' | 'Ambitionist' | 'none';
export function forceOf(kingdom: Kingdom | undefined): Force {
  return kingdom === 'Wei' || kingdom === 'Shu' || kingdom === 'Wu' || kingdom === 'Qun' || kingdom === 'God' ? kingdom : 'none';
}

// A seat's force colour: an Ambitionist plays for no Kingdom and has its own (purple). While none of its Generals is
// face up a seat has no force colour, its own viewer's included: the viewer's seat is not masked, so it knows its Kingdom,
// but it may still become an Ambitionist, so it keeps the hidden colour until its first General is revealed.
export function seatForce(seat: (Pick<Seat, 'kingdom' | 'allegiance'> & Partial<Pick<Seat, 'generals'>>) | null | undefined): Force {
  if (seat?.generals && !anyRevealed(seat.generals)) return 'none';
  return seat?.allegiance === 'ambitionist' ? 'Ambitionist' : forceOf(seat?.kingdom);
}

const KINGDOM_KEYS = {
  hidden: 'label.kingdom.hidden',
  Wei: 'label.kingdom.Wei',
  Shu: 'label.kingdom.Shu',
  Wu: 'label.kingdom.Wu',
  Qun: 'label.kingdom.Qun',
  God: 'label.kingdom.God',
} as const satisfies Record<Kingdom, MessageKey>;

// A kingdom outside the five known (data cast) is shown as it is.
export function kingdomDisplayName(kingdom: Kingdom, tr: Translator = englishTranslator): string {
  const key = KINGDOM_KEYS[kingdom];
  return key ? tr(key) : kingdom;
}

const ROLE_KEYS: Record<string, MessageKey> = {
  lord: 'role.lord',
  loyalist: 'role.loyalist',
  rebel: 'role.rebel',
  traitor: 'role.traitor',
  landlord: 'role.landlord',
  peasant: 'role.peasant',
  lubu: 'role.lubu',
  vanguard: 'role.vanguard',
  center: 'role.center',
  marshal: 'role.marshal',
};

// An Identity role by its engine id. An id outside the four is never shown as stored: its Title Case.
export function roleDisplayName(role: string, tr: Translator = englishTranslator): string {
  const key = Object.hasOwn(ROLE_KEYS, role) ? ROLE_KEYS[role] : undefined;
  return key ? tr(key) : titleCaseId(role);
}

// What a seat is shown as: "Ambitionist", else its Kingdom.
export function seatKingdomLabel(seat: Pick<Seat, 'kingdom' | 'allegiance'>, tr: Translator = englishTranslator): string {
  return seat.allegiance === 'ambitionist' ? tr('label.kingdom.Ambitionist') : kingdomDisplayName(seat.kingdom, tr);
}

// An ability's name in the viewer's language. A skill of a General the viewer
// cannot see reaches the client as 'hidden'.
export function abilityDisplayName(abilityId: string, tr: Translator = englishTranslator): string {
  return abilityId === 'hidden' ? tr('label.hiddenAbility') : abilityName(abilityId, localeOf(tr));
}

export function actionLabel(action: Action, state: GameState, registry: ContentRegistry, tr: Translator = englishTranslator): string {
  switch (action.kind) {
    case 'DrawCardsAction':
      return tr(action.count === 1 ? 'label.action.draw.one' : 'label.action.draw.other', { n: action.count });
    case 'PlayCardAction': {
      const card = cardDisplayName(state, registry, action.cardInstanceId, tr);
      const definitionId = findCardInstance(state, action.cardInstanceId)?.definitionId;
      if (definitionId && !action.pickTargets && isRecastPlay(definitionId, action.targets)) return tr('label.action.recast', { card });
      if (action.targets.length === 0) return tr('label.action.play', { card });
      return tr('label.action.playTargeting', { card, targets: action.targets.map((t) => targetLabel(t, state.players, tr)).join(', ') });
    }
    case 'ChooseGeneralsAction':
      if (!action.deputyId) return tr('label.action.chooseGeneral', { main: generalDisplayName(action.mainId, tr) });
      return tr('label.action.chooseGenerals', { main: generalDisplayName(action.mainId, tr), deputy: generalDisplayName(action.deputyId ?? '', tr) });
    case 'ConfirmRevealsAction':
      return tr('label.action.confirm');
    case 'RespondAction':
      return tr('label.action.respond', { card: cardDisplayName(state, registry, action.cardInstanceId, tr) });
    case 'PassAction':
      return tr('label.action.pass');
    case 'EndPhaseAction':
      return tr('label.action.endPhase');
    case 'ChooseOptionAction':
      return tr('label.action.choose');
    case 'UseConversionAction':
      return conversionLabel(action, state, registry, tr);
    case 'UseSkillAction':
      if (action.owner.kind === 'general') return tr('label.action.useSkill', { ability: abilityDisplayName(action.owner.skillId, tr) });
      // A worn card's ability goes by the card's name: "Use Wooden Ox".
      return registry.cards.get(findCardInstance(state, action.owner.cardInstanceId)?.definitionId ?? '')?.wornActive
        ? tr('label.action.useSkill', { ability: cardDisplayName(state, registry, action.owner.cardInstanceId, tr) })
        : tr('label.action.useSkillGeneric');
    case 'GiveAllianceCardsAction':
      return tr('label.action.giveAlliance');
    case 'ArrangeCardsAction':
      return tr('label.action.arrange');
    case 'SelectAction':
      return tr('label.action.confirm');
    case 'CancelSelectionAction':
      return tr('label.action.cancel');
    case 'AcknowledgeJudgmentAction':
      return tr('ui.close');
    case 'DiscardCardAction':
      return tr('label.action.discard', { card: cardDisplayName(state, registry, action.cardInstanceId, tr) });
  }
}

// An action's label split where its targets begin, so the targets can be shown
// richly: "Play Sha Targeting" + [Seat 1]. Null for an action with no seat to name.
export function targetingParts(action: Action, state: GameState, registry: ContentRegistry, tr: Translator = englishTranslator): { prefix: string; targets: Target[] } | null {
  if ((action.kind !== 'PlayCardAction' && action.kind !== 'UseConversionAction') || action.targets.length === 0) return null;
  // "Play Chains", not the label of its no-target offer (its Recast).
  const label = action.kind === 'PlayCardAction' ? tr('label.action.play', { card: cardDisplayName(state, registry, action.cardInstanceId, tr) }) : actionLabel({ ...action, targets: [] }, state, registry, tr);
  return { prefix: tr('label.targetingPrefix', { label }), targets: action.targets };
}

// "Use 2 Cards as Sha" (a worn card's), "As Sha · Fighting Saint" (a skill's),
// with its targets for a play.
export function conversionLabel(
  action: Extract<Action, { kind: 'UseConversionAction' }>,
  state: GameState,
  registry: ContentRegistry,
  tr: Translator = englishTranslator
): string {
  const owner = action.via.owner;
  const cardName = (id: string) => registryCardName(registry, id, tr);
  let base = tr('label.useCards');
  if (owner.kind === 'equipment') {
    const worn = findCardInstance(state, owner.cardInstanceId);
    const conversion = worn && registry.cards.get(worn.definitionId)?.abilities?.conversions?.find((c) => c.id === action.via.conversionId);
    if (conversion) base = tr('label.useCardsAs', { count: typeof conversion.cards === 'function' ? conversion.cards(state, owner.seatId) : conversion.cards, card: cardName(conversion.as) });
  } else {
    const generalId = state.seats.find((s) => s.id === owner.seatId)?.generals?.[owner.slot]?.generalDefinitionId;
    const skill = (generalId ? registry.generals.get(generalId)?.skills.find((s) => s.id === owner.skillId) : undefined) ?? findSkill(registry, owner.skillId);
    const conversion = skill?.conversions?.find((c) => c.id === action.via.conversionId);
    if (conversion) base = tr('label.asCardVia', { card: cardName(conversion.as), ability: abilityDisplayName(owner.skillId, tr) });
  }
  return action.targets.length > 0 ? tr('label.withTargets', { base, targets: action.targets.map((t) => targetLabel(t, state.players, tr)).join(', ') }) : base;
}

const SUIT_SYMBOLS: Record<CardInstance['suit'], string> = { spade: '♠', heart: '♥', club: '♣', diamond: '♦' };
// "♥": a suit's symbol alone.
export function suitSymbol(suit: CardInstance['suit']): string {
  return SUIT_SYMBOLS[suit];
}

const SUIT_KEYS = {
  spade: 'label.suit.spade',
  heart: 'label.suit.heart',
  club: 'label.suit.club',
  diamond: 'label.suit.diamond',
} as const satisfies Record<CardInstance['suit'], MessageKey>;

// "♥ Heart": a suit as an option to pick.
export function suitLabel(suit: CardInstance['suit'], tr: Translator = englishTranslator): string {
  return tr('label.suitLabel', { symbol: SUIT_SYMBOLS[suit], name: tr(SUIT_KEYS[suit]) });
}
const FACE_RANKS: Record<number, string> = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };

// "A", "7", "Q": a card's printed rank.
export function rankLabel(rank: number): string {
  return FACE_RANKS[rank] ?? String(rank);
}

// "A ♦", "7 ♠", "Q ♥" — a card's printed corner.
export function cardFaceLabel(card: Pick<CardInstance, 'suit' | 'rank'>): string {
  return `${FACE_RANKS[card.rank] ?? card.rank} ${SUIT_SYMBOLS[card.suit]}`;
}

// What a judgment is for: the card's name, or the skill's.
export function judgmentReaderName(reader: JudgmentReader, tr: Translator = englishTranslator): string {
  return abilityDisplayName(reader.kind === 'card' ? shownCardId(reader.card) : reader.owner.skillId, tr);
}
