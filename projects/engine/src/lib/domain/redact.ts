import type { EngineEvent } from '../pipeline/events';
import { allRevealed, anyRevealed } from './seatGenerals';
import { CardInstance, CardZone, GameState, GeneralOwner, GeneralSelectionState, PendingChoice, PendingSelection, Seat, SeatGenerals } from './types';

const HIDDEN_GENERAL_ID = 'hidden';
const HIDDEN_CARD_DEFINITION_ID = 'hidden';
const HIDDEN_CARD_ID = 'hidden';

// Drops the alliance mark, key and all: a hidden card must not tell anyone it is marked.
function maskCard({ alliance: _mark, ...card }: CardInstance): CardInstance {
  return { ...card, definitionId: HIDDEN_CARD_DEFINITION_ID, suit: 'spade', rank: 0 };
}

// Zone kinds whose cards lie face-up, unless the zone itself is secret.
export function isFaceUpZoneKind(kind: CardZone['kind']): boolean {
  return kind !== 'hand' && kind !== 'drawPile';
}

// Zones whose cards lie face-up for every seat to see.
export function isFaceUpZone(zone: Pick<CardZone, 'kind' | 'secret'>): boolean {
  return isFaceUpZoneKind(zone.kind) && !zone.secret;
}

function redactZone(zone: CardZone, viewerSeatId: string, shown: ReadonlySet<string>): CardZone {
  const isViewersOwnHand = zone.kind === 'hand' && zone.ownerSeatId === viewerSeatId;
  const shouldMask = (!isFaceUpZoneKind(zone.kind) && !isViewersOwnHand) || (!!zone.secret && zone.ownerSeatId !== viewerSeatId);
  if (!shouldMask) return zone;
  return { ...zone, cards: zone.cards.map((c) => (shown.has(c.instanceId) ? c : maskCard(c))) };
}

// Cards the viewer sees though their zone is hidden: those it is arranging.
function shownToViewer(state: GameState, viewerSeatId: string): ReadonlySet<string> {
  // A borrowed card was shown to the table (Trap).
  const borrowed = (state.turn?.borrowed ?? []).map((b) => b.cardInstanceId);
  return new Set([...borrowed, ...(state.pendingArrangement?.seatId === viewerSeatId ? state.pendingArrangement.cardInstanceIds : [])]);
}

// The instance ids `viewerSeatId` can't see where they lie: other seats'
// hands and the draw pile.
function hiddenInstanceIds(state: GameState, viewerSeatId: string, shown: ReadonlySet<string>): ReadonlySet<string> {
  return new Set(
    state.zones
      .filter((z) => (!isFaceUpZoneKind(z.kind) && !(z.kind === 'hand' && z.ownerSeatId === viewerSeatId)) || (!!z.secret && z.ownerSeatId !== viewerSeatId))
      .flatMap((z) => z.cards.map((c) => c.instanceId))
      .filter((id) => !shown.has(id))
  );
}

function isCardInstance(value: object): value is CardInstance {
  const v = value as Partial<CardInstance>;
  return typeof v.instanceId === 'string' && typeof v.definitionId === 'string' && typeof v.suit === 'string' && typeof v.rank === 'number';
}

// Masks every hidden card instance anywhere inside `value` (queued effects, a
// pending response or choice), the same way its zone masks it.
function maskHiddenCards<T>(value: T, hidden: ReadonlySet<string>): T {
  if (Array.isArray(value)) return value.map((v) => maskHiddenCards(v, hidden)) as T;
  if (value === null || typeof value !== 'object') return value;
  if (isCardInstance(value)) return (hidden.has(value.instanceId) ? maskCard(value) : value) as T;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, maskHiddenCards(v, hidden)])) as T;
}

function isSecretChoice(value: object): value is PendingChoice {
  const v = value as Partial<PendingChoice>;
  return v.secret === true && typeof v.seatId === 'string' && Array.isArray(v.options);
}

// `value` with every secret choice inside it (pending, or queued in an
// OpenChoiceEffect) that is not `viewerSeatId`'s emptied of its options: only
// the chooser learns what it offers and shows.
function hideOthersSecretChoices<T>(value: T, viewerSeatId: string): T {
  if (Array.isArray(value)) return value.map((v) => hideOthersSecretChoices(v, viewerSeatId)) as T;
  if (value === null || typeof value !== 'object') return value;
  if (isSecretChoice(value) && value.seatId !== viewerSeatId) return { ...value, options: [] } as T;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, hideOthersSecretChoices(v, viewerSeatId)])) as T;
}

