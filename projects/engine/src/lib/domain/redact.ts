import type { EngineEvent } from '../pipeline/events';
import { allRevealed, anyRevealed, heldByPlayer } from './seatGenerals';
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

// What a value says about skills: the General skill owners it mentions, and every skill id it names by a field of its own.
interface SkillMentions {
  owners: OwnerMention[];
  ids: Set<string>;
}

function skillMentions(value: unknown, found: SkillMentions = { owners: [], ids: new Set() }): SkillMentions {
  const add = (owner: GeneralOwner, ids: string[]) => {
    found.owners.push({ owner, ids });
    [owner.skillId, ...ids].forEach((id) => found.ids.add(id));
  };
  if (Array.isArray(value)) value.forEach((v) => skillMentions(v, found));
  else if (value !== null && typeof value === 'object') {
    if (isGeneralOwner(value as Partial<GeneralOwner>)) add(value as GeneralOwner, []);
    // A lost skill names its General by seat and slot, in the queue and in the log; so does the skill a queued reveal is for.
    const named = value as { kind?: unknown; forAbilityId?: string } & Omit<GeneralOwner, 'kind'>;
    if (named.kind === 'LoseSkillEffect' || named.kind === 'SkillLostEvent') add({ kind: 'general', seatId: named.seatId, slot: named.slot, skillId: named.skillId }, []);
    if (named.kind === 'RevealGeneralEffect' && named.forAbilityId) add({ kind: 'general', seatId: named.seatId, slot: named.slot, skillId: named.forAbilityId }, []);
    const { owner, skillId, abilityId, forAbilityId, conversionId, acted } = value as { owner?: Partial<GeneralOwner> } & Partial<Record<'skillId' | 'abilityId' | 'forAbilityId' | 'conversionId' | 'acted', unknown>>;
    if (isGeneralOwner(owner)) add(owner, [abilityId, conversionId].filter((id): id is string => typeof id === 'string'));
    // A conversion with no owner beside it is left out: it may be a hidden skill's.
    for (const id of [skillId, abilityId, forAbilityId]) if (typeof id === 'string') found.ids.add(id);
    // A declined ask leaves only its `acted` key behind in the queue.
    if (Array.isArray(acted)) for (const key of acted) {
      const actor = actedOwner(key);
      if (actor) add(actor, []);
    }
    Object.values(value).forEach((x) => skillMentions(x, found));
  }
  return found;
}

// Events are immutable and shared between log copies, so each is walked once.
const eventMentions = new WeakMap<object, SkillMentions>();
const NO_MENTIONS: SkillMentions = { owners: [], ids: new Set() };

function mentionsOf(value: unknown): SkillMentions {
  if (value === null || typeof value !== 'object') return NO_MENTIONS;
  let mentions = eventMentions.get(value);
  if (!mentions) {
    mentions = skillMentions(value);
    if (mentions.ids.size === 0) mentions = NO_MENTIONS;
    eventMentions.set(value, mentions);
  }
  return mentions;
}

// Of the skill ids that `values` mention: `known`, all of them, and `hidden`, those of another seat's hidden
// Generals (a GeneralOwner whose slot is still hidden), which the viewer mustn't learn.
// Each of `values` is walked once and remembered, so pass immutable data only.
function skillIdsIn(values: readonly unknown[], state: GameState, viewerSeatId: string): { hidden: Set<string>; known: Set<string> } {
  const hidden = new Set<string>();
  const known = new Set<string>();
  for (const value of values) {
    const mentions = mentionsOf(value);
    if (mentions === NO_MENTIONS) continue;
    for (const id of mentions.ids) known.add(id);
    for (const { owner, ids } of mentions.owners) {
      if (owner.seatId === viewerSeatId) continue;
      const seat = state.seats.find((s) => s.id === owner.seatId);
      const general = seat?.generals?.[owner.slot];
      if (!seat || !general) continue;
      if (general.revealed && !isMaskedPick(seat, viewerSeatId, state)) continue;
      // A skill the player holds is public: it says nothing about the General in its slot.
      if (heldByPlayer(seat, owner.slot, owner.skillId)) continue;
      hidden.add(owner.skillId);
      ids.forEach((id) => hidden.add(id));
    }
  }
  return { hidden, known };
}

const SKILL_ID_KEYS = new Set(['skillId', 'abilityId', 'forAbilityId', 'conversionId']);
// Card and General identities: never skill tokens, though a skill may share an id with a card (Dong Zhuo's Wine).
const IDENTITY_KEYS = new Set(['definitionId', 'generalDefinitionId', 'generalId']);
// Free strings that may hold a skill id as a token: ids, use counter keys (and a give's tally), turn flags.
const TOKEN_KEYS = new Set(['id', 'key', 'flag', 'tally']);

