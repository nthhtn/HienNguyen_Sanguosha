import { generalInstances, isFaceUpZone, printedGeneralId, redactEventsForSeat, redactStateForSeat } from 'engine';
import type { CardInstance, ContentRegistry, EngineEvent, GameState, Seat } from 'engine';

const HIDDEN = 'hidden';

// General ids `viewerSeatId` must not learn: other seats' face-down Generals,
// the spare Generals they hold (bar the chosen one), other seats' selection
// candidates, and the Generals nobody was dealt. With no viewer (the shared
// log), every seat's. With `gameOver`, the seats' own Generals are public and
// not counted; their spare Generals still are.
export function secretGeneralIds(state: GameState, viewerSeatId: string | null, gameOver = false): Set<string> {
  const ids = new Set<string>();
  for (const seat of state.seats) {
    if (seat.id === viewerSeatId) continue;
    if (seat.generals && !gameOver) {
      for (const general of generalInstances(seat.generals)) if (!general.revealed) ids.add(general.generalDefinitionId);
    }
    for (const id of seat.forms?.held ?? []) if (id !== seat.forms?.chosen?.generalId) ids.add(id);
  }
  for (const [seatId, candidates] of Object.entries(state.generalSelection?.candidates ?? {})) {
    if (seatId !== viewerSeatId) candidates.forEach((id) => ids.add(id));
  }
  (state.spareGenerals ?? []).forEach((id) => ids.add(id));
  return ids;
}

// The real cards `viewerSeatId` can't see, by instance id: other seats' hands
// and secret piles and the draw pile, bar the cards it is arranging.
function hiddenCards(state: GameState, viewerSeatId: string): Map<string, CardInstance> {
  const shown = new Set(state.pendingArrangement?.seatId === viewerSeatId ? state.pendingArrangement.cardInstanceIds : []);
  const hidden = new Map<string, CardInstance>();
  for (const zone of state.zones) {
    if (isFaceUpZone(zone) || ((zone.kind === 'hand' || zone.secret) && zone.ownerSeatId === viewerSeatId)) continue;
    for (const card of zone.cards) if (!shown.has(card.instanceId)) hidden.set(card.instanceId, card);
  }
  return hidden;
}

function isCardInstance(value: unknown): value is CardInstance {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Partial<CardInstance>;
  return typeof v.instanceId === 'string' && typeof v.definitionId === 'string' && typeof v.suit === 'string' && typeof v.rank === 'number';
}

// Visits every value inside `value`, with a readable path for the report.
function walk(value: unknown, visit: (v: unknown, path: string) => void, path: string): void {
  visit(value, path);
  if (Array.isArray(value)) value.forEach((v, i) => walk(v, visit, `${path}[${i}]`));
  else if (value !== null && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, visit, `${path}.${k}`);
}

// What the viewer's own secret pending choice shows it (Ascertain's look at
// another seat's hand or hidden General): it may see those there, and only there.
function ownSecretLook(state: GameState, viewerSeatId: string): { cards: Set<string>; generals: Set<string> } {
  const choice = state.pendingChoice;
  const own = !!choice?.secret && choice.seatId === viewerSeatId;
  const shows = own ? choice!.options.flatMap((o) => (o.card ? [o.shows, { kind: 'card' as const, card: o.card }] : [o.shows])) : [];
  return {
    cards: new Set(shows.flatMap((s) => (s.kind === 'card' ? [s.card.instanceId] : []))),
    generals: new Set(shows.flatMap((s) => (s.kind === 'general' ? [s.generalId] : []))),
  };
}

// Where another seat's selection or choice, or the queue, names a hidden card by its bare id: the masked
// card keeps that id in its zone, so the viewer could tell which card is meant. The viewer's own decisions are not judged.
function findCardIdLeaks(view: object, cards: ReadonlyMap<string, CardInstance>, viewerSeatId: string): string[] {
  const { pendingSelection, pendingChoice, resolutionQueue } = view as Partial<GameState>;
  const leaks: string[] = [];
  const judge = (value: unknown, path: string): void =>
    walk(value, (v, at) => void (typeof v === 'string' && cards.has(v) && leaks.push(`${viewerSeatId}: ${at} names hidden card ${v}`)), path);
  if (pendingSelection && pendingSelection.seatId !== viewerSeatId) judge(pendingSelection, 'view.pendingSelection');
  if (pendingChoice && pendingChoice.seatId !== viewerSeatId) judge(pendingChoice, 'view.pendingChoice');
  judge(resolutionQueue, 'view.resolutionQueue');
  return leaks;
}