// The hidden cards a pending choice may show its viewer: none, unless it is the
// viewer's own secret choice (Ascertain's look at another seat's hand), whose
// shown cards (or an option's `card`) it sees there, and only there.
function hiddenInChoice(choice: PendingChoice, viewerSeatId: string, hidden: ReadonlySet<string>): ReadonlySet<string> {
  if (!choice.secret || choice.seatId !== viewerSeatId) return hidden;
  const shown = new Set(choice.options.flatMap((o) => [...(o.shows.kind === 'card' ? [o.shows.card.instanceId] : []), ...(o.card ? [o.card.instanceId] : [])]));
  return new Set([...hidden].filter((id) => !shown.has(id)));
}

// A General's skill owner as `value` mentions it, with the ids that stand for
// the skill beside it (the ability and conversion equal the skill id for General skills).
interface OwnerMention {
  owner: GeneralOwner;
  ids: string[];
}

function isGeneralOwner(o: Partial<GeneralOwner> | undefined): o is GeneralOwner {
  return !!o && o.kind === 'general' && typeof o.seatId === 'string' && (o.slot === 'main' || o.slot === 'deputy') && typeof o.skillId === 'string';
}

// An ability's key in an `acted` list (content's abilityKey): `<seatId>:<slot>:<skillId>`. The skill id may hold a colon itself (a deck's variant).
function actedOwner(key: unknown): GeneralOwner | null {
  if (typeof key !== 'string') return null;
  const [seatId, slot, ...rest] = key.split(':');
  const skillId = rest.join(':');
  return seatId && skillId && (slot === 'main' || slot === 'deputy') ? { kind: 'general', seatId, slot, skillId } : null;
}

function ownerMentions(value: unknown, found: OwnerMention[] = []): OwnerMention[] {
  if (Array.isArray(value)) value.forEach((v) => ownerMentions(v, found));
  else if (value !== null && typeof value === 'object') {
    if (isGeneralOwner(value as Partial<GeneralOwner>)) found.push({ owner: value as GeneralOwner, ids: [] });
    const { owner, abilityId, conversionId, acted } = value as { owner?: Partial<GeneralOwner>; abilityId?: unknown; conversionId?: unknown; acted?: unknown };
    if (isGeneralOwner(owner)) found.push({ owner, ids: [abilityId, conversionId].filter((id): id is string => typeof id === 'string') });
    // A declined ask leaves only its `acted` key behind in the queue.
    if (Array.isArray(acted)) for (const key of acted) {
      const actor = actedOwner(key);
      if (actor) found.push({ owner: actor, ids: [] });
    }
    Object.values(value).forEach((x) => ownerMentions(x, found));
  }
  return found;
}

// Events are immutable and shared between log copies, so each is walked once.
const eventMentions = new WeakMap<object, OwnerMention[]>();

function mentionsOf(value: unknown): OwnerMention[] {
  if (value === null || typeof value !== 'object') return [];
  let mentions = eventMentions.get(value);
  if (!mentions) eventMentions.set(value, (mentions = ownerMentions(value)));
  return mentions;
}

// The skill ids of another seat's hidden Generals that `values` mention (a
// GeneralOwner whose slot is still hidden): the viewer mustn't learn them.
// Each of `values` is walked once and remembered, so pass immutable data only.
function hiddenSkillIds(values: readonly unknown[], state: GameState, viewerSeatId: string): Set<string> {
  const found = new Set<string>();
  for (const value of values) {
    for (const { owner, ids } of mentionsOf(value)) {
      if (owner.seatId === viewerSeatId) continue;
      const seat = state.seats.find((s) => s.id === owner.seatId);
      const general = seat?.generals?.[owner.slot];
      if (!seat || !general) continue;
      if (general.revealed && !isMaskedPick(seat, viewerSeatId, state)) continue;
      found.add(owner.skillId);
      ids.forEach((id) => found.add(id));
    }
  }
  return found;
}

const SKILL_ID_KEYS = new Set(['skillId', 'abilityId', 'forAbilityId', 'conversionId']);
// Card and General identities: never skill tokens, though a skill may share an id with a card (Dong Zhuo's Wine).
const IDENTITY_KEYS = new Set(['definitionId', 'generalDefinitionId', 'generalId']);
// Free strings that may hold a skill id as a token: ids, use counter keys (and a give's tally), turn flags.
const TOKEN_KEYS = new Set(['id', 'key', 'flag', 'tally']);

