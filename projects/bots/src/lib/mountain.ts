import { baseSkillId, isKingdomWarsGeneralId } from 'content';
import type { ContentRegistry, GameState, PendingChoice, PendingSelection, Seat } from 'engine';
import { cardCountsAs, heldByPlayer, isInPlay, skillsInPlay } from 'engine';
import { reaches } from './fire';
import { equipmentForAllies, handCards, isAlly, keepRank, leastUseful, mayHarm, ownCards, rankHarmTargets, takenWhenWorn, TargetRanker } from './helpers';

// The stage 11 spec's bot rules for the Mountain skills.

const others = (view: GameState, me: Seat) => view.seats.filter((s) => isInPlay(s) && s.id !== me.id);
const handSize = (view: GameState, seat: Seat) => view.zones.find((z) => z.id === seat.hand.zoneId)?.cards.length ?? 0;
const ours = (view: GameState, me: Seat, seat: Seat) => seat.id === me.id || isAlly(me, seat, view);
const zoneOf = (view: GameState, zoneId: string) => view.zones.find((z) => z.id === zoneId);
const seatsOf = (view: GameState, choice: PendingChoice) =>
  choice.options.flatMap((o) => (o.shows.kind === 'seat' ? [view.seats.find((s) => s.id === (o.shows as { seatId: string }).seatId)!] : []));

export interface BotMove { from: string; to: string; cardId: string }

// Seat order as it is: the legacy order of Clever Change's seats.
const asListed = () => 0;

// Clever Change's Play Phase move: a delayed Tool off our side onto a non-ally
// not holding one of that name, else a worn card off a non-ally onto our side
// where its slot is free. Given a ranker, the non-ally is the best attackable
// one (rule E1); without, the first in seat order.
export function bestMove(view: GameState, me: Seat, registry: ContentRegistry, rank?: TargetRanker): BotMove | null {
  const living = view.seats.filter((s) => isInPlay(s));
  const foes = rankHarmTargets(view, me, living.filter((s) => !ours(view, me, s)).map((s) => s.id), rank, asListed);
  for (const from of living.filter((s) => ours(view, me, s))) {
    const judged = zoneOf(view, from.judgment.zoneId);
    for (const card of judged?.cards ?? []) {
      const name = cardCountsAs(judged!, card);
      const to = foes.find((s) => {
        const there = zoneOf(view, s.judgment.zoneId);
        return !(there?.cards ?? []).some((d) => cardCountsAs(there!, d) === name);
      });
      if (to) return { from: from.id, to: to.id, cardId: card.instanceId };
    }
  }
  const slotOf = (definitionId: string) => registry.cards.get(definitionId)?.equipSlot;
  for (const from of foes) {
    for (const card of zoneOf(view, from.equipped.zoneId)?.cards ?? []) {
      const slot = slotOf(card.definitionId);
      const to = slot && living.find((s) => ours(view, me, s) && !(zoneOf(view, s.equipped.zoneId)?.cards ?? []).some((w) => slotOf(w.definitionId) === slot));
      if (to) return { from: from.id, to: to.id, cardId: card.instanceId };
    }
  }
  return null;
}

// Zuo Ci's preference among Form skills: ones the bots can play, best first.
const FORM_PREFERENCE = ['brave-gesture', 'gathering-wisdom', 'astrology', 'kindness', 'reconsider', 'pleasure', 'lament', 'instigate'];

// The Lament's source, read off the ask's Use effects (the step it will queue).
function lamentSource(choice: PendingChoice): string | undefined {
  // A hidden owner's ask reveals first: the skill's step is not always the first effect.
  const step = choice.options.find((o) => o.id === 'use')?.effects.find((e) => e.kind === 'SkillStepEffect') as { data?: Record<string, unknown> } | undefined;
  return step?.data?.['source'] as string | undefined;
}