// The skills to hide from one viewer. `pattern` finds them in a composite string, and also each longer known id
// that holds one of them ('strong-wine' while 'wine' is hidden), so that it is passed over whole. `key` names the pair.
interface HiddenSkills {
  ids: ReadonlySet<string>;
  key: string;
  pattern: RegExp;
}

const NO_HIDDEN_SKILLS: HiddenSkills = { ids: new Set(), key: '', pattern: /(?!)/g };

// A whole token: hyphens, '/' and ':' are boundaries, so 'fire' stands in 'ask-fire-1' but not in 'firewall'.
const tokenPattern = (ids: readonly string[], flags?: string): RegExp =>
  new RegExp(`(?<![a-z0-9])(?:${ids.map((id) => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![a-z0-9])`, flags);

// One pattern per pair of sets, longest ids first so 'fire-attack' wins over 'fire'.
const skillPatterns = new Map<string, RegExp>();

function toHide(hidden: ReadonlySet<string>, known: ReadonlySet<string>): HiddenSkills {
  if (hidden.size === 0) return NO_HIDDEN_SKILLS;
  const sorted = (ids: Iterable<string>) => [...ids].sort((a, b) => b.length - a.length || (a < b ? -1 : a > b ? 1 : 0));
  const short = sorted(hidden);
  const shorter = tokenPattern(short);
  const longer = sorted([...known].filter((id) => !hidden.has(id) && shorter.test(id)));
  const key = `${short.join('|')}>${longer.join('|')}`;
  let pattern = skillPatterns.get(key);
  if (!pattern) {
    if (skillPatterns.size >= 256) skillPatterns.clear();
    skillPatterns.set(key, (pattern = tokenPattern(sorted([...short, ...longer]), 'g')));
  }
  return { ids: hidden, key, pattern };
}

// `text` with each hidden skill replaced by 'hidden' where it stands as a whole token of its own.
function maskInString(text: string, skills: HiddenSkills): string {
  return text.replace(skills.pattern, (id) => (skills.ids.has(id) ? HIDDEN_GENERAL_ID : id));
}