// One alternation per skill set, longest ids first so 'fire-attack' wins over 'fire'.
const skillPatterns = new Map<string, RegExp>();

function skillPattern(skills: ReadonlySet<string>): RegExp {
  const ids = [...skills].sort((a, b) => b.length - a.length || (a < b ? -1 : a > b ? 1 : 0));
  const key = ids.join('|');
  let pattern = skillPatterns.get(key);
  if (!pattern) {
    if (skillPatterns.size >= 256) skillPatterns.clear();
    const alternation = ids.map((id) => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    skillPatterns.set(key, (pattern = new RegExp(`(?<![a-z0-9])(?:${alternation})(?![a-z0-9])`, 'g')));
  }
  return pattern;
}

// `text` with each of `skills` replaced by 'hidden' where it stands as a whole
// token (hyphens, '/' and ':' are boundaries, so 'fire' hides in 'ask-fire-1' but not 'firewall').
function maskInString(text: string, skills: ReadonlySet<string>): string {
  return text.replace(skillPattern(skills), HIDDEN_GENERAL_ID);
}

// `value` with every mention of `skills` (as a skill, ability or conversion id,
// inside an id, an `acted` ability key, a use counter key or a turn flag) replaced by 'hidden'.
function maskSkills<T>(value: T, skills: ReadonlySet<string>): T {
  if (skills.size === 0) return value;
  if (Array.isArray(value)) return value.map((v) => maskSkills(v, skills)) as T;
  if (value === null || typeof value !== 'object') return value;
  // A conversion of a hidden owner (UsedCard.via) names it by its own id.
  const owner = (value as { owner?: Partial<GeneralOwner> }).owner;
  const hiddenOwner = owner?.kind === 'general' && typeof owner.skillId === 'string' && skills.has(owner.skillId);
  const maskField = (k: string, v: unknown): unknown => {
    if (typeof v === 'string') {
      if ((SKILL_ID_KEYS.has(k) && skills.has(v)) || (hiddenOwner && k === 'conversionId')) return HIDDEN_GENERAL_ID;
      if (IDENTITY_KEYS.has(k)) return v;
      return TOKEN_KEYS.has(k) || k.endsWith('Id') ? maskInString(v, skills) : v;
    }
    if (k === 'acted' && Array.isArray(v)) return v.map((x) => (typeof x === 'string' ? maskInString(x, skills) : maskSkills(x, skills)));
    return maskSkills(v, skills);
  };
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, maskField(k, v)])) as T;
}

// `value` with every id of a hidden card taken out, wherever it stands: dropped from a list,
// 'hidden' anywhere else. A masked card keeps its instance id in its zone, so a bare id (in a
// step's data, a queued move, the list a queued pick accepts) would tell which hidden card is meant.
function hideCardIds<T>(value: T, hidden: ReadonlySet<string>): T {
  if (typeof value === 'string') return (hidden.has(value) ? HIDDEN_CARD_ID : value) as T;
  if (Array.isArray(value)) return value.filter((v) => typeof v !== 'string' || !hidden.has(v)).map((v) => hideCardIds(v, hidden)) as T;
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, hideCardIds(v, hidden)])) as T;
}

// A pending selection as the viewer may see it: hidden cards masked, and no eligible id of a card
// it can't see (which cards a skill accepts would tell). For every seat but the one choosing, no
// such id in what the picks or a Cancel lead to either (the card a skill has already chosen).
function redactPendingSelection(selection: PendingSelection, viewerSeatId: string, hidden: ReadonlySet<string>): PendingSelection {
  const masked = maskHiddenCards(selection, hidden);
  if (selection.seatId !== viewerSeatId) return hideCardIds(masked, hidden);
  return { ...masked, eligibleIds: masked.eligibleIds.filter((id) => !hidden.has(id)) };
}

// A pending choice as the viewer may see it: the same, its options leading on to effects.
function redactPendingChoice(choice: PendingChoice, viewerSeatId: string, hidden: ReadonlySet<string>): PendingChoice {
  const masked = maskHiddenCards(choice, hiddenInChoice(choice, viewerSeatId, hidden));
  return choice.seatId === viewerSeatId ? masked : hideCardIds(masked, hidden);
}

function isKingdomRevealed(generals: SeatGenerals): boolean {
  return anyRevealed(generals);
}

// A seat's spare Generals as others see them: how many, never which.
function maskHeld(forms: NonNullable<Seat['forms']>): NonNullable<Seat['forms']> {
  return { ...forms, held: forms.held.map(() => HIDDEN_GENERAL_ID) };
}