export function wantsMountain(view: GameState, me: Seat, choice: PendingChoice, registry: ContentRegistry, rank?: TargetRanker): boolean | null {
  const reason = choice.reason;
  if (reason.kind !== 'ability') return null;
  switch (baseSkillId(reason.abilityId)) {
    case 'military-farm':
    case 'incarnation':
    case 'stubborn':
    case 'breaking-links':
      return true;
    // Complete Kill by the turn costs a token: only with plenty.
    case 'complete-kill-turn':
      return (me.marks?.['endurance'] ?? 0) >= 3;
    case 'decentralization':
      return handCards(view, me).length > 3;
    case 'lament': {
      const victim = view.seats.find((s) => s.id === reason.targetSeatId);
      const source = view.seats.find((s) => s.id === lamentSource(choice));
      // Good for its own side; a club or spade must not land on an ally.
      return !!victim && ours(view, me, victim) && (!source || source.id === victim.id || !ours(view, me, source));
    }
    case 'clever-change': {
      // Draw: two non-allies with hands worth taking from. Play: a move that helps. Never Judgment or Discard.
      if (view.phase === 'Draw') return others(view, me).filter((s) => mayHarm(view, me, s, rank) && handSize(view, s) >= 2).length >= 2;
      if (view.phase === 'Play') return bestMove(view, me, registry, rank) !== null;
      return false;
    }
    default:
      return null;
  }
}

const playsKingdomWars = (me: Seat): boolean => !!me.generals && isKingdomWarsGeneralId(me.generals.main.generalDefinitionId);

export function wantsMountainActive(view: GameState, me: Seat, skillId: string, registry: ContentRegistry, rank?: TargetRanker): boolean | null {
  switch (baseSkillId(skillId)) {
    case 'instigate':
      // Kingdom Wars: when it can take a Sha (a Shan, or 3 HP), at a foe that reaches it and has a card to lose.
      if (playsKingdomWars(me)) {
        const braced = me.combinedHp >= 3 || handCards(view, me).some((c) => c.definitionId === 'shan');
        return braced && others(view, me).some((s) => mayHarm(view, me, s, rank) && ownCards(view, s).length > 0 && reaches(view, s, me, registry));
      }
      return others(view, me).some((s) => mayHarm(view, me, s, rank) && handSize(view, s) <= 1);
    case 'direct-instruction':
      return equipmentForAllies(view, me, registry).length > 0;
    default:
      return null;
  }
}

export function mountainChoice(view: GameState, me: Seat, choice: PendingChoice, registry: ContentRegistry, rank?: TargetRanker): string | null {
  if (choice.reason.kind !== 'ability') return null;
  const seats = seatsOf(view, choice);
  const ally = seats.find((s) => s.id !== me.id && isAlly(me, s, view));
  switch (baseSkillId(choice.reason.abilityId)) {
    // Kingdom Wars Sorrow (Heartbroken's variant): the killer's General with more skills it can see, Main on a tie.
    case 'heartbroken': {
      const killer = choice.reason.targetSeatId;
      const count = (slot: string) => (killer ? skillsInPlay(view, killer, registry, true).filter((x) => x.owner.slot === slot && !heldByPlayer(view.seats.find((s) => s.id === killer), x.owner.slot, x.skill.id)).length : 0);
      return choice.options.reduce<string | null>((best, o) => (best === null || count(o.id) > count(best) ? o.id : best), null);
    }
    case 'insurrection':
    case 'follow-the-master':
      return choice.options.some((o) => o.id === 'recover') ? 'recover' : null;
    case 'incarnation': {
      const skillOf = (id: string) => id.split('/')[1];
      const best = FORM_PREFERENCE.find((skill) => choice.options.some((o) => baseSkillId(skillOf(o.id)) === skill));
      return (choice.options.find((o) => baseSkillId(skillOf(o.id)) === best) ?? choice.options[0])?.id ?? null;
    }
    case 'decentralization': {
      const allies = seats.filter((s) => s.id !== me.id && isAlly(me, s, view)).sort((a, b) => handSize(view, b) - handSize(view, a) || a.index - b.index);
      const foes = seats.filter((s) => !isAlly(me, s, view)).sort((a, b) => handSize(view, a) - handSize(view, b) || a.index - b.index);
      return (allies[0] ?? foes[0] ?? seats[0])?.id ?? null;
    }
    case 'direct-instruction':
      return (ally ?? seats[0])?.id ?? null;
    case 'clever-change': {
      const move = bestMove(view, me, registry, rank);
      const cardOptions = choice.options.every((o) => o.shows.kind === 'card');
      const want = move ? (cardOptions ? move.cardId : move.to) : null;
      return (choice.options.find((o) => o.id === want) ?? choice.options[0])?.id ?? null;
    }
    case 'stubborn': {
      // Give back the least useful of the discarded cards.
      const ids = choice.options.map((o) => o.id);
      return leastUseful(view, registry, ids)[0] ?? null;
    }
    default:
      return null;
  }
}

