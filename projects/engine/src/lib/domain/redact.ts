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
  // `acted`: only such a key, so the owner has had its say, and nothing it is doing is left here. `placed`: a place and a
  // skill with no owner object (a skill gained): it hides no id by itself.
  as?: 'acted' | 'placed';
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

// A place and a skill of its own, with no owner object: a skill gained, lost or granted, or a General revealed for one.
function placedOwner(value: object): GeneralOwner | null {
  const v = value as Partial<Record<'kind' | 'seatId' | 'slot' | 'skillId' | 'forAbilityId', unknown>>;
  if (v.kind === 'general') return null;
  const owner = { kind: 'general' as const, seatId: v.seatId, slot: v.slot, skillId: v.skillId ?? v.forAbilityId } as Partial<GeneralOwner>;
  return isGeneralOwner(owner) ? owner : null;
}

// What a value says about skills: the General skill owners it mentions, and every skill id it names by a field of its own.
interface SkillMentions {
  owners: OwnerMention[];
  ids: Set<string>;
}

function skillMentions(value: unknown, found: SkillMentions = { owners: [], ids: new Set() }): SkillMentions {
  const add = (owner: GeneralOwner, ids: string[], as?: OwnerMention['as']) => {
    found.owners.push({ owner, ids, ...(as ? { as } : {}) });
    [owner.skillId, ...ids].forEach((id) => found.ids.add(id));
  };
  if (Array.isArray(value)) value.forEach((v) => skillMentions(v, found));
  else if (value !== null && typeof value === 'object') {
    if (isGeneralOwner(value as Partial<GeneralOwner>)) add(value as GeneralOwner, []);
    const placed = placedOwner(value);
    if (placed) add(placed, [], 'placed');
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
      if (actor) add(actor, [], 'acted');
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

const placeOf = (owner: { seatId: string; slot: string }): string => `${owner.seatId}:${owner.slot}`;

// When the log last turned each place's General face down, and when it first says that each place gained each skill. An
// index is a place in the log; what is pending or queued comes after all of it.
interface LogFacts {
  turnedDown: ReadonlyMap<string, number>;
  gainedAt: ReadonlyMap<string, number>;
}

const NOW = Infinity;

// A log is never changed, and every seat reads the same one, so each is walked once.
const logFacts = new WeakMap<readonly EngineEvent[], LogFacts>();

function factsOf(log: readonly EngineEvent[]): LogFacts {
  let facts = logFacts.get(log);
  if (!facts) {
    const turnedDown = new Map<string, number>();
    const gainedAt = new Map<string, number>();
    for (let i = 0; i < log.length; i++) {
      const event = log[i];
      if (event.kind === 'GeneralHiddenEvent') turnedDown.set(placeOf(event), i);
      else if (event.kind === 'SkillGainedEvent') {
        const key = `${placeOf(event)}:${event.skillId}`;
        if (!gainedAt.has(key)) gainedAt.set(key, i);
      }
    }
    logFacts.set(log, (facts = { turnedDown, gainedAt }));
  }
  return facts;
}

// What one viewer may know of who has which skill, over the whole log.
interface Viewer extends LogFacts {
  // The seats by id, and for each whether the viewer sees the General in each place: its own, or a face-up one.
  places: ReadonlyMap<string, { seat: Seat; main: boolean; deputy: boolean }>;
}

function viewerOf(state: GameState, seatId: string): Viewer {
  const places = new Map(
    state.seats.map((seat) => {
      const masked = isMaskedPick(seat, seatId, state);
      // A place with no General in it has nothing to hide.
      const seen = (slot: 'main' | 'deputy') => seat.id === seatId || !seat.generals?.[slot] || (seat.generals[slot]!.revealed && !masked);
      return [seat.id, { seat, main: seen('main'), deputy: seen('deputy') }] as const;
    })
  );
  return { places, ...factsOf(state.log) };
}

// Whether the viewer may read that `owner` has its skill, in what stands at `index`: its own General's, a face-up one's,
// or one its player held by then (it says nothing about the General in its slot; an ask from before he held it does).
function isPublicOwner(owner: GeneralOwner, viewer: Viewer, index: number): boolean {
  const place = viewer.places.get(owner.seatId);
  if (!place || place[owner.slot]) return true;
  return heldByPlayer(place.seat, owner.slot, owner.skillId) && index >= (viewer.gainedAt.get(`${placeOf(owner)}:${owner.skillId}`) ?? 0);
}

// What `values` say about skills, for one viewer.
interface SkillsSeen {
  // The skill ids of other seats' hidden Generals, which the viewer mustn't learn.
  hidden: Set<string>;
  // Every skill id mentioned.
  known: Set<string>;
  // The ids a General in plain sight has, each with the last time a General who has it and is hidden now was turned face
  // down (-1: never): a mention after that with no owner beside it can only be of the one in plain sight.
  open: Map<string, number>;
}

// `lists`: values beside the place of the first of each list in the log. Each value is walked once and remembered, so
// pass immutable data only.
function skillIdsIn(lists: readonly { values: readonly unknown[]; from: number }[], viewer: Viewer): SkillsSeen {
  const hidden = new Set<string>();
  const known = new Set<string>();
  const open = new Map<string, number>();
  const turnedDown = new Map<string, number>();
  const read = (value: unknown, index: number): void => {
    const mentions = mentionsOf(value);
    if (mentions === NO_MENTIONS) return;
    for (const id of mentions.ids) known.add(id);
    for (const { owner, ids, as } of mentions.owners) {
      if (isPublicOwner(owner, viewer, index)) {
        for (const id of [owner.skillId, ...ids]) open.set(id, -1);
        continue;
      }
      if (as === 'placed') continue;
      const last = viewer.turnedDown.get(placeOf(owner)) ?? -1;
      for (const id of [owner.skillId, ...ids]) {
        hidden.add(id);
        if (last > (turnedDown.get(id) ?? -1)) turnedDown.set(id, last);
      }
    }
  };
  for (const { values, from } of lists) values.forEach((value, i) => read(value, from + i));
  for (const id of open.keys()) {
    if (hidden.has(id)) open.set(id, turnedDown.get(id) ?? -1);
    else open.delete(id);
  }
  return { hidden, known, open };
}

const SKILL_ID_KEYS = new Set(['skillId', 'abilityId', 'forAbilityId', 'conversionId']);
// Card and General identities: never skill tokens, though a skill may share an id with a card (Dong Zhuo's Wine).
const IDENTITY_KEYS = new Set(['definitionId', 'generalDefinitionId', 'generalId']);
// Free strings that may hold a skill id as a token: ids, use counter keys (and a give's tally), turn flags.
const TOKEN_KEYS = new Set(['id', 'key', 'flag', 'tally']);

// The skills to hide from one viewer. `pattern` finds them in a composite string, and also each longer known id
// that holds one of them ('strong-wine' while 'wine' is hidden), so that it is passed over whole. `key` names the pair.
// `open`: those of them that a General in plain sight has too (SkillsSeen.open). Hiding such an id where it is his would
// tell that a hidden General has it.
interface HiddenSkills {
  ids: ReadonlySet<string>;
  key: string;
  pattern: RegExp;
  open: ReadonlyMap<string, number>;
  viewer: Viewer | null;
}

const NO_IDS: ReadonlySet<string> = new Set();
const NO_HIDDEN_SKILLS: HiddenSkills = { ids: NO_IDS, key: '', pattern: /(?!)/g, open: new Map(), viewer: null };

// A whole token: hyphens, '/' and ':' are boundaries, so 'fire' stands in 'ask-fire-1' but not in 'firewall'.
const tokenPattern = (ids: readonly string[], flags?: string): RegExp =>
  new RegExp(`(?<![a-z0-9])(?:${ids.map((id) => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![a-z0-9])`, flags);

// One pattern per pair of sets, longest ids first so 'fire-attack' wins over 'fire'.
const skillPatterns = new Map<string, RegExp>();

function toHide({ hidden, known, open }: SkillsSeen, viewer: Viewer): HiddenSkills {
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
  return { ids: hidden, key, pattern, open, viewer };
}

// The General whose skill an object is about: itself, its `owner`, the one of its reason, window or reader, or a place and
// a skill of its own (a skill gained or lost, a General revealed for one). Null when it names none.
function ownerOf(value: object): GeneralOwner | null {
  if (isGeneralOwner(value as Partial<GeneralOwner>)) return value as GeneralOwner;
  const v = value as { owner?: Partial<GeneralOwner> } & Partial<Record<'sourceSkill' | 'reason' | 'reader', { owner?: Partial<GeneralOwner> } | null>>;
  for (const owner of [v.owner, v.sourceSkill?.owner, v.reason?.owner, v.reader?.owner]) if (isGeneralOwner(owner)) return owner;
  return placedOwner(value);
}

// What a mask reads a value with. `index`: where it stands in the log. `open`: the hidden ids left alone here.
// `ofHidden`: it belongs to a hidden owner, and `ofOpen`, to one in plain sight, whose conversions have ids of their own.
interface MaskScope {
  index: number;
  open: ReadonlySet<string>;
  ofHidden?: true;
  ofOpen?: true;
}

// The conversion ids anywhere inside `value`, which an id beside it may be made from (a pick's, 'convert-<conversion>-…').
function conversionIdsIn(value: unknown, found: string[] = []): string[] {
  if (Array.isArray(value)) value.forEach((v) => conversionIdsIn(v, found));
  else if (value !== null && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) {
      if (k === 'conversionId' && typeof v === 'string') found.push(v);
      else conversionIdsIn(v, found);
    }
  return found;
}

// The scope of what belongs to `owner`, inside `outer`.
function scopeOf(owner: GeneralOwner, value: object, skills: HiddenSkills, outer: MaskScope): MaskScope {
  const { index } = outer;
  // A skill given to a player is public whoever stands in the place.
  const toPlayer = (value as { ofPlayer?: true }).ofPlayer;
  if (!toPlayer && !isPublicOwner(owner, skills.viewer!, index)) return { index, open: NO_IDS, ofHidden: true };
  return { index, open: new Set([...outer.open, owner.skillId, ...conversionIdsIn(value)]), ofOpen: true };
}

// `text` with each hidden skill replaced by 'hidden' where it stands as a whole token of its own.
function maskInString(text: string, skills: HiddenSkills, scope: MaskScope): string {
  return text.replace(skills.pattern, (id) => (skills.ids.has(id) && !isOpenIn(text, id, skills, scope) ? HIDDEN_GENERAL_ID : id));
}

// Whether the hidden `id` is left alone in `text`. An `acted` key or a use counter says whose it is itself:
// `<seatId>:<slot>:<skillId>`, `<seatId>/<slot>/<skillId>` and what follows.
function isOpenIn(text: string, id: string, skills: HiddenSkills, scope: MaskScope): boolean {
  const [, seatId, sep, slot, rest] = /^([^:/]+)([:/])(main|deputy)[:/](.+)$/.exec(text) ?? [];
  if (!seatId) return scope.open.has(id);
  const owner = { kind: 'general', seatId, slot, skillId: sep === ':' ? rest : rest.split(/[/@]/)[0] } as GeneralOwner;
  return isPublicOwner(owner, skills.viewer!, scope.index);
}

// `value` with every mention of `skills` (as a skill, ability or conversion id, inside an id, an `acted`
// ability key, a use counter key or a turn flag) replaced by 'hidden', but for those of a General in plain sight who has
// the same skill. A skill, ability or conversion id is compared whole.
function maskSkills<T>(value: T, skills: HiddenSkills, scope: MaskScope): T {
  if (skills.ids.size === 0) return value;
  if (Array.isArray(value)) return value.map((v) => maskSkills(v, skills, scope)) as T;
  if (value === null || typeof value !== 'object') return value;
  // An owner says whose the rest is (UsedCard.via, a step and its data).
  const owner = ownerOf(value);
  const worn = (value as { owner?: { kind?: string } }).owner?.kind === 'equipment';
  const inner = owner ? scopeOf(owner, value, skills, scope) : worn ? { index: scope.index, open: scope.open } : scope;
  const maskField = (k: string, v: unknown): unknown => {
    if (typeof v === 'string') {
      if (k === 'conversionId' && inner.ofHidden) return HIDDEN_GENERAL_ID;
      if (k === 'conversionId' && inner.ofOpen) return v;
      if (SKILL_ID_KEYS.has(k)) return skills.ids.has(v) && !inner.open.has(v) ? HIDDEN_GENERAL_ID : v;
      if (IDENTITY_KEYS.has(k)) return v;
      return TOKEN_KEYS.has(k) || k.endsWith('Id') ? maskInString(v, skills, inner) : v;
    }
    if (k === 'acted' && Array.isArray(v)) return v.map((x) => (typeof x === 'string' ? maskInString(x, skills, inner) : maskSkills(x, skills, inner)));
    return maskSkills(v, skills, inner);
  };
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, maskField(k, v)])) as T;
}