// What `view` (as sent to `viewerSeatId`) gives away that it must not.
export function findViewLeaks(state: GameState, view: object, viewerSeatId: string): string[] {
  const leaks: string[] = [];
  if ('rng' in view) leaks.push(`${viewerSeatId}: the view carries the RNG state`);
  if ('log' in view) leaks.push(`${viewerSeatId}: the view carries the log, which is sent separately`);
  // Once the game has a result every seat's Generals are public (the Victory window); spare Generals and the rest stay secret.
  const generals = secretGeneralIds(state, viewerSeatId, !!state.result);
  const cards = hiddenCards(state, viewerSeatId);
  const look = ownSecretLook(state, viewerSeatId);
  walk(
    view,
    (v, path) => {
      const inLook = path.startsWith('view.pendingChoice.');
      if (typeof v === 'string' && generals.has(v) && !(inLook && look.generals.has(v))) leaks.push(`${viewerSeatId}: ${path} names hidden General ${v}`);
      if (!isCardInstance(v)) return;
      const real = cards.get(v.instanceId);
      if (!real || (inLook && look.cards.has(v.instanceId))) return;
      if (v.definitionId !== HIDDEN) leaks.push(`${viewerSeatId}: ${path} shows hidden card ${v.instanceId} as ${v.definitionId}`);
      if (v.rank !== 0) leaks.push(`${viewerSeatId}: ${path} shows hidden card ${v.instanceId}'s rank ${v.rank}`);
      if ('alliance' in v) leaks.push(`${viewerSeatId}: ${path} tells that hidden card ${v.instanceId} has an alliance mark`);
      if (v.instanceId.includes(real.definitionId)) leaks.push(`${viewerSeatId}: ${path} hidden card id ${v.instanceId} names its card ${real.definitionId}`);
    },
    'view'
  );
  leaks.push(...findCardIdLeaks(view, cards, viewerSeatId));
  return leaks;
}

// Where `view` (as sent to, or built for, `viewerSeatId`) shows the mode role of another
// living seat whose role is not revealed: on that seat's own object (a `role` key beside its
// `id`), in a record that names the seat in another field beside its role (`{ seatId, role }`),
// in a `['seat-1', 'rebel']` pair, or under its seat id (a `{ 'seat-1': 'rebel' }` map). The viewer's own role, the
// Lord's (revealed from the start) and dead seats' (revealed) are public, and once the game
// has a result every role is.
export function findRoleLeaks(state: GameState, view: object, viewerSeatId: string): string[] {
  if (state.result) return [];
  const secret = new Map(
    state.seats.filter((s) => s.id !== viewerSeatId && s.role !== undefined && !s.roleRevealed && !s.eliminated).map((s) => [s.id, s.role as string])
  );
  if (secret.size === 0) return [];
  const leaks: string[] = [];
  walk(
    view,
    (v, path) => {
      // A [seat id, role] pair.
      if (Array.isArray(v)) {
        if (v.length === 2 && typeof v[0] === 'string' && secret.get(v[0]) === v[1]) leaks.push(`${viewerSeatId}: ${path} shows ${v[0]} as ${String(v[1])}`);
        return;
      }
      if (v === null || typeof v !== 'object') return;
      const record = v as Record<string, unknown>;
      if (typeof record['id'] === 'string' && secret.has(record['id']) && 'role' in record) {
        leaks.push(`${viewerSeatId}: ${path}.role shows ${record['id']} as ${String(record['role'])}`);
      }
      // A record that names the seat in another field (`seatId`, `ownerSeatId`, ...) and carries that seat's role.
      for (const [field, value] of Object.entries(record)) {
        if (field !== 'id' && typeof value === 'string' && secret.has(value) && record['role'] === secret.get(value)) {
          leaks.push(`${viewerSeatId}: ${path}.${field} shows ${value} as ${String(record['role'])}`);
        }
      }
      for (const [key, value] of Object.entries(record)) {
        if (secret.has(key) && secret.get(key) === value) leaks.push(`${viewerSeatId}: ${path}.${key} shows ${key} as ${value}`);
      }
    },
    'view'
  );
  return leaks;
}