// A seat once the game is over: Generals, Kingdom and allegiance are public, its spare Generals still are not.
function redactEndedSeat(seat: Seat, viewerSeatId: string): Seat {
  if (seat.id === viewerSeatId || !seat.forms) return seat;
  return { ...seat, forms: maskHeld(seat.forms) };
}

function redactSeat(seat: Seat, viewerSeatId: string): Seat {
  // A seat with no generals yet has nothing to mask (its kingdom is 'hidden').
  if (seat.id === viewerSeatId || !seat.generals) return seat;
  const { main, deputy } = seat.generals;
  // Spare Generals: none shown while their holder is hidden, and never which.
  const { forms, allegiance, ...rest } = seat;
  const holderShown = !!forms && !!seat.generals[forms.slot]?.revealed;
  return {
    ...rest,
    ...(forms && holderShown ? { forms: maskHeld(forms) } : {}),
    ...(allegiance && isKingdomRevealed(seat.generals) ? { allegiance } : {}),
    kingdom: isKingdomRevealed(seat.generals) ? seat.kingdom : 'hidden',
    generals: {
      main: main.revealed ? main : { ...main, generalDefinitionId: HIDDEN_GENERAL_ID },
      ...(deputy ? { deputy: deputy.revealed ? deputy : { ...deputy, generalDefinitionId: HIDDEN_GENERAL_ID } } : {}),
    },
  };
}

// A seat's mode role as the viewer may see it: its own, a revealed one, or
// any once the game is over; otherwise the `role` key is dropped.
function hideRole(seat: Seat, viewerSeatId: string, gameOver: boolean): Seat {
  if (seat.role === undefined || seat.id === viewerSeatId || seat.roleRevealed || gameOver) return seat;
  const { role: _hidden, ...rest } = seat;
  return rest;
}

// Whether this seat's one-General pick is hidden from the viewer.
function isMaskedPick(seat: Seat, viewerSeatId: string, state: GameState): boolean {
  return state.generalSelection?.generalsPerSeat === 1 && seat.id !== viewerSeatId && !!seat.generals && !state.generalSelection.publicSeatIds?.includes(seat.id);
}

// A one-General table while seats still choose: every pick, the Lord's included, stays hidden
// (General, Kingdom, HP) from all but its own seat until the game starts.
function maskUnrevealedPick(seat: Seat, viewerSeatId: string, state: GameState): Seat {
  if (!isMaskedPick(seat, viewerSeatId, state)) return seat;
  return {
    ...seat,
    kingdom: 'hidden',
    combinedHp: 0,
    maxCombinedHp: 0,
    generals: { main: { generalDefinitionId: HIDDEN_GENERAL_ID, revealed: false } },
  };
}

function redactSelection(selection: GeneralSelectionState | null, viewerSeatId: string): GeneralSelectionState | null {
  if (!selection) return null;
  const candidates = Object.fromEntries(
    Object.entries(selection.candidates).map(([seatId, ids]) => [
      seatId,
      seatId === viewerSeatId ? ids : ids.map(() => HIDDEN_GENERAL_ID),
    ])
  );
  const { laterDeal: _secret, ...open } = selection;
  return { ...open, candidates };
}

// The skill ids of another seat's hidden Generals that `viewerSeatId` must not
// learn: those the log, a pending decision, the queue or `extra` mention.
// One set per state and viewer, for the log and every pending field alike.
function hiddenSkillsFor(state: GameState, viewerSeatId: string, extra: readonly unknown[] = []): ReadonlySet<string> {
  // Nothing to hide when every other seat's Generals are shown (or it has none yet).
  const anyHidden = state.seats.some((s) => s.id !== viewerSeatId && !!s.generals && (!allRevealed(s.generals) || isMaskedPick(s, viewerSeatId, state)));
  if (!anyHidden) return new Set();
  return hiddenSkillIds(
    [...state.log, state.pendingResponse, state.pendingChoice, state.pendingSelection, state.pendingArrangement, state.judgmentView, state.resolutionQueue, ...extra],
    state,
    viewerSeatId
  );
}

// Each event's masking per set of hidden skills (events are immutable and shared between log copies).
const maskedEvents = new WeakMap<EngineEvent, Map<string, EngineEvent>>();