// The open ids in `value` that stand with no owner beside them: none that a hidden General is acting with here.
function openIn(value: unknown, skills: HiddenSkills, index: number): ReadonlySet<string> {
  if (skills.open.size === 0) return NO_IDS;
  const open = new Set<string>();
  for (const [id, since] of skills.open) if (since < index) open.add(id);
  for (const { owner, ids, as } of mentionsOf(value).owners) {
    if (as === 'acted' || isPublicOwner(owner, skills.viewer!, index)) continue;
    [owner.skillId, ...ids].forEach((id) => open.delete(id));
  }
  return open;
}

// `masked`, a pending decision or the queue (`value`) as the viewer may see it so far, without the hidden skills.
function maskPending<T>(masked: T, value: T, skills: HiddenSkills): T {
  return skills.ids.size === 0 ? masked : maskSkills(masked, skills, { index: NOW, open: openIn(value, skills, NOW) });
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
function hiddenSkillsFor(state: GameState, viewerSeatId: string, extra: readonly EngineEvent[] = []): HiddenSkills {
  // Nothing to hide when every other seat's Generals are shown (or it has none yet).
  const anyHidden = state.seats.some((s) => s.id !== viewerSeatId && !!s.generals && (!allRevealed(s.generals) || isMaskedPick(s, viewerSeatId, state)));
  if (!anyHidden) return NO_HIDDEN_SKILLS;
  const viewer = viewerOf(state, viewerSeatId);
  const pending = [state.pendingResponse, state.pendingChoice, state.pendingSelection, state.pendingArrangement, state.judgmentView, state.resolutionQueue];
  const lists = [
    { values: state.log, from: 0 },
    { values: extra, from: firstIndex(extra, state) },
    { values: pending, from: NOW },
  ];
  return toHide(skillIdsIn(lists, viewer), viewer);
}

// Where `events`, a slice of the log, begin in it; after all of it when they are no part of it.
function firstIndex(events: readonly EngineEvent[], state: GameState): number {
  const at = state.log.lastIndexOf(events[0]);
  return at < 0 ? state.log.length : at;
}

// Each event's masking per set of hidden skills and of what is left alone in it (events are immutable and shared between log copies).
const maskedEvents = new WeakMap<EngineEvent, Map<string, EngineEvent>>();

// `events`, the first of them at `from` in the log, with `skills` read 'hidden', or `events` itself when there is nothing
// to hide. Never changes them.
function maskEvents(events: readonly EngineEvent[], skills: HiddenSkills, from: number): readonly EngineEvent[] {
  if (skills.ids.size === 0) return events;
  // After `settled` every open id is open.
  const settled = Math.max(-1, ...skills.open.values());
  const allOpen = [skills.key, ...skills.open.keys()].join('<');
  return events.map((event, i) => {
    const index = from + i;
    // What decides the masking besides the hidden ids: who of its owners is in plain sight, and the open ids by then.
    let key = index > settled ? allOpen : skills.key;
    if (index <= settled) for (const [id, since] of skills.open) if (since < index) key += `<${id}`;
    for (const { owner } of mentionsOf(event).owners) key += isPublicOwner(owner, skills.viewer!, index) ? '+' : '-';
    let byKey = maskedEvents.get(event);
    if (!byKey) maskedEvents.set(event, (byKey = new Map()));
    let masked = byKey.get(key);
    if (!masked) byKey.set(key, (masked = maskSkills(event, skills, { index, open: openIn(event, skills, index) })));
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
function redactLog(events: readonly EngineEvent[], state: GameState, viewerSeatId: string, hidden: ReadonlySet<string>, skills: HiddenSkills, from = 0): EngineEvent[] {
  return maskEvents(hidePickedCards(hideSecretMoves(events, state, viewerSeatId), hidden), skills, from) as EngineEvent[];
}

// `events` (usually a slice of `state.log`) as `viewerSeatId` may see them,
// masked with the same hidden skills and cards as its view of `state`: a copy; the
// events passed in are never changed.
export function redactEventsForSeat(state: GameState, events: readonly EngineEvent[], viewerSeatId: string): EngineEvent[] {
  // Only a pick of cards needs the hidden cards.
  const hidden = events.some(isCardPick) ? hiddenInstanceIds(state, viewerSeatId, shownToViewer(state, viewerSeatId)) : new Set<string>();
  return [...redactLog(events, state, viewerSeatId, hidden, hiddenSkillsFor(state, viewerSeatId, events), firstIndex(events, state))];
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
    pendingResponse: maskPending(maskHiddenCards(hideSecrets(state.pendingResponse), hidden), state.pendingResponse, skills),
    ...(state.pendingChoice
      ? { pendingChoice: maskPending(redactPendingChoice(hideSecrets(state.pendingChoice), viewerSeatId, hidden), state.pendingChoice, skills) }
      : {}),
    ...(state.pendingSelection ? { pendingSelection: maskPending(redactPendingSelection(hideSecrets(state.pendingSelection), viewerSeatId, hidden), state.pendingSelection, skills) } : {}),
    ...(state.pendingArrangement ? { pendingArrangement: maskPending(state.pendingArrangement, state.pendingArrangement, skills) } : {}),
    ...(state.judgmentView ? { judgmentView: maskPending(state.judgmentView, state.judgmentView, skills) } : {}),
    ...(state.resolutionQueue ? { resolutionQueue: maskPending(hideCardIds(maskHiddenCards(hideSecrets(state.resolutionQueue), hidden), hidden), state.resolutionQueue, skills) } : {}),
  };
}