export function mountainSelection(view: GameState, me: Seat, selection: PendingSelection, registry: ContentRegistry, rank?: TargetRanker): string[] | 'cancel' | null {
  if (selection.reason.kind !== 'ability') return null;
  const eligible = selection.eligibleIds;
  const step = selection.then.kind === 'skill-step' ? selection.then.step.step : null;
  // Eligible non-allies to harm (rule E1): given a ranker, attackable ones best first; else the fullest hands
  // first (`most`) or the emptiest first.
  const foesByHand = (order: 'most' | 'fewest') =>
    rankHarmTargets(
      view, me, eligible.filter((id) => { const s = view.seats.find((x) => x.id === id); return !!s && !isAlly(me, s, view); }), rank,
      (a, b) => (order === 'most' ? handSize(view, b) - handSize(view, a) : handSize(view, a) - handSize(view, b)) || a.index - b.index,
    );
  switch (baseSkillId(selection.reason.abilityId)) {
    case 'clever-change': {
      if (selection.of === 'cards') return leastUseful(view, registry, eligible).slice(0, 1);
      if (step === 'draw-take') {
        const foes = foesByHand('most').slice(0, 2).map((s) => s.id);
        return foes.length > 0 ? foes : [eligible[0]];
      }
      const move = bestMove(view, me, registry, rank);
      return [move && eligible.includes(move.from) ? move.from : eligible[0]];
    }
    case 'pleasure': {
      // Pay only with a card it can spare (ranked below Shan).
      const spare = leastUseful(view, registry, eligible).filter((id) => keepRank(view, registry, id) < 3);
      return spare.length > 0 ? [spare[0]] : 'cancel';
    }
    case 'decentralization':
      return leastUseful(view, registry, eligible).slice(0, 1);
    case 'lament': {
      // The payment (cancel when only a Shan or Peach would go) or the club discard (it must pick).
      const least = leastUseful(view, registry, eligible).slice(0, selection.min);
      if (least.length === 0) return 'cancel';
      if (selection.then.kind === 'discard') return least;
      return keepRank(view, registry, least[0]) < 3 ? [least[0]] : 'cancel';
    }
    // The first card; if another player would take that one off whoever wore it, the first an ally can keep.
    case 'direct-instruction': {
      const cards = handCards(view, me);
      if (!takenWhenWorn(view, me, cards.find((c) => c.instanceId === eligible[0])?.definitionId, registry)) return eligible.slice(0, 1);
      const kept = equipmentForAllies(view, me, registry).find((c) => eligible.includes(c.instanceId));
      return [kept?.instanceId ?? eligible[0]];
    }
    case 'instigate': {
      const foes = foesByHand('fewest');
      const losing = playsKingdomWars(me) ? foes.find((s) => ownCards(view, s).length > 0) : undefined;
      if (losing) return [losing.id];
      return foes.length > 0 ? [foes[0].id] : 'cancel';
    }
    default:
      return null;
  }
}