// What `events`, as `viewerSeatId` gets them, give away, judged against `state`,
// the state right after them. General ids are judged for every seat: the log is shared.
// So is the id of a hidden card that a seat picked, for the viewer.
export function findEventLeaks(state: GameState, events: readonly EngineEvent[], viewerSeatId: string): string[] {
  const leaks: string[] = [];
  const cards = events.some((e) => e.kind === 'SelectionMadeEvent' && e.of === 'cards') ? hiddenCards(state, viewerSeatId) : new Map<string, CardInstance>();
  const generals = secretGeneralIds(state, null);
  const zones = new Map(state.zones.map((z) => [z.id, z]));
  events.forEach((event, i) => {
    walk(
      event,
      (v, path) => {
        if (typeof v === 'string' && generals.has(v)) leaks.push(`${viewerSeatId}: log ${event.kind}: ${path} names hidden General ${v}`);
      },
      `events[${i}]`
    );
    if (event.kind === 'SelectionMadeEvent' && event.of === 'cards') {
      for (const id of event.ids) if (cards.has(id)) leaks.push(`${viewerSeatId}: log SelectionMadeEvent: events[${i}].ids names hidden card ${id}`);
    }
    if (event.kind === 'CardMovedEvent' && event.card) {
      const zone = zones.get(event.toZoneId);
      // A secret pile's owner sees what goes into it, and everyone a card shown on its way to the bottom of the draw pile.
      if (zone && !event.insteadOf && !isFaceUpZone(zone) && !(zone.secret && zone.ownerSeatId === viewerSeatId)) {
        leaks.push(`${viewerSeatId}: log CardMovedEvent into ${event.toZoneId} shows ${event.card.definitionId}`);
      }
    }
  });
  return leaks;
}

// Reshuffled cards were face up in the discard pile: under their old ids,
// everyone would know the new draw pile's order and what each seat draws.
export function findReshuffleLeaks(prev: GameState, next: GameState): string[] {
  const events = next.log.slice(prev.log.length);
  if (!events.some((e) => e.kind === 'DiscardPileReshuffledEvent')) return [];
  const before = new Set(prev.zones.filter((z) => z.kind === 'discardPile').flatMap((z) => z.cards.map((c) => c.instanceId)));
  const inDrawPile = next.zones.filter((z) => z.kind === 'drawPile').flatMap((z) => z.cards.map((c) => c.instanceId));
  const drawn = events.flatMap((e) => (e.kind === 'CardsDrawnEvent' ? e.cardInstanceIds : []));
  return [...new Set([...inDrawPile, ...drawn])]
    .filter((id) => before.has(id))
    .map((id) => `reshuffled card ${id} kept the id it had in the discard pile`);
}

// The skill ids a General slot holds (one its player holds is public, and not the slot's): its General's, any it gained (for this turn too), and the Form it chose; and any it has lost alone. A Soldier's
// slot still counts the skills of the General it replaced: everyone saw that one before it was removed.
function slotSkillIds(state: GameState, seat: Seat, slot: 'main' | 'deputy', registry: ContentRegistry): string[] {
  const general = seat.generals?.[slot];
  if (!general) return [];
  return [
    ...(registry.generals.get(printedGeneralId(general))?.skills.map((s) => s.id) ?? []),
    ...(seat.gainedSkills ?? []).filter((g) => g.slot === slot && !g.ofPlayer).map((g) => g.skillId),
    ...(state.turn?.grantedSkills ?? []).filter((g) => g.seatId === seat.id && g.slot === slot).map((g) => g.skillId),
    ...(seat.lostSkills ?? []).filter((l) => l.slot === slot).map((l) => l.skillId),
    ...(seat.forms?.slot === slot && seat.forms.chosen ? [seat.forms.chosen.skillId] : []),
  ];
}