// `value` with every mention of `skills` (as a skill, ability or conversion id, inside an id, an `acted`
// ability key, a use counter key or a turn flag) replaced by 'hidden'. A skill, ability or conversion id is
// compared whole. `ofHidden`: `value` belongs to a hidden owner, whose conversions name it by ids of their own.
function maskSkills<T>(value: T, skills: HiddenSkills, ofHidden = false): T {
  if (skills.ids.size === 0) return value;
  if (Array.isArray(value)) return value.map((v) => maskSkills(v, skills, ofHidden)) as T;
  if (value === null || typeof value !== 'object') return value;
  // An owner says whose the rest is (UsedCard.via, a step and its data).
  const owner = (value as { owner?: Partial<GeneralOwner> }).owner;
  const hiddenOwner = owner?.kind ? owner.kind === 'general' && typeof owner.skillId === 'string' && skills.ids.has(owner.skillId) : ofHidden;
  const maskField = (k: string, v: unknown): unknown => {
    if (typeof v === 'string') {
      if (SKILL_ID_KEYS.has(k)) return skills.ids.has(v) || (hiddenOwner && k === 'conversionId') ? HIDDEN_GENERAL_ID : v;
      if (IDENTITY_KEYS.has(k)) return v;
      return TOKEN_KEYS.has(k) || k.endsWith('Id') ? maskInString(v, skills) : v;
    }
    if (k === 'acted' && Array.isArray(v)) return v.map((x) => (typeof x === 'string' ? maskInString(x, skills) : maskSkills(x, skills, hiddenOwner)));
    return maskSkills(v, skills, hiddenOwner);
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
  if (selection.seatId !== viewerSeatId) {
    // That there are bars at all would tell that it holds a barred card.
    const { barred: _bars, ...rest } = masked;
    return hideCardIds(rest, hidden);
  }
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
  // How many skills a face-down General has lost, never which.
  const lostSkills = seat.lostSkills?.map((l) => (seat.generals![l.slot]?.revealed ? l : { ...l, skillId: HIDDEN_GENERAL_ID }));
  return {
    ...rest,
    ...(forms && holderShown ? { forms: maskHeld(forms) } : {}),
    ...(lostSkills ? { lostSkills } : {}),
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

// The skills of another seat's hidden Generals that `viewerSeatId` must not
// learn: those the log, a pending decision, the queue or `extra` mention.
// One set per state and viewer, for the log and every pending field alike.
function hiddenSkillsFor(state: GameState, viewerSeatId: string, extra: readonly unknown[] = []): HiddenSkills {
  // Nothing to hide when every other seat's Generals are shown (or it has none yet).
  const anyHidden = state.seats.some((s) => s.id !== viewerSeatId && !!s.generals && (!allRevealed(s.generals) || isMaskedPick(s, viewerSeatId, state)));
  if (!anyHidden) return NO_HIDDEN_SKILLS;
  const values = [...state.log, state.pendingResponse, state.pendingChoice, state.pendingSelection, state.pendingArrangement, state.judgmentView, state.resolutionQueue, ...extra];
  const { hidden, known } = skillIdsIn(values, state, viewerSeatId);
  return toHide(hidden, known);
}

// Each event's masking per set of hidden skills (events are immutable and shared between log copies).
const maskedEvents = new WeakMap<EngineEvent, Map<string, EngineEvent>>();

// A skill gained by a face-up General is public (the seat and the turn show it), also when a hidden General has the same one:
// 'hidden' in its place would tell that he does. So is one a player gained for themselves.
const isPublicGain = (event: EngineEvent, state: GameState): boolean => {
  if (event.kind !== 'SkillGainedEvent') return false;
  const seat = state.seats.find((s) => s.id === event.seatId);
  return !!seat?.generals?.[event.slot]?.revealed || heldByPlayer(seat, event.slot, event.skillId);
};

// `events` with `skills` read 'hidden', or `events` itself when there is nothing to hide. Never changes them.
function maskEvents(events: readonly EngineEvent[], skills: HiddenSkills, state: GameState): readonly EngineEvent[] {
  if (skills.ids.size === 0) return events;
  return events.map((event) => {
    if (isPublicGain(event, state)) return event;
    let byKey = maskedEvents.get(event);
    if (!byKey) maskedEvents.set(event, (byKey = new Map()));
    let masked = byKey.get(skills.key);
    if (!masked) byKey.set(skills.key, (masked = maskSkills(event, skills)));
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

type CardPick = Extract<EngineEvent, { kind: 'SelectionMadeEvent' }>;
const isCardPick = (event: EngineEvent): event is CardPick => event.kind === 'SelectionMadeEvent' && event.of === 'cards';

// Each pick with some of its cards hidden, per set of ids it is left with (events are immutable and shared between log copies).
const maskedPicks = new WeakMap<EngineEvent, Map<string, EngineEvent>>();

// `events` with the id of every card in `hidden` that a seat picked read 'hidden', as a pending
// selection hides it; how many it picked stays. `events` itself when there is nothing to hide.
function hidePickedCards(events: readonly EngineEvent[], hidden: ReadonlySet<string>): readonly EngineEvent[] {
  let out: EngineEvent[] | null = null;
  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    if (!isCardPick(event) || !event.ids.some((id) => hidden.has(id))) continue;
    const ids = event.ids.map((id) => (hidden.has(id) ? HIDDEN_CARD_ID : id));
    const key = ids.join('|');
    let byIds = maskedPicks.get(event);
    if (!byIds) maskedPicks.set(event, (byIds = new Map()));
    let masked = byIds.get(key);
    if (!masked) byIds.set(key, (masked = { ...event, ids }));
    (out ??= [...events])[i] = masked;
  }
  return out ?? events;
}

// `events` as the viewer may see them: the one way out for the log of a view and for the events sent beside it.
function redactLog(events: readonly EngineEvent[], state: GameState, viewerSeatId: string, hidden: ReadonlySet<string>, skills: HiddenSkills): EngineEvent[] {
  return maskEvents(hidePickedCards(hideSecretMoves(events, state, viewerSeatId), hidden), skills, state) as EngineEvent[];
}

// `events` (usually a slice of `state.log`) as `viewerSeatId` may see them,
// masked with the same hidden skills and cards as its view of `state`: a copy; the
// events passed in are never changed.
export function redactEventsForSeat(state: GameState, events: readonly EngineEvent[], viewerSeatId: string): EngineEvent[] {
  // Only a pick of cards needs the hidden cards.
  const hidden = events.some(isCardPick) ? hiddenInstanceIds(state, viewerSeatId, shownToViewer(state, viewerSeatId)) : new Set<string>();
  return [...redactLog(events, state, viewerSeatId, hidden, hiddenSkillsFor(state, viewerSeatId, events))];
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
    log: redactLog(state.log, state, viewerSeatId, hidden, skills),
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