// `events` with `skills` read 'hidden', or `events` itself when there is nothing to hide. Never changes them.
function maskEvents(events: readonly EngineEvent[], skills: ReadonlySet<string>): readonly EngineEvent[] {
  if (skills.size === 0) return events;
  const key = [...skills].sort().join('|');
  return events.map((event) => {
    let byKey = maskedEvents.get(event);
    if (!byKey) maskedEvents.set(event, (byKey = new Map()));
    let masked = byKey.get(key);
    if (!masked) byKey.set(key, (masked = maskSkills(event, skills)));
    return masked;
  });
}

// Each event without its card's face (events are immutable and shared between log copies).
const facelessMoves = new WeakMap<EngineEvent, EngineEvent>();

function withoutCard(event: Extract<EngineEvent, { kind: 'CardMovedEvent' }>): EngineEvent {
  let faceless = facelessMoves.get(event);
  if (!faceless) {
    const { card: _card, ...rest } = event;
    facelessMoves.set(event, (faceless = rest));
  }
  return faceless;
}

// `events` without the face of any card moved into a secret zone that is not the
// viewer's. The log records it (stored games replay by hash), so it is dropped
// here, on the way out. `events` itself when there is no such zone.
function hideSecretMoves(events: readonly EngineEvent[], state: GameState, viewerSeatId: string): readonly EngineEvent[] {
  const secretZoneIds = new Set(state.zones.filter((z) => z.secret && z.ownerSeatId !== viewerSeatId).map((z) => z.id));
  if (secretZoneIds.size === 0) return events;
  return events.map((e) => (e.kind === 'CardMovedEvent' && e.card && secretZoneIds.has(e.toZoneId) ? withoutCard(e) : e));
}

// `events` (usually a slice of `state.log`) as `viewerSeatId` may see them,
// masked with the same hidden skills as its view of `state`: a copy; the
// events passed in are never changed.
export function redactEventsForSeat(state: GameState, events: readonly EngineEvent[], viewerSeatId: string): EngineEvent[] {
  return [...maskEvents(hideSecretMoves(events, state, viewerSeatId), hiddenSkillsFor(state, viewerSeatId, events))];
}

// The turn as `viewerSeatId` sees it. `playPhaseOver` is there only while a skill acts as the Play Phase ends, so it would
// tell the others which hidden General is being asked: the turn owner alone sees it.
function redactTurn(turn: GameState['turn'], viewerSeatId: string): GameState['turn'] {
  if (!turn?.playPhaseOver || turn.ownerSeatId === viewerSeatId) return turn;
  const { playPhaseOver: _secret, ...rest } = turn;
  return rest;
}

export function redactStateForSeat(state: GameState, viewerSeatId: string): GameState {
  const shown = shownToViewer(state, viewerSeatId);
  const hidden = hiddenInstanceIds(state, viewerSeatId, shown);
  const skills = hiddenSkillsFor(state, viewerSeatId);
  const hideSecrets = <T>(value: T): T => hideOthersSecretChoices(value, viewerSeatId);
  return {
    ...state,
    turn: redactTurn(state.turn, viewerSeatId),
    ...(state.spareGenerals ? { spareGenerals: [] } : {}),
    log: maskEvents(hideSecretMoves(state.log, state, viewerSeatId), skills) as EngineEvent[],
    // Once the game is over every seat shows its Generals, Kingdom and allegiance (the Victory window); all else stays redacted.
    seats: state.seats.map((seat) =>
      hideRole(state.result ? redactEndedSeat(seat, viewerSeatId) : redactSeat(maskUnrevealedPick(seat, viewerSeatId, state), viewerSeatId), viewerSeatId, !!state.result)
    ),
    zones: state.zones.map((zone) => redactZone(zone, viewerSeatId, shown)),
    generalSelection: redactSelection(state.generalSelection, viewerSeatId),
    pendingResponse: maskSkills(maskHiddenCards(hideSecrets(state.pendingResponse), hidden), skills),
    ...(state.pendingChoice
      ? { pendingChoice: maskSkills(redactPendingChoice(hideSecrets(state.pendingChoice), viewerSeatId, hidden), skills) }
      : {}),
    ...(state.pendingSelection ? { pendingSelection: maskSkills(redactPendingSelection(hideSecrets(state.pendingSelection), viewerSeatId, hidden), skills) } : {}),
    ...(state.pendingArrangement ? { pendingArrangement: maskSkills(state.pendingArrangement, skills) } : {}),
    ...(state.judgmentView ? { judgmentView: maskSkills(state.judgmentView, skills) } : {}),
    ...(state.resolutionQueue ? { resolutionQueue: maskSkills(hideCardIds(maskHiddenCards(hideSecrets(state.resolutionQueue), hidden), hidden), skills) } : {}),
  };
}