// Skill ids `viewerSeatId` must not learn: those of other seats' face-down
// General slots, bar any it can see anyway (its own, a shown General's, or one a player holds).
export function secretSkillIds(state: GameState, viewerSeatId: string, registry: ContentRegistry): Set<string> {
  const secret = new Set<string>();
  const seen = new Set<string>();
  for (const seat of state.seats) {
    for (const g of seat.gainedSkills ?? []) if (g.ofPlayer) seen.add(g.skillId);
    for (const slot of ['main', 'deputy'] as const) {
      const general = seat.generals?.[slot];
      if (!general) continue;
      const ids = slotSkillIds(state, seat, slot, registry);
      ids.forEach((id) => (seat.id === viewerSeatId || general.revealed ? seen : secret).add(id));
    }
  }
  seen.forEach((id) => secret.delete(id));
  return secret;
}

// Card and General identities, which may share an id with a skill (Dong Zhuo's Wine).
const IDENTITY_KEYS = new Set(['definitionId', 'generalDefinitionId', 'generalId']);
const SKILL_ID_KEYS = new Set(['skillId', 'abilityId', 'forAbilityId', 'conversionId']);

function wholeToken(ids: ReadonlySet<string>): RegExp | null {
  if (ids.size === 0) return null;
  const alternation = [...ids].sort((a, b) => b.length - a.length).map((id) => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return new RegExp(`(?<![a-z0-9])(?:${alternation})(?![a-z0-9])`);
}

// Visits every string inside `value`, object keys included, with the key it sits under.
function walkStrings(value: unknown, visit: (text: string, key: string, path: string) => void, path: string, key = ''): void {
  if (typeof value === 'string') visit(value, key, path);
  else if (Array.isArray(value)) value.forEach((v, i) => walkStrings(v, visit, `${path}[${i}]`, key));
  else if (value !== null && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) {
      // A card's `alliance` field is its mark, not the skill of that name (findViewLeaks judges the mark).
      if (!(k === 'alliance' && isCardInstance(value))) visit(k, '', `${path} key ${k}`);
      walkStrings(v, visit, `${path}.${k}`, k);
    }
}

// The ids that hold a hidden skill's id and yet name something else: a longer card id (Alliance Feast, the skill
// Alliance), and a longer skill or conversion id (Swift Raid, the skill Raid) that is not a hidden skill's own.
function longerIds(registry: ContentRegistry, secret: ReadonlySet<string>, pattern: RegExp): Set<string> {
  const skills = [...registry.generals.values()].flatMap((g) => g.skills).filter((s) => !secret.has(s.id));
  const ids = [...registry.cards.keys(), ...skills.flatMap((s) => [s.id, ...(s.conversions ?? []).map((c) => c.id)])];
  return new Set(ids.filter((id) => !secret.has(id) && pattern.test(id)));
}

// Where `view` and `events` (both as sent to `viewerSeatId`) name a skill of
// another seat's face-down General, as a whole token in any string (bar card
// and General identities, which may share a skill's id: Dong Zhuo's Wine).
export function findSkillLeaks(state: GameState, view: object, events: readonly EngineEvent[], viewerSeatId: string, registry: ContentRegistry): string[] {
  const secret = secretSkillIds(state, viewerSeatId, registry);
  const pattern = wholeToken(secret);
  if (!pattern) return [];
  // Taken out before matching.
  const longer = wholeToken(longerIds(registry, secret, pattern));
  const leaks: string[] = [];
  const visit = (text: string, key: string, path: string) => {
    // A card's own id (a conversion's `as`, a rescue card) names the card, not the skill.
    if (IDENTITY_KEYS.has(key) || (registry.cards.has(text) && !SKILL_ID_KEYS.has(key))) return;
    const hit = (longer ? text.replace(new RegExp(longer, 'g'), '') : text).match(pattern);
    if (hit) leaks.push(`${viewerSeatId}: ${path} names hidden skill ${hit[0]} (${JSON.stringify(text)})`);
  };
  walkStrings(view, visit, 'view');
  events.forEach((event, i) => walkStrings(event, visit, `log ${event.kind} events[${i}]`));
  return leaks;
}

// Where `view` and `events` (both as sent to `viewerSeatId`) read 'hidden' for a skill of a General it sees face up: that
// would tell that a face-down General has the same skill.
export function findOverMaskedSkills(state: GameState, view: object, events: readonly EngineEvent[], viewerSeatId: string): string[] {
  // While seats still pick one General each, a pick is shown to nobody else.
  if (state.generalSelection?.generalsPerSeat === 1) return [];
  const faceUp = (owner: unknown): boolean => {
    const { seatId, slot } = (owner ?? {}) as { seatId?: unknown; slot?: unknown };
    const seat = state.seats.find((s) => s.id === seatId);
    return (slot === 'main' || slot === 'deputy') && !!seat?.generals?.[slot]?.revealed;
  };
  const masked = /(?<![a-z0-9])hidden(?![a-z0-9])/;
  const leaks: string[] = [];
  const judge = (v: unknown, path: string): void => {
    const report = (at: string) => void leaks.push(`${viewerSeatId}: ${at} hides a skill of a face-up General`);
    // An `acted` key or a use counter.
    const key = typeof v === 'string' ? /^([^:/]+)[:/](main|deputy)[:/]hidden(?![a-z0-9])/.exec(v) : null;
    if (key && faceUp({ seatId: key[1], slot: key[2] })) report(path);
    if (v === null || typeof v !== 'object') return;
    const o = v as Record<string, unknown> & Partial<Record<'owner' | 'reason' | 'sourceSkill', { owner?: unknown }>>;
    // Its own skill, or the skill of the owner beside it.
    if (faceUp(o)) for (const k of ['skillId', 'forAbilityId']) if (o[k] === HIDDEN) report(`${path}.${k}`);
    if (faceUp(o.owner)) for (const k of ['abilityId', 'conversionId']) if (o[k] === HIDDEN) report(`${path}.${k}`);
    // The id of a decision or window about it.
    if (faceUp(o.reason?.owner ?? o.sourceSkill?.owner) && typeof o['id'] === 'string' && masked.test(o['id'])) report(`${path}.id`);
  };
  walk(view, judge, 'view');
  events.forEach((event, i) => walk(event, judge, `log ${event.kind} events[${i}]`));
  return leaks;
}

// Where `view` (as sent to `viewerSeatId`) names a Soldier the viewer sees in no slot: the Soldier of a General still to be
// removed would tell that General's Kingdom and gender.
export function findSoldierLeaks(state: GameState, view: object, viewerSeatId: string, registry: ContentRegistry): string[] {
  const unseen = new Set([...registry.generals.values()].filter((g) => g.soldier).map((g) => g.id));
  for (const seat of state.seats) {
    for (const general of seat.generals ? generalInstances(seat.generals) : []) {
      if (general.revealed || seat.id === viewerSeatId) unseen.delete(general.generalDefinitionId);
    }
  }
  const pattern = wholeToken(unseen);
  if (!pattern) return [];
  const leaks: string[] = [];
  walkStrings(view, (text, _key, path) => {
    const hit = text.match(pattern);
    if (hit) leaks.push(`${viewerSeatId}: ${path} names Soldier ${hit[0]}, who is in no place the seat can see`);
  }, 'view');
  return leaks;
}

// Every leak one step (prev → next) causes, for every seat. With `registry`,
// also every hidden skill id a seat's view or its share of the new events names,
// and every Soldier its view names too early.
export function findStepLeaks(prev: GameState, next: GameState, registry?: ContentRegistry): string[] {
  const leaks: string[] = [];
  const events = next.log.slice(prev.log.length);
  for (const seat of next.seats) {
    const { rng, log, ...view } = redactStateForSeat(next, seat.id);
    const sent = redactEventsForSeat(next, events, seat.id);
    leaks.push(...findViewLeaks(next, view, seat.id));
    leaks.push(...findEventLeaks(next, sent, seat.id), ...findOverMaskedSkills(next, view, sent, seat.id));
    if (registry) leaks.push(...findSkillLeaks(next, view, sent, seat.id, registry), ...findSoldierLeaks(next, view, seat.id, registry));
  }
  leaks.push(...findReshuffleLeaks(prev, next));
  return leaks;
}
