import { baseSkillId, canBeChained, COMPETE_SHIFTS, competeAsked, equipSlotOf, isStrengthened, shiftedRank, strengthenedSkillIds, wouldStop } from 'content';
import type { CompeteShift } from 'content';
import type { Action, CardInstance, ContentRegistry, Effect, GameState, Judgment, PendingChoice, PendingSelection, Seat, CardPlayedEvent, Target } from 'engine';
import { barredPicks, cardsNeeded, colourOf, conversionCards, conversionsOf, findSkill, handCardBarred, isAway, isInPlay, isChained, sameAbilityOwner, usableHandCards, usedCardFrom, usedCardOf } from 'engine';
import { isEquipUpgrade } from './card-play';
import { generalDanger } from './danger';
import { expectedSha } from './exposure';
import { definitionIdOf, equipmentForAllies, fillSelection, givenByEitherGeneral, givenThisTurn, handCards, isAlly, keepRank, keepRankOfCard, leastUseful, lowestHpFirst, mayHarm, ownCards, isShaCard, pickWorth, rankHarmTargets, TargetRanker } from './helpers';
import { harmTargetsOf, targetWasted } from './waste';
import { HARMFUL_TOOLS } from './responses';
import { wantsWind, windChoice, windSelection } from './wind';
import { fireChoice, fireSelection, wantsFire, wantsFireActive } from './fire';
import { forestChoice, forestSelection, wantsForest, wantsForestActive } from './forest';
import { mountainChoice, mountainSelection, wantsMountain, wantsMountainActive } from './mountain';

// The General Skills spec's bot rules, skill by skill.

type UseSkill = Extract<Action, { kind: 'UseSkillAction' }>;
type UseConversion = Extract<Action, { kind: 'UseConversionAction' }>;

// Seats in play: a retreating seat (Hulao Gate) is out of play, as an eliminated one is.
const living = (view: GameState) => view.seats.filter((s) => isInPlay(s));
const equipCountOf = (view: GameState, seatId: string) => view.zones.find((z) => z.ownerSeatId === seatId && z.kind === 'equip')?.cards.length ?? 0;
const others = (view: GameState, me: Seat) => living(view).filter((s) => s.id !== me.id);
const hurt = (seat: Seat) => seat.combinedHp < seat.maxCombinedHp;
const byHighestHp = (seats: Seat[]) => [...seats].sort((a, b) => b.combinedHp - a.combinedHp || a.index - b.index);
// Seats between two seats round the table, over living seats (the physical distance, no mounts).
function ringDistance(view: GameState, a: Seat, b: Seat): number {
  const ring = living(view).sort((x, y) => x.index - y.index);
  const gap = Math.abs(ring.findIndex((s) => s.id === a.id) - ring.findIndex((s) => s.id === b.id));
  return Math.min(gap, ring.length - gap);
}
// Seats a Sha could not reach from `me` without help: not allies, beyond distance 1.
const farFoes = (view: GameState, me: Seat) => others(view, me).filter((s) => !isAlly(me, s, view) && ringDistance(view, me, s) > 1);
// Swift and Deadly's seats (rules E1, E3): the far foes, best first; given a ranker, only attackable ones the
// bot's first Sha in hand would not be wasted on.
function swiftTargets(view: GameState, me: Seat, registry: ContentRegistry, rank: TargetRanker | undefined, eligible?: readonly string[]): Seat[] {
  const sha = handCards(view, me).find((c) => isShaCard(registry, c.definitionId));
  const ids = farFoes(view, me)
    .filter((s) => !eligible || eligible.includes(s.id))
    .filter((s) => !rank || !targetWasted(view, me, sha ? usedCardOf(sha, registry) : null, s, registry))
    .map((s) => s.id);
  return rankHarmTargets(view, me, ids, rank, lowestHpFirst);
}
// Stabilize the Nation: the cards worth sending back to their owner's hand, best first. A hurt ally's Silver Lion heals it;
// a foe loses its armor or mount, or a weapon whose loss shortens its reach (which draws a card).
function returnable(view: GameState, me: Seat, registry: ContentRegistry): { seatId: string; cardId: string; value: number }[] {
  return others(view, me)
    .flatMap((s) =>
      (view.zones.find((z) => z.id === s.equipped.zoneId)?.cards ?? []).map((c) => {
        const slot = equipSlotOf(c.definitionId);
        const reaches = slot === 'weapon' && (registry.cards.get(c.definitionId)?.weaponRange ?? 1) > 1;
        const value = isAlly(me, s, view) ? (c.definitionId === 'silver-lion' && hurt(s) ? 4 : 0) : c.definitionId === 'silver-lion' && hurt(s) ? 0 : slot === 'armor' ? 3 : reaches ? 2 : slot === 'weapon' ? 0 : 1;
        return { seatId: s.id, cardId: c.instanceId, value };
      }),
    )
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value);
}
const handSize = (view: GameState, seat: Seat) => view.zones.find((z) => z.id === seat.hand.zoneId)?.cards.length ?? 0;

// A seat's gender as the table sees it: Main's while revealed, else Deputy's, else none.
export function genderOf(seat: Seat, registry: ContentRegistry): 'male' | 'female' | null {
  const generals = seat.generals;
  if (!generals) return null;
  const shown = generals.main.revealed ? generals.main : generals.deputy?.revealed ? generals.deputy : null;
  return (shown && registry.generals.get(shown.generalDefinitionId)?.gender) ?? null;
}

// Whether a judgment card is good for the judged seat, by what reads it; null for a reader the bot doesn't know.
function goodForJudged(view: GameState, judgment: Judgment, card: CardInstance, registry: ContentRegistry): boolean | null {
  const reader = judgment.reader.kind === 'card' ? judgment.reader.card.as : judgment.reader.owner.skillId;
  switch (baseSkillId(reader)) {
    case 'capture': return card.suit === 'heart';
    case 'starvation': return card.suit === 'club';
    case 'lightning': return !(card.suit === 'spade' && card.rank >= 2 && card.rank <= 9);
    case 'eight-trigrams':
    case 'eight-arrays': return colourOf(card) === 'red';
    case 'iron-cavalry': return colourOf(card) === 'red' || (card.suit !== 'spade' && isStrengthened(view, judgment.seatId, registry));
    case 'river-goddess': return colourOf(card) === 'black';
    case 'unyielding': return card.suit !== 'heart';
    case 'secret-plan':
    case 'production': return colourOf(card) === 'black';
    case 'sneak-attack': return card.suit !== 'heart'; // anything but a heart cuts the target's max HP
    case 'violent-tyrant': return card.suit === 'spade'; // a spade heals the judged seat, Dong Zhuo
    case 'fighting-soul': return ['peach', 'peach-garden'].includes(card.definitionId); // saves the judged seat
    default: return null;
  }
}

// The delayed Tools the bot saves itself or an ally from.
const SAVES_FROM = new Set(['lightning', 'capture', 'starvation']);

// The hand card Devil replaces `judgment`'s card with, or null: only when it
// saves the bot or an ally from Lightning, Capture or Starvation, or hurts a
// non-ally, with the least useful card that flips the outcome.
export function devilCard(view: GameState, me: Seat, judgment: Judgment, registry: ContentRegistry, candidates: string[] = handCards(view, me).map((c) => c.instanceId), rank?: TargetRanker): string | null {
  const judged = view.seats.find((s) => s.id === judgment.seatId);
  const now = goodForJudged(view, judgment, judgment.card, registry);
  if (!judged || now === null) return null;
  const wantGood = judged.id === me.id || isAlly(me, judged, view);
  if (wantGood && !(judgment.reader.kind === 'card' && SAVES_FROM.has(judgment.reader.card.as))) return null;
  // Rule E1: a harmful Judgment only on a seat the bot may harm.
  if (!wantGood && !mayHarm(view, me, judged, rank)) return null;
  if (now === wantGood) return null;
  const cards = view.zones.flatMap((z) => z.cards).filter((c) => candidates.includes(c.instanceId));
  const flips = cards.filter((c) => goodForJudged(view, judgment, c, registry) === wantGood).map((c) => c.instanceId);
  return flips.length > 0 ? leastUseful(view, registry, flips)[0] : null;
}

const declined = (choice: PendingChoice): Effect | undefined => choice.options.find((o) => o.id === 'decline')?.effects[0];

// What Pierce the Heart costs its target, in HP: the cheaper of its Deputy (an average one while face down), and 1 HP with all
// its worn cards at half an HP each. With nothing worn, only the Deputy can go.
const AVERAGE_DEPUTY = 1.5;
function piercedCost(view: GameState, target: Seat, registry: ContentRegistry): number {
  const deputy = target.generals?.deputy;
  if (!deputy) return 0;
  const lost = deputy.revealed ? 0.5 + generalDanger(deputy.generalDefinitionId, registry, 'deputy', { view, seat: target }) : AVERAGE_DEPUTY;
  const worn = equipCountOf(view, target.id);
  return worn > 0 ? Math.min(lost, 1 + worn / 2) : lost;
}

// Cards that hurt their target, over the Tools worth a Wuxie: what an Illusion is spent on.
const WORTH_AN_ILLUSION: ReadonlySet<string> = new Set([...HARMFUL_TOOLS, 'sha', 'blaze', 'coerce']);

// Whether to cancel the card being used at `target`: a harmful one at the bot or an ally that nothing visible stops anyway. Not one
// its target used on itself, nor an ally's Steal or Break, which is meant to help (it takes away a delayed Tool).
function worthCancelling(view: GameState, me: Seat, target: Seat, cardId: string, registry: ContentRegistry): boolean {
  if ((target.id !== me.id && !isAlly(me, target, view)) || !WORTH_AN_ILLUSION.has(cardId)) return false;
  const use = [...view.log].reverse().find((e): e is CardPlayedEvent => e.kind === 'CardPlayedEvent' && e.card.as === cardId);
  const user = view.seats.find((s) => s.id === use?.seatId);
  if (!use || !user) return true;
  if (user.id === target.id) return false;
  if ((cardId === 'steal' || cardId === 'break') && (user.id === me.id || isAlly(me, user, view))) return false;
  return !wouldStop(view, { card: use.card, userSeatId: user.id, targetSeatId: target.id }, registry);
}

// Eagle's Flight: the change that gives the Compete the winner the bot wants, when it has another one now. It wants itself to
// win, or an ally who competes with it.
function wantedShift(view: GameState, me: Seat, abilityId: string, registry: ContentRegistry): CompeteShift | null {
  const asked = competeAsked(view);
  const by = findSkill(registry, abilityId)?.modifiers?.competeShift;
  if (!asked || !by) return null;
  const mine = asked.user.seatId === me.id;
  const user = view.seats.find((s) => s.id === asked.user.seatId);
  const userWins = mine || (!!user && isAlly(me, user, view));
  // The user needs the higher number: a tie loses.
  const wins = (own: number) => (mine ? own > asked.target.rank : asked.user.rank > own) === userWins;
  const own = (mine ? asked.user : asked.target).rank;
  if (wins(own)) return null;
  return (Object.keys(COMPETE_SHIFTS) as CompeteShift[]).find((shift) => wins(shiftedRank(own, shift, by))) ?? null;
}

// Whether to use a General's optional skill (an ask); null: not a skill ask.
export function wantsSkill(view: GameState, me: Seat, choice: PendingChoice, registry: ContentRegistry, rank?: TargetRanker): boolean | null {
  if (choice.reason.kind !== 'ability' || choice.reason.owner.kind !== 'general') return null;
  const target = view.seats.find((s) => s.id === (choice.reason as { targetSeatId?: string }).targetSeatId);
  // Rule E1: a seat the bot may harm (any non-ally without a ranker).
  const harmable = (s: Seat | undefined): s is Seat => !!s && mayHarm(view, me, s, rank);
  switch (baseSkillId(choice.reason.abilityId)) {
    // Bold Strategy: a Sha and maybe a card, only on a seat it may harm.
    case 'bold-strategy':
      return harmable(target);
    case 'evil-hero':
    case 'feedback':
    case 'heavens-envy':
    case 'bestowed-rouse':
    case 'gathering-wisdom':
    case 'brave-gesture':
    case 'self-restraint':
    case 'takeover': // a Sun Ce asked whether to refuse a Takeover accepts: the spec has the bot never refuse
    case 'river-goddess':
    case 'iron-cavalry':
    case 'astrology':
    case 'armed-consorts':
    case 'eclipse-the-moon':
    case 'kingdomWars:prudence':
    case 'fallen-bloom': // a free card
    case 'wine-poems': // its ask is the flip face up after damage
    case 'mourning': // cards for free, up to her lost HP
    case 'wisdom-and-foolishness': // a card for free, and the source may discard
    case 'paternal-souls': // 2 cards for free, and a chance at Roar and Fighting Saint
    case 'aspiration': // it saves him from the Brink of Death, once
    case 'weigh-the-elephant': // free cards after damage
    case 'refined-strategy': // 2 free cards, only offered when the count is met
    case 'fallen-heir': // free cards from foes (the seats are picked next, foes only)
    case 'ignore-formalities': // keeping the loser's card is free
    case 'plotting-for-power': // draws first, then sets the weakest card aside as a Rite
    case 'secret-plan': // a judgment for free cards, given to an ally or kept
    case 'progressive-strategy': // a free card
    case 'ruin-with-slander': // the seat is picked next, foes only
    case 'pride': // 1 HP for an Equipment card
    case 'eavesdrop': // a free card
    case 'reckless-abandon': // a free Starvation (the seat is picked next, foes only)
    case 'loyal-bravery': // the Shan is taken out of the discard for someone friendly (the seat is picked next)
    case 'keen-insight': // a free look
    case 'kingdomWars:quiet-growth': // 2 free cards
    case 'kingdomWars:quiet-respect': // the best 2 of 4 cards instead of the first 2
    case 'kingdomWars:palace-revolt': // 3 free cards
    case 'kingdomWars:passion': // a free card
    case 'kingdomWars:sneak-attack': // costs nothing (the player is picked next)
    case 'kingdomWars:fallen-soul': // two skills for the turn
    case 'kingdomWars:gentlewoman': // 2 free cards, or 1 HP
    case 'kingdomWars:bold-resolve': // the Sha again
    case 'uphold-unity': // free cards for allies and himself (the seats are picked next)
      return true;
    // Sneak Attack: on a non-ally who would survive the plain damage; when it would kill, let the damage kill.
    case 'sneak-attack':
      return harmable(target) && target.combinedHp > 1;
    // Chastity: flip a second card only when the first is known to be bad for her.
    case 'chastity': {
      const judging = view.judgmentView;
      return !!judging && goodForJudged(view, { seatId: judging.seatId, reader: judging.reader, card: judging.card }, judging.card, registry) === false;
    }
    // Strong Wine: a token for an ally or himself, never for a foe; setting tokens aside is always fine.
    // Self Defense: only when 2 or more HP are lost (the cards outweigh the lost Play Phase), and never one on one:
    // skipping every Play Phase then stalls the game.
    case 'self-defense':
      return me.maxCombinedHp - me.combinedHp >= 2 && others(view, me).length > 1;
    // Persuade: with a card of 9 or more to compete with, and a foe holding cards.
    case 'persuade':
      return handCards(view, me).some((c) => c.rank >= 9) && others(view, me).some((s) => !isAlly(me, s, view) && handSize(view, s) > 0);
    // Dragon Roar: for himself or an ally, with a spare card to discard (target is the Sha's user).
    case 'dragon-roar':
      return (!target || target.id === me.id || isAlly(me, target, view)) && ownCards(view, me).some((c) => keepRank(view, registry, c.instanceId) < 3);
    // Vanishing Act: only against a non-ally.
    case 'vanishing-act':
      return !!target && !isAlly(me, target, view) && target.id !== me.id;
    case 'anxious-fear': {
      const starter = view.seats.find((s) => s.id === view.turn.ownerSeatId);
      return !!starter && !isAlly(me, starter, view) && handCards(view, me).some((c) => c.rank >= 9);
    }
    // Nerves of Steel: the card is free; ending a foe's turn is worth it, ending his own only when little is left to play.
    // Release Into Abyss: a spare card back on the pile is a free option; a good card is always worth it.
    case 'plead': // a free card, at a bystander's cost
    case 'extermination': // a second target for the same card (the seat is picked next, foes only)
    case 'release-into-abyss':
    case 'blunt-words': // a free card or heal for an ally (the seat is picked next)
      return true;
    case 'nerves-of-steel': {
      const turnOwner = view.seats.find((s) => s.id === view.turn.ownerSeatId);
      if (!turnOwner || turnOwner.id === me.id) return view.phase !== 'Play' || handCards(view, me).length <= 1;
      return !isAlly(me, turnOwner, view);
    }
    // Collect Firewood: an ally also draws; a foe only when she needs the card. Bird Song: with a male ally to reward.
    case 'collect-firewood': {
      const turnSeat = view.seats.find((s) => s.id === view.turn.ownerSeatId);
      return (!!turnSeat && isAlly(me, turnSeat, view)) || handSize(view, me) <= 1;
    }
    case 'bird-song':
      return others(view, me).some((s) => isAlly(me, s, view) && genderOf(s, registry) === 'male');
    // Expand and Recover: there is always an ally, himself, to reward. Clear Insight: a thin hand is worth a friend's turn.
    case 'expand-and-recover':
      return true;
    case 'clear-insight':
      return handSize(view, me) <= 4 && !handCards(view, me).some((c) => isShaCard(registry, c.definitionId)) && others(view, me).some((s) => isAlly(me, s, view));
    case 'rise-and-decline':
      return true;
    case 'promote-learning':
      return true;
    // Trap: on a foe, with HP to lose if the card can't be used.
    case 'trap':
      return harmable(target) && me.combinedHp >= 3;
    case 'secure':
      return !!target && (target.id === me.id || isAlly(me, target, view)) || others(view, me).some((s) => isAlly(me, s, view));
    // Fierce Assault: with a Sha to deal damage with, or few cards to lose.
    case 'fierce-assault':
      return handSize(view, me) <= 2 || handCards(view, me).some((c) => isShaCard(registry, c.definitionId));
    // Feign Innocence: only with no Shan of its own.
    case 'feign-innocence':
      return !handCards(view, me).some((c) => c.definitionId === 'shan');
    // Rally to the King: with a card to spare.
    case 'rally-to-the-king':
      return ownCards(view, me).some((c) => keepRank(view, registry, c.instanceId) < 3);
    // Lure: only with a foe holding cards, and not to throw away a lone Peach.
    case 'lure':
      return others(view, me).some((s) => !isAlly(me, s, view) && handSize(view, s) > 0) && handCards(view, me).some((c) => keepRank(view, registry, c.instanceId) < 3);
    // Image Offering: for an ally while the lost HP can be afforded.
    case 'image-offering':
      return !!target && target.id !== me.id && isAlly(me, target, view) && me.combinedHp >= 3;
    // Justice and Mercy: a card only for himself or an ally.
    case 'justice-and-mercy':
      return !!target && (target.id === me.id || isAlly(me, target, view));
    // Grain Supply (a Farm), Keep the Realm (a card), Decoy Walls (a better card): only for himself or an ally.
    case 'kingdomWars:grain-supply':
    case 'kingdomWars:keep-the-realm':
    case 'kingdomWars:decoy-walls':
      return !!target && (target.id === me.id || isAlly(me, target, view));
    // Forget Grudges: both draw 1 card. With an ally always; with a foe only when it holds fewer cards than they do.
    case 'kingdomWars:forget-grudges':
      return !!target && (isAlly(me, target, view) || handSize(view, me) < handSize(view, target));
    // Bar the River: only on a foe's turn.
    case 'kingdomWars:bar-the-river':
      return !!target && target.id !== me.id && !isAlly(me, target, view);
    // Fight to the Death: when more foes than allies would lose a card.
    case 'kingdomWars:fight-to-the-death': {
      const losing = others(view, me).filter((s) => isChained(view, s.id) && handSize(view, s) + equipCountOf(view, s.id) > 0);
      return losing.filter((s) => !isAlly(me, s, view)).length > losing.filter((s) => isAlly(me, s, view)).length;
    }
    // Extortion: when it brings more than the draw it gives up, and allies lose less than foes. Rid of a delayed Tool, an ally
    // loses nothing, nor does a foe with no other card.
    case 'kingdomWars:extortion': {
      const holding = others(view, me).filter((s) => handSize(view, s) + equipCountOf(view, s.id) + judgmentCardsOf(view, s).length > 0);
      const allies = holding.filter((s) => isAlly(me, s, view));
      const drawn = declined(choice);
      const losing = allies.filter((s) => judgmentCardsOf(view, s).length === 0);
      const foesLosing = holding.filter((s) => !isAlly(me, s, view) && handSize(view, s) + equipCountOf(view, s.id) > 0);
      return holding.length > (drawn?.kind === 'DrawPhaseEffect' ? drawn.count : 2) && losing.length < foesLosing.length;
    }
    // Eagle's Flight: only to change who wins.
    case 'kingdomWars:eagles-flight':
      return wantedShift(view, me, choice.reason.abilityId, registry) !== null;
    // Pierce the Heart: when what the target would give up is worth more than the damage; never when the damage would kill.
    case 'kingdomWars:pierce-the-heart': {
      const dealt = declined(choice);
      const amount = dealt?.kind === 'DamageEffect' ? dealt.damage.amount : 1;
      return harmable(target) && amount < target.combinedHp && piercedCost(view, target, registry) > amount;
    }
    // Thousand Illusions: every free Illusion; one is spent only on a card that would hurt him or an ally.
    case 'kingdomWars:thousand-illusions':
      return choice.reason.cardId ? !!target && worthCancelling(view, me, target, choice.reason.cardId, registry) : true;
    // Poisoned Wine: a foe it kills or nearly kills; anyone healthier would gain more from the Wine.
    case 'kingdomWars:poisoned-wine':
      return harmable(target) && target.combinedHp <= 2;
    // Stirring Edict: when his own Peaches and Wine, at 1 HP each, can't bring him above 0 HP.
    case 'kingdomWars:stirring-edict':
      return me.combinedHp + usableHandCards(view, me.id).filter((c) => (c.definitionId === 'peach' || c.definitionId === 'wine') && !handCardBarred(view, me.id, c, registry)).length <= 0;
    // Guardian Aid: only to equip an ally, from the hand.
    case 'kingdomWars:guardian-aid':
      return equipmentForAllies(view, me, registry).length > 0;
    // Enemy Foresight: a free card to file; spend one only on a foe's Play Phase (the ask naming it).
    case 'enemy-foresight':
      return !target || (target.id !== me.id && !isAlly(me, target, view));
    // Seize Weapon: a Weapon is worth a spare card (never a Peach or Shan).
    case 'seize-weapon':
      return ownCards(view, me).some((c) => keepRank(view, registry, c.instanceId) < 3);
    // Defense Strategy: against a non-ally source (it costs a card of ours to show, none is lost).
    case 'defense-strategy':
      return !!target && target.id !== me.id && !isAlly(me, target, view);
    // Benevolence: only for an ally on the Brink of Death (it costs his hand and a turn); never for a foe.
    case 'benevolence':
      return !!target && target.id !== me.id && isAlly(me, target, view);
    case 'strong-wine':
      return !target || target.id === me.id || isAlly(me, target, view);
    // Soar (Landlord): only to rid itself of Lightning or Indulgence (Capture), holding 3 hand cards or more, and
    // never when both cards it would pay are ones to keep (Peach or Shan).
    case 'soar': {
      const hand = leastUseful(view, registry, handCards(view, me).map((c) => c.instanceId));
      const harmful = judgmentCardsOf(view, me).some((c) => SOAR_WORST.includes(c.definitionId));
      return harmful && hand.length >= 3 && hand.slice(0, 2).every((id) => keepRank(view, registry, id) < 3);
    }
    // Asura (Hulao Gate): only to rid itself of a harmful delayed Tool (Supply Shortage...) when a spare hand card
    // (not a Peach or Shan) shares its suit.
    case 'asura':
      return asuraPay(view, me, registry, handCards(view, me).map((c) => c.instanceId)).length > 0;
    // Divine Wisdom: only when the discard heals her (as many cards as her HP while hurt), or costs next to nothing (at most 1 card).
    case 'kingdomWars:divine-wisdom': {
      const cards = handSize(view, me);
      return (hurt(me) && cards >= me.combinedHp) || cards <= 1;
    }
    // Dauntless: only against a non-ally, and only with a Basic card to spare.
    case 'kingdomWars:dauntless':
      return harmable(target) && handCards(view, me).some((c) => registry.cards.get(c.definitionId)?.category === 'basic' && keepRank(view, registry, c.instanceId) < 3);
    case 'unyielding':
      return harmable(target);
    // Amend: for ourselves and allies only.
    case 'amend':
      return !!target && (target.id === me.id || isAlly(me, target, view));
    // Broken Arms: on a foe (it loses a turn and draws), and on an ally only to turn it face up.
    case 'broken-arms':
      return !!target && (mayHarm(view, me, target, rank) || !!target.faceDown);
    // Deathly Counsel: only when a non-ally has a hand or equipment card to lose.
    case 'kingdomWars:deathly-counsel':
      return others(view, me).some((s) => harmable(s) && [s.hand.zoneId, s.equipped.zoneId].some((id) => (view.zones.find((z) => z.id === id)?.cards.length ?? 0) > 0));
    // Comity: only when an ally can take the cards.
    case 'kingdomWars:comity':
      return others(view, me).some((s) => isAlly(me, s, view));
    // Insanity Axe: only against a non-ally (the seat the Sha hit).
    case 'kingdomWars:insanity-axe':
      return harmable(target);
    // Double Edged: losing ends the Play Phase, so only with a high card (10 or more) and a non-ally to compete with.
    case 'kingdomWars:double-edged':
      return handCards(view, me).some((c) => c.rank >= 10) && others(view, me).some((s) => harmable(s) && handSize(view, s) > 0);
    case 'raid':
      return others(view, me).filter((s) => harmable(s) && handSize(view, s) > 0).length >= 2;
    case 'bare-the-chest':
      return handCards(view, me).filter((c) => isShaCard(registry, c.definitionId)).length >= 2;
    case 'devil': {
      const shown = declined(choice);
      const playable = handCards(view, me).filter((c) => !handCardBarred(view, me.id, c, registry)).map((c) => c.instanceId);
      return shown?.kind === 'JudgmentShownEffect' && devilCard(view, me, shown.judgment, registry, playable, rank) !== null;
    }
    case 'displace':
      // A card to spare (ranked below Shan) and a non-ally other than the Sha's user to move it to.
      return ownCards(view, me).some((c) => keepRank(view, registry, c.instanceId) < 3) && others(view, me).some((s) => harmable(s) && s.id !== target?.id);
    default:
      return wantsWind(view, me, choice, registry, rank) ?? wantsFire(view, me, choice, rank) ?? wantsForest(view, me, choice) ?? wantsMountain(view, me, choice, registry, rank);
  }
}

// What to pick in a skill's selection: ids, 'cancel', or null (not a skill selection the bot knows).
export function skillSelection(view: GameState, me: Seat, selection: PendingSelection, registry: ContentRegistry, rank?: TargetRanker): string[] | 'cancel' | null {
  if (selection.reason.kind !== 'ability' || selection.reason.owner.kind !== 'general') return null;
  const owner = selection.reason.owner;
  const eligible = selection.eligibleIds;
  const hand = new Set(handCards(view, me).map((c) => c.instanceId));
  switch (baseSkillId(selection.reason.abilityId)) {
    // Corporal Punishment: a foe with the most cards, then the one least useful hand card; the target's discard and Defense
    // Strategy's show and discard are the least useful card offered.
    // Persuade: compete with the foe holding the fewest cards (the likeliest low card); the cards of the compete itself follow
    // the shared compete policy.
    case 'persuade': {
      if (selection.of !== 'seats') return fireSelection(view, me, selection, registry, rank);
      const foes = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter((s) => s && !isAlly(me, s, view)).sort((a, b) => handSize(view, a) - handSize(view, b));
      return foes.length > 0 ? [foes[0].id] : 'cancel';
    }
    // Anxious Fear: only against a foe, with a card of 9 or more. Plead: the foe holding the most cards (never an ally).
    case 'plead': {
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      const foes = seats.filter((s) => !isAlly(me, s, view)).sort((a, b) => handSize(view, b) - handSize(view, a));
      return foes.length > 0 ? [foes[0].id] : 'cancel';
    }
    // Extermination: the extra target is a non-ally for a harmful Tool.
    case 'extermination': {
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      const foes = seats.filter((s) => !isAlly(me, s, view)).sort((a, b) => a.combinedHp - b.combinedHp);
      return foes.length > 0 ? [foes[0].id] : 'cancel';
    }
    // Ruin with Slander: she names the weakest foe; the seat named gives its least useful card. Pride: the least useful Equipment.
    case 'ruin-with-slander': {
      if (selection.of === 'cards') return leastUseful(view, registry, eligible).slice(0, 1);
      const foes = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter((s) => s && !isAlly(me, s, view)).sort((a, b) => a.combinedHp - b.combinedHp);
      return foes.length > 0 ? [foes[0].id] : 'cancel';
    }
    case 'pride':
      return leastUseful(view, registry, eligible).slice(0, 1);
    // Reckless Abandon: the foe holding the fewest cards, whose draw matters most.
    case 'reckless-abandon': {
      const foes = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter((s) => s && !isAlly(me, s, view)).sort((a, b) => handSize(view, a) - handSize(view, b));
      return foes.length > 0 ? [foes[0].id] : 'cancel';
    }
    // Surrender: the cards go to the ally holding the fewest (else the seat holding the fewest); the damage she aims goes to foes.
    case 'surrender': {
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      if (selection.max === 1 && me.marks?.['surrender-used'] === undefined) {
        const friends = seats.filter((s) => isAlly(me, s, view)).sort((a, b) => handSize(view, a) - handSize(view, b));
        return friends.length > 0 ? [friends[0].id] : 'cancel';
      }
      const byHp = [...seats].sort((a, b) => Number(isAlly(me, a, view)) - Number(isAlly(me, b, view)) || a.combinedHp - b.combinedHp);
      const foes = byHp.filter((s) => !isAlly(me, s, view));
      return (foes.length > 0 ? foes : byHp).slice(0, selection.max).map((s) => s.id);
    }
    // Loyal Bravery: the Sha to follow up with, only at a foe; the least useful one.
    case 'loyal-bravery': {
      const target = view.seats.find((s) => s.id === (selection.reason as { targetSeatId?: string }).targetSeatId);
      return target && !isAlly(me, target, view) ? leastUseful(view, registry, eligible).slice(0, 1) : 'cancel';
    }
    // Keen Insight: the seat holding the most cards. Image Offering: the 2 least useful cards offered.
    case 'keen-insight': {
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean).sort((a, b) => handSize(view, b) - handSize(view, a));
      return seats.length > 0 ? [seats[0].id] : 'cancel';
    }
    case 'image-offering':
      return leastUseful(view, registry, eligible).slice(0, selection.min);
    // Production: the least useful card offered.
    case 'production':
      return leastUseful(view, registry, eligible).slice(0, 1);
    // Warrior's Regret: the foe with the fewest HP; then a spare Sha, else the least useful card. As the target, a Shan only
    // with cards to spare.
    case 'warriors-regret': {
      if (selection.of === 'seats') {
        const foes = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter((s) => s && !isAlly(me, s, view)).sort((a, b) => a.combinedHp - b.combinedHp);
        return foes.length > 0 ? [foes[0].id] : 'cancel';
      }
      const isDefinition = (id: string, wanted: string) => definitionIdOf(view, id) === wanted;
      if (selection.seatId !== (selection.reason as { owner?: { seatId: string } }).owner?.seatId) {
        const shan = eligible.find((id) => isDefinition(id, 'shan'));
        const rest = leastUseful(view, registry, eligible.filter((id) => !isDefinition(id, 'shan')));
        return shan && eligible.length > 2 ? [shan] : [rest[0] ?? shan!];
      }
      const sha = eligible.find((id) => isShaCard(registry, definitionIdOf(view, id) ?? ''));
      return sha ? [sha] : leastUseful(view, registry, eligible).slice(0, 1);
    }
    // Harbor Suspicion: foes only, the biggest hands first; a second card only with HP to pay for it.
    case 'harbor-suspicion': {
      const foes = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter((s) => s && !isAlly(me, s, view)).sort((a, b) => handSize(view, b) - handSize(view, a));
      return foes.length > 0 ? foes.slice(0, me.combinedHp >= 3 ? selection.max : 1).map((s) => s.id) : 'cancel';
    }
    // Battle's End: the foe with the fewest cards. Rally to the King: the least useful card.
    case 'battles-end': {
      const foes = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter((s) => s && !isAlly(me, s, view) && mayHarm(view, me, s, rank)).sort((a, b) => handSize(view, a) - handSize(view, b));
      return foes.length > 0 ? [foes[0].id] : 'cancel';
    }
    case 'expand-and-recover': {
      const friends = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter((s) => s && (s.id === me.id || isAlly(me, s, view)));
      const pick = [...friends].sort((a, b) => a.combinedHp - b.combinedHp)[0];
      return pick ? [pick.id] : 'cancel';
    }
    case 'clear-insight': {
      const friends = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter((s) => s && isAlly(me, s, view));
      return friends.length > 0 ? [friends[0].id] : 'cancel';
    }
    case 'rally-to-the-king':
      return leastUseful(view, registry, eligible).slice(0, 1);
    // Banquet of Treachery: a foe, or the least useful card when he is the one made to discard.
    case 'banquet-of-treachery': {
      if (selection.of === 'cards') return leastUseful(view, registry, eligible).slice(0, 1);
      const foes = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter((s) => s && !isAlly(me, s, view));
      return foes.length > 0 ? [foes[0].id] : 'cancel';
    }
    // Promote Learning: himself and allies; the card put back is the least useful.
    case 'promote-learning': {
      if (selection.of === 'cards') return leastUseful(view, registry, eligible).slice(0, 1);
      const friends = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter((s) => s && (s.id === me.id || isAlly(me, s, view)));
      return friends.length > 0 ? friends.slice(0, selection.max).map((s) => s.id) : 'cancel';
    }
    // Inspire Courage: an ally's hand if one is smaller, else the biggest of the smaller hands (the least lost).
    case 'inspire-courage': {
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      const rankOf = (s: Seat) => (isAlly(me, s, view) ? 100 : 0) + handSize(view, s);
      return [[...seats].sort((a, b) => rankOf(b) - rankOf(a))[0].id];
    }
    // Living Ink: the least useful black card. Secure: himself or an ally among the targets.
    case 'living-ink':
      return leastUseful(view, registry, eligible).slice(0, 1);
    case 'secure': {
      const friend = eligible.map((id) => view.seats.find((s) => s.id === id)!).find((s) => s && (s.id === me.id || isAlly(me, s, view)));
      return friend ? [friend.id] : 'cancel';
    }
    // Feign Innocence: a foe with the most cards, else itself; its own least useful card.
    case 'feign-innocence': {
      if (selection.of === 'cards') return leastUseful(view, registry, eligible).slice(0, 1);
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!);
      const foe = seats.find((s) => s.id !== me.id && !isAlly(me, s, view));
      return foe ? [foe.id] : [eligible.includes(me.id) ? me.id : eligible[0]];
    }
    // Bird Song: a Sha to recast, or the male ally with the fewest cards to reward.
    case 'bird-song': {
      if (selection.of === 'cards') return eligible.slice(0, 1);
      const friends = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter((s) => s && isAlly(me, s, view)).sort((a, b) => handSize(view, a) - handSize(view, b));
      return friends.length > 0 ? [friends[0].id] : 'cancel';
    }
    case 'stabilize-the-nation': {
      const best = returnable(view, me, registry).find((r) => eligible.includes(r.seatId));
      return best ? [best.seatId] : 'cancel';
    }
    // Lure: the foe holding the most cards.
    case 'lure': {
      const foes = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter((s) => s && !isAlly(me, s, view) && handSize(view, s) > 0).sort((a, b) => handSize(view, b) - handSize(view, a));
      return foes.length > 0 ? [foes[0].id] : 'cancel';
    }
    // Cautious Action: the 2 least useful cards offered. Uphold Unity: himself and allies, fewest cards first.
    case 'cautious-action':
      return leastUseful(view, registry, eligible).slice(0, 2);
    case 'uphold-unity': {
      const friends = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter((s) => s && (s.id === me.id || isAlly(me, s, view))).sort((a, b) => handSize(view, a) - handSize(view, b));
      return friends.length > 0 ? friends.slice(0, selection.max).map((s) => s.id) : 'cancel';
    }
    // Blunt Words: an ally holding the fewest cards (himself otherwise), a hurt one first; never a foe.
    case 'blunt-words': {
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      const friends = seats.filter((s) => s.id === me.id || isAlly(me, s, view)).sort((a, b) => Number(b.combinedHp < b.maxCombinedHp) - Number(a.combinedHp < a.maxCombinedHp) || handSize(view, a) - handSize(view, b));
      return [(friends[0] ?? me).id];
    }
    case 'dragon-roar':
    case 'seize-weapon':
    case 'kingdomWars:decoy-walls': // the Sha's target discards
    case 'kingdomWars:poisoned-wine':
    case 'kingdomWars:arrowhead': // the besieged player discards
    case 'kingdomWars:fight-to-the-death': // his own card
      return leastUseful(view, registry, eligible).slice(0, 1);
    // Fallen Heir: he takes from up to 2 foes holding the most cards (never an ally); an attacker gives up the 2 Betrayals
    // it values least (they are the foe's, so any 2).
    case 'fallen-heir': {
      if (selection.of === 'seats') {
        const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
        const foes = seats.filter((s) => !isAlly(me, s, view)).sort((a, b) => handSize(view, b) + equipCountOf(view, b.id) - (handSize(view, a) + equipCountOf(view, a.id)));
        return foes.length > 0 ? foes.slice(0, 2).map((s) => s.id) : 'cancel';
      }
      return eligible.slice(0, 2);
    }
    case 'corporal-punishment':
    case 'defense-strategy': {
      if (selection.of === 'seats') {
        const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
        const foes = seats.filter((s) => !isAlly(me, s, view));
        return [[...(foes.length > 0 ? foes : seats)].sort((a, b) => handSize(view, b) - handSize(view, a))[0].id];
      }
      return leastUseful(view, registry, eligible).slice(0, 1);
    }
    // Soar: the 2 cards it can best spare.
    case 'soar':
      return leastUseful(view, registry, eligible).slice(0, selection.min);
    // Asura: the spare card it can best spare that matches a harmful judgment card's suit.
    case 'asura': {
      const pay = asuraPay(view, me, registry, eligible);
      return pay.length > 0 ? pay.slice(0, 1) : 'cancel';
    }
    // Reforge (a Hulao Gate Ally): a Weapon it will not equip.
    case 'ally-reforge': {
      const spare = leastUseful(view, registry, spareReforgeWeapons(view, me, registry).filter((id) => eligible.includes(id)));
      return spare.length > 0 ? spare.slice(0, 1) : 'cancel';
    }
    // Unprecedented: the foe wearing the most equipment. Divine Anger: the 4 least useful cards to discard.
    case 'unprecedented': {
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      const foes = seats.filter((s) => !isAlly(me, s, view));
      return [[...(foes.length > 0 ? foes : seats)].sort((a, b) => equipCountOf(view, b.id) - equipCountOf(view, a.id))[0].id];
    }
    case 'divine-anger':
      return leastUseful(view, registry, eligible).slice(0, selection.min);
    // Seven Stars: the 7 least useful cards become Stars. Heavy Fog: shield itself, paying the first Star.
    case 'seven-stars':
      return leastUseful(view, registry, eligible).slice(0, selection.min);
    case 'heavy-fog':
      return selection.of === 'seats' ? [me.id] : eligible.slice(0, selection.min);
    case 'devil': {
      const id = selection.then.kind === 'replace-judgment' ? devilCard(view, me, selection.then.judgment, registry, eligible, rank) : null;
      return id ? [id] : 'cancel';
    }
    case 'displace': {
      const spare = leastUseful(view, registry, eligible).filter((id) => keepRank(view, registry, id) < 3);
      return spare.length > 0 ? [spare[0]] : 'cancel';
    }
    // Dauntless: her own pick is the least useful Basic card; as the victim, discard the least useful Equipment card when it is spare or HP is 1, else take the damage.
    case 'kingdomWars:dauntless': {
      const step = selection.then.kind === 'skill-step' ? selection.then.step.step : '';
      const least = leastUseful(view, registry, eligible)[0];
      if (step === 'discarded') return [least];
      return me.combinedHp <= 1 || keepRank(view, registry, least) < 3 ? [least] : 'cancel';
    }
    // Guardian Aid: a hand Equipment that fits an ally, then that ally; then a foe to discard from, or nobody.
    case 'kingdomWars:guardian-aid': {
      const step = selection.then.kind === 'skill-step' ? selection.then.step.step : '';
      if (step === 'receiver') {
        const card = equipmentForAllies(view, me, registry).find((c) => eligible.includes(c.instanceId));
        return card ? [card.instanceId] : 'cancel';
      }
      if (step === 'place') {
        const ally = others(view, me).find((s) => eligible.includes(s.id) && isAlly(me, s, view));
        return ally ? [ally.id] : 'cancel';
      }
      if (step === 'discard') {
        const foe = rankHarmTargets(view, me, eligible.filter((id) => others(view, me).some((s) => s.id === id && !isAlly(me, s, view))), rank, lowestHpFirst)[0];
        return foe ? [foe.id] : 'cancel';
      }
      return leastUseful(view, registry, eligible).slice(0, 1);
    }
    // Noble Candour: a foe whose hand he can look at, else one with a face-down General.
    case 'kingdomWars:noble-candour': {
      const foe = candourTarget(view, me, eligible, rank);
      return foe ? [foe.id] : 'cancel';
    }
    // Sneak Attack must take someone: the foe it would rather attack, else any other foe, else the ally with the fewest hand cards.
    case 'kingdomWars:sneak-attack': {
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      const foes = seats.filter((s) => !isAlly(me, s, view));
      const fewest = [...(foes.length > 0 ? foes : seats)].sort((a, b) => handSize(view, a) - handSize(view, b) || a.index - b.index)[0];
      return [(rankHarmTargets(view, me, foes.map((s) => s.id), rank, lowestHpFirst)[0] ?? fewest).id];
    }
    // Save the Heir: the ally who can be expected to hold the most Sha; with no ally, herself.
    case 'kingdomWars:save-the-heir': {
      const allies = others(view, me).filter((s) => eligible.includes(s.id) && isAlly(me, s, view));
      return [([...allies].sort((a, b) => expectedSha(view, b, registry) - expectedSha(view, a, registry) || a.index - b.index)[0] ?? me).id];
    }
    // Shared Shackles: a foe.
    case 'kingdomWars:shared-shackles': {
      const foe = rankHarmTargets(view, me, eligible.filter((id) => others(view, me).some((s) => s.id === id && !isAlly(me, s, view))), rank, lowestHpFirst)[0];
      return foe ? [foe.id] : 'cancel';
    }
    // Swift and Deadly: his own pick is the least useful card; the seat is the weakest far foe, else the weakest foe.
    case 'kingdomWars:swift-and-deadly': {
      if (selection.of === 'cards') return [leastUseful(view, registry, eligible)[0]];
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      const foes = swiftTargets(view, me, registry, rank, eligible);
      const nonAllies = rankHarmTargets(view, me, seats.filter((s) => !isAlly(me, s, view)).map((s) => s.id), rank, lowestHpFirst);
      return [(foes[0] ?? nonAllies[0] ?? seats[0]).id];
    }
    case 'kindness': {
      // The thresholds below are Identity's (2); a variant with another number (Benevolence: 3) is played legally, not optimally.
      const given = givenThisTurn(view, owner);
      const count = Math.max(eligible.length - 3, hurt(me) && given < 2 ? 2 - given : 0, 1);
      return leastUseful(view, registry, eligible).slice(0, Math.min(count, eligible.length));
    }
    case 'reconsider': {
      const below = eligible.filter((id) => hand.has(id) && keepRank(view, registry, id) < 3);
      // Balance of Power caps the pick at `max`: the least useful of the spare cards first.
      return below.length > 0 ? leastUseful(view, registry, below).slice(0, selection.max) : 'cancel';
    }
    case 'marriage':
    case 'green-vesicle':
    case 'sow-discord':
    case 'dazzle': // the least useful heart card
      return leastUseful(view, registry, eligible).slice(0, selection.min);
    // Exposure: the first seat is the foe with the most equipment, when someone of ours could take it; else nothing.
    case 'exposure': {
      if (selection.of !== 'seats') return null;
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      const foes = seats.filter((s) => !isAlly(me, s, view) && equipCountOf(view, s.id) > 0).sort((a, b) => equipCountOf(view, b.id) - equipCountOf(view, a.id));
      const ours = seats.filter((s) => s.id === me.id || isAlly(me, s, view));
      return foes.length > 0 && ours.length > 0 ? [foes[0].id] : 'cancel';
    }
    // Element of Surprise: the Tool's target is the weakest foe (Coerce's second pick, the first offered). Wisdom and
    // Foolishness: as the damage source, the least useful hand card goes.
    case 'element-of-surprise': {
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      const [foe] = rankHarmTargets(view, me, seats.filter((s) => !isAlly(me, s, view)).map((s) => s.id), rank, lowestHpFirst);
      return [foe?.id ?? eligible[0]];
    }
    case 'wisdom-and-foolishness':
      return [leastUseful(view, registry, eligible)[0]];
    // Strong Wine: every spare Sha becomes a token (at least 1).
    case 'strong-wine':
      return eligible.length > 0 ? leastUseful(view, registry, eligible).slice(0, Math.max(1, eligible.length)) : 'cancel';
    // Horsebow: the least useful card to discard; for the bonus the foe with the most cards.
    case 'horsebow': {
      if (selection.of === 'cards') return [leastUseful(view, registry, eligible)[0]];
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      const foe = seats.filter((s) => !isAlly(me, s, view)).sort((a, b) => handSize(view, b) - handSize(view, a))[0];
      return foe ? [foe.id] : 'cancel';
    }
    // Relief: the hurt ally or himself that the most foes have in range.
    case 'relief': {
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      const mine = seats.filter((s) => (s.id === me.id || isAlly(me, s, view)) && hurt(s));
      return [(mine[0] ?? seats[0]).id];
    }
    // Pity: the seat that takes is an ally with the fewest cards (else the first seat offered); the seat it takes from is
    // the non-ally with the most.
    case 'pity': {
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      if (selection.then.kind === 'skill-step' && selection.then.step.step === 'first') {
        const ally = seats.filter((s) => isAlly(me, s, view)).sort((a, b) => handSize(view, a) - handSize(view, b))[0];
        return [(ally ?? seats[0]).id];
      }
      const foe = seats.filter((s) => !isAlly(me, s, view)).sort((a, b) => handSize(view, b) - handSize(view, a))[0];
      return [(foe ?? seats[0]).id];
    }
    // Plotting for Power: the card set aside is the least useful in hand. Rejection: a foe the draw tips over his hand, else
    // an ally with the fewest cards, else himself.
    case 'plotting-for-power': {
      return [leastUseful(view, registry, eligible)[0] ?? eligible[0]];
    }
    case 'rejection': {
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      const foe = seats.filter((s) => s.id !== me.id && !isAlly(me, s, view) && handSize(view, s) + 2 > handSize(view, me)).sort((a, b) => handSize(view, b) - handSize(view, a))[0];
      const ally = seats.filter((s) => s.id !== me.id && isAlly(me, s, view)).sort((a, b) => handSize(view, a) - handSize(view, b))[0];
      return [(foe ?? ally ?? seats.find((s) => s.id === me.id) ?? seats[0]).id];
    }
    // Fighting Saint taking any hand card: the card conversionSpare weighed.
    case 'fighting-saint': {
      const { then } = selection;
      if (then.kind !== 'use-card' || !strengthenedSkillIds(view, me.id, registry).includes('fighting-saint')) return null;
      const id = anyCardForSha(view, me, eligible, then.respondTo ? null : then.targets, registry);
      return id ? [id] : null;
    }
    // Brilliant Scheme: a spare Sha or weak equipment card goes to an ally; nothing spare, nothing given.
    case 'brilliant-scheme': {
      if (selection.of === 'seats') {
        const ally = eligible.map((id) => view.seats.find((s) => s.id === id)!).find((s) => s && isAlly(me, s, view));
        return ally ? [ally.id] : 'cancel';
      }
      const spare = leastUseful(view, registry, eligible).filter((id) => keepRank(view, registry, id) < 4);
      return spare.length > 0 ? [spare[0]] : 'cancel';
    }
    // Amend: for herself, a card that is not Basic heals her; else the least useful card.
    case 'amend': {
      if (selection.of !== 'cards') return null;
      const nonBasic = eligible.filter((id) => registry.cards.get(view.zones.flatMap((z) => z.cards).find((c) => c.instanceId === id)?.definitionId ?? '')?.category !== 'basic');
      return [leastUseful(view, registry, nonBasic.length > 0 ? nonBasic : eligible)[0]];
    }
    // Recommendation: up to 3 spare cards (3 of one type when that heals him); nothing spare, nothing given.
    case 'recommendation': {
      if (selection.of !== 'cards') return null;
      const spare = leastUseful(view, registry, eligible).filter((id) => keepRank(view, registry, id) < 3);
      if (hurt(me)) {
        const byType = new Map<string, string[]>();
        for (const id of eligible) {
          if (keepRank(view, registry, id) >= 4) continue;
          const type = registry.cards.get(view.zones.flatMap((z) => z.cards).find((c) => c.instanceId === id)?.definitionId ?? '')?.category ?? '';
          byType.set(type, [...(byType.get(type) ?? []), id]);
        }
        const trio = [...byType.values()].find((ids) => ids.length >= 3);
        if (trio) return leastUseful(view, registry, trio).slice(0, 3);
      }
      return spare.length > 0 ? spare.slice(0, 3) : 'cancel';
    }
    case 'sow-revolt': {
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      return [(rankHarmTargets(view, me, seats.filter((s) => !isAlly(me, s, view)).map((s) => s.id), rank, lowestHpFirst)[0] ?? seats[0]).id];
    }
    // Strike at the Heart: the non-ally holding the most hand cards.
    case 'strike-at-the-heart': {
      const seats = eligible.map((id) => view.seats.find((s) => s.id === id)!).filter(Boolean);
      const foes = seats.filter((s) => !isAlly(me, s, view));
      return [[...(foes.length > 0 ? foes : seats)].sort((a, b) => handSize(view, b) - handSize(view, a))[0].id];
    }
    case 'bestowed-rouse':
      return 'cancel'; // keep both cards
    case 'bewilder': {
      // A true claim if a card is what was named; else the least useful (a bluff).
      const as = selection.then.kind === 'skill-step' ? (selection.then.step.data?.['as'] as string | undefined) : undefined;
      const truthful = eligible.find((id) => view.zones.some((z) => z.cards.some((c) => c.instanceId === id && c.definitionId === as)));
      return [truthful ?? leastUseful(view, registry, eligible)[0]];
    }
    default:
      return windSelection(view, me, selection, registry, rank) ?? forestSelection(view, me, selection, registry, rank) ?? mountainSelection(view, me, selection, registry, rank);
  }
}

const SUIT_ORDER: CardInstance['suit'][] = ['heart', 'spade', 'club', 'diamond'];

// The suit `seatId` has shown least this game (cards it played, and cards
// shown from it); hearts first on a tie.
function leastShownSuit(view: GameState, seatId: string): CardInstance['suit'] {
  const seen: Record<string, number> = {};
  for (const event of view.log) {
    if (event.kind === 'CardPlayedEvent' && event.seatId === seatId) for (const c of event.card.physical) seen[c.suit] = (seen[c.suit] ?? 0) + 1;
    if (event.kind === 'CardShownEvent' && event.seatId === seatId) seen[event.card.suit] = (seen[event.card.suit] ?? 0) + 1;
  }
  return [...SUIT_ORDER].sort((a, b) => (seen[a] ?? 0) - (seen[b] ?? 0))[0];
}

// The option to pick in a skill's choice of a seat, suit or label (or who gets
// given cards); null when it isn't one the bot knows.
// Delayed Tools Soar rids the Landlord of, worst first (Capture is the Indulgence, Starvation the Supply Shortage).
const SOAR_WORST = ['lightning', 'capture', 'starvation'];

const judgmentCardsOf = (view: GameState, me: Seat): CardInstance[] => view.zones.find((z) => z.id === me.judgment.zoneId)?.cards ?? [];

// Asura's payment (Hulao Gate): hand cards among `ids`, least useful first, that are spare (below Shan) and share a suit
// with a harmful delayed Tool in the judgment area.
function asuraPay(view: GameState, me: Seat, registry: ContentRegistry, ids: readonly string[]): string[] {
  const suits = new Set(judgmentCardsOf(view, me).filter((c) => SOAR_WORST.includes(c.definitionId)).map((c) => c.suit));
  const hand = handCards(view, me).filter((c) => ids.includes(c.instanceId) && suits.has(c.suit) && keepRank(view, registry, c.instanceId) < 3);
  return leastUseful(view, registry, hand.map((c) => c.instanceId));
}

// Weapons in hand a Hulao Gate Ally will not equip, so Reforge turns them into a card: with a Weapon worn, any
// that is not an upgrade over it (an empty slot is filled by equipping, before any skill is used).
function spareReforgeWeapons(view: GameState, me: Seat, registry: ContentRegistry): string[] {
  const worn = (view.zones.find((z) => z.id === me.equipped.zoneId)?.cards ?? []).map((c) => c.definitionId);
  if (!worn.some((id) => registry.cards.get(id)?.equipSlot === 'weapon')) return [];
  return handCards(view, me)
    .filter((c) => registry.cards.get(c.definitionId)?.equipSlot === 'weapon' && !isEquipUpgrade(registry, c.definitionId, worn))
    .map((c) => c.instanceId);
}

// Soar's judgment card to discard: Lightning, then Capture (Indulgence), then Starvation, then any other delayed Tool.
function soarCard(choice: PendingChoice): string | null {
  const rank = (id: string) => (SOAR_WORST.indexOf(id) === -1 ? SOAR_WORST.length : SOAR_WORST.indexOf(id));
  const cards = choice.options.flatMap((o) => (o.shows.kind === 'card' ? [{ id: o.id, def: o.shows.card.definitionId }] : []));
  return [...cards].sort((a, b) => rank(a.def) - rank(b.def))[0]?.id ?? null;
}

export function skillChoice(view: GameState, me: Seat, choice: PendingChoice, registry: ContentRegistry, rank?: TargetRanker): string | null {
  if (choice.reason.kind !== 'ability' || choice.reason.owner.kind !== 'general') return null;
  const seats = choice.options.flatMap((o) => (o.shows.kind === 'seat' ? [view.seats.find((s) => s.id === (o.shows as { seatId: string }).seatId)!] : []));
  const ally = seats.find((s) => s.id !== me.id && isAlly(me, s, view));
  // The seat to harm (rules E1, E3): the best non-ally offered (the weakest without a ranker).
  const bestHarmed = harmTargetsOf(view, me, choice, registry, rank, lowestHpFirst)[0];
  // When the ranker leaves no seat, a forced pick falls back to the frozen order (the weakest non-ally) before any
  // ally; only a pick that can cancel cancels first.
  const frozenHarmed = harmTargetsOf(view, me, choice, registry, undefined, lowestHpFirst)[0];
  const firstNonAlly = bestHarmed ?? frozenHarmed;
  // For a harmful effect with no non-ally to aim at: the seat that is hurt least, an ally.
  const cancelId = choice.options.find((o) => o.id === 'cancel')?.id;
  const harmless = ally ?? seats[0];
  // Bequeathed Strategy: the cards are seen, not drawn. Of the two, the first is given first; a card goes to an ally, else the bot keeps it.
  if (choice.reason.abilityId === 'kingdomWars:bequeathed-strategy') return seats.length === 0 ? (choice.options[0]?.id ?? null) : (ally ?? me).id;
  switch (baseSkillId(choice.reason.abilityId)) {
    case 'soar':
    case 'asura': // the same order: the worst delayed Tool of the paid card's suit
      return soarCard(choice);
    // Prudence: a seat of her Kingdom draws; an ally, else the first seat offered.
    case 'kingdomWars:prudence':
      return harmless?.id ?? null;
    // Corporal Punishment: the target discards a spare card of another type, else turns over. Defense Strategy: the source
    // discards a spare card of another type, else lets him recover.
    case 'corporal-punishment':
    case 'defense-strategy': {
      const discard = choice.options.find((o) => o.id.endsWith('-discard'));
      const spareOther = ownCards(view, me).some((c) => keepRank(view, registry, c.instanceId) < 2);
      return discard && spareOther ? discard.id : (choice.options.find((o) => !o.id.endsWith('-discard'))?.id ?? null);
    }
    // Weigh the Elephant: the most valuable card that still fits under 13, then Done.
    case 'weigh-the-elephant': {
      const fitting = choice.options.filter((o) => o.shows.kind === 'card' && !o.disabled);
      if (fitting.length === 0) return 'done';
      const worth = (id: string) => keepRank(view, registry, id);
      return fitting.reduce((best, o) => (worth(o.id) > worth(best.id) ? o : best)).id;
    }
    // Grain Supply: the most useful Farm.
    case 'kingdomWars:grain-supply':
      return leastUseful(view, registry, choice.options.map((o) => o.id)).at(-1) ?? null;
    // Thousand Illusions: any Illusion will do.
    case 'kingdomWars:thousand-illusions':
      return choice.options[0]?.id ?? null;
    // Winning Hearts: every heart is worth taking.
    case 'winning-hearts':
      return 'take';
    // Deathly Counsel: a non-ally to discard from (the seat pick), then its first offered card.
    case 'kingdomWars:deathly-counsel':
      return seats.length > 0 ? (firstNonAlly ?? seats[0]).id : (choice.options[0]?.id ?? null);
    // Noble Candour: the hand rather than the Generals, then its best black card; a look, his own or the target's, is closed.
    case 'kingdomWars:noble-candour': {
      const id = (wanted: string) => choice.options.find((o) => o.id === wanted)?.id;
      if (choice.look) return id('done') ?? null;
      const black = choice.options.flatMap((o) => (o.shows.kind === 'card' && !o.disabled ? [{ id: o.id, keep: keepRankOfCard(registry, o.shows.card.definitionId) }] : []));
      return id('look-hand') ?? black.sort((a, b) => b.keep - a.keep)[0]?.id ?? id('decline') ?? null;
    }
    // Fight to the Death: what a foe misses most, and an ally least.
    case 'kingdomWars:fight-to-the-death': {
      const from = view.seats.find((s) => s.id === (choice.reason as { targetSeatId?: string }).targetSeatId);
      const sign = from && isAlly(me, from, view) ? -1 : 1;
      return [...choice.options].sort((a, b) => sign * (pickWorth(view, registry, b.shows) - pickWorth(view, registry, a.shows)))[0]?.id ?? null;
    }
    // Extortion: a foe's best worn card, else its hand; an ally's delayed Tool, else what it misses least.
    case 'kingdomWars:extortion': {
      const from = view.seats.find((s) => s.id === (choice.reason as { targetSeatId?: string }).targetSeatId);
      const judged = new Set(from ? judgmentCardsOf(view, from).map((c) => c.instanceId) : []);
      const ally = !!from && isAlly(me, from, view);
      const worth = (o: PendingChoice['options'][number]) => (judged.has(o.id) ? (ally ? 5 : -5) : (ally ? -1 : 1) * pickWorth(view, registry, o.shows));
      return [...choice.options].sort((a, b) => worth(b) - worth(a))[0]?.id ?? null;
    }
    // Collapse, as Dong Zhuo of the Momentum pack gains it: max HP he does not use, else HP while more than 1 is left.
    case 'kingdomWars:collapse':
      return !hurt(me) && me.combinedHp > 2 ? 'lose-hp' : 'reduce-max-hp';
    case 'kingdomWars:eagles-flight':
      return wantedShift(view, me, choice.reason.abilityId, registry) ?? choice.options[0]?.id ?? null;
    // Pierce the Heart, chosen against: the Deputy is kept only with HP to spare.
    case 'kingdomWars:pierce-the-heart':
      return me.combinedHp > 2 ? 'pierced-discard' : 'pierced-remove';
    // Guardian Aid: the foe's first offered card (an unseen hand card when it holds one).
    case 'kingdomWars:guardian-aid':
      return choice.options[0]?.id ?? null;
    // Comity: an ally takes the cards (never offered a choice without one: it declines).
    case 'kingdomWars:comity':
      return ally?.id ?? null;
    // Double Edged: the Sha goes at the weakest non-ally offered, else the first seat offered.
    case 'kingdomWars:double-edged':
      return (firstNonAlly ?? seats[0])?.id ?? null;
    // Insanity Axe: the victim's first worn card; then move it when that replaces nothing of hers, else discard it.
    case 'kingdomWars:insanity-axe': {
      const move = choice.options.find((o) => o.id === 'move-card');
      if (!move) return choice.options[0]?.id ?? null;
      return move.effects.filter((e) => e.kind === 'MoveCardEffect').length > 1 ? 'discard-card' : 'move-card';
    }
    // Loyal Bravery: with a spare Sha at a foe, hand the Shan to the friendliest other seat (fewest cards) to Sha again;
    // otherwise keep it himself.
    case 'loyal-bravery': {
      const target = view.seats.find((s) => s.id === (choice.reason as { targetSeatId?: string }).targetSeatId);
      const friends = choice.options
        .map((o) => view.seats.find((s) => s.id === o.id))
        .filter((s): s is Seat => !!s && s.id !== me.id && isAlly(me, s, view))
        .sort((a, b) => handSize(view, a) - handSize(view, b));
      const again = !!target && !isAlly(me, target, view) && handCards(view, me).some((c) => isShaCard(registry, c.definitionId));
      return again && friends.length > 0 ? friends[0].id : me.id;
    }
    // Production: the friendly hurt seat that lost the most HP.
    case 'production': {
      const friends = choice.options.map((o) => view.seats.find((s) => s.id === o.id)).filter((s): s is Seat => !!s && (s.id === me.id || isAlly(me, s, view)));
      return [...friends].sort((a, b) => b.maxCombinedHp - b.combinedHp - (a.maxCombinedHp - a.combinedHp))[0]?.id ?? choice.options[0]?.id ?? null;
    }
    // Ruin with Slander, answered by the seat she named: pass the card on to hit someone who is no friend; take the hit
    // beside a friend, unless it would be the last HP.
    case 'ruin-with-slander': {
      const played = [...view.log].reverse().find((e): e is CardPlayedEvent => e.kind === 'CardPlayedEvent');
      const first = played?.targets[0]?.kind === 'seat' ? view.seats.find((s) => s.id === (played.targets[0] as { seatId: string }).seatId) : undefined;
      return first && isAlly(me, first, view) && me.combinedHp > 1 ? 'slander-target' : 'slander-give';
    }
    // Bold Strategy: the card to throw off (the first).
    case 'bold-strategy':
      return choice.options[0]?.id ?? null;
    // Eavesdrop: a foe's Equipment over a card. Surrender, answered by the seat given the cards: heal a friend, else harm.
    case 'stabilize-the-nation': {
      const seatId = (choice.reason as { targetSeatId?: string }).targetSeatId;
      const best = returnable(view, me, registry).find((r) => r.seatId === seatId);
      return best?.cardId ?? null;
    }
    case 'harbor-suspicion': {
      // The colour to discard is the one worth less to keep; a card to take is a worn one first, else the hand.
      if (!choice.options[0].id.startsWith('suspicion-')) return (choice.options.find((o) => o.shows.kind === 'card') ?? choice.options[0]).id;
      const worth = (id: string) => handCards(view, me).filter((c) => (c.suit === 'heart' || c.suit === 'diamond') === (id === 'suspicion-red')).reduce((sum, c) => sum + keepRank(view, registry, c.instanceId), 0);
      return [...choice.options].sort((a, b) => worth(a.id) - worth(b.id))[0].id;
    }
    case 'rise-and-decline': {
      const caller = choice.reason.kind === 'ability' ? choice.reason.owner.seatId : null;
      const lordSeat = view.seats.find((s) => s.id === caller);
      return choice.options[me.combinedHp >= 2 && lordSeat && isAlly(me, lordSeat, view) ? 0 : 1].id;
    }
    // Banquet of Treachery, as its target: give up a lone piece of equipment (it ends the skill), else discard.
    case 'banquet-of-treachery':
      return choice.options[equipCountOf(view, me.id) === 1 && choice.options.length > 1 ? 1 : 0].id;
    case 'eavesdrop': {
      const from = view.seats.find((s) => s.id === (choice.reason as { targetSeatId?: string }).targetSeatId);
      const card = choice.options.find((o) => o.shows.kind === 'card');
      return card && from && !isAlly(me, from, view) ? card.id : 'eavesdrop-draw';
    }
    case 'surrender': {
      const lady = view.seats.find((s) => s.id === (choice.reason as { targetSeatId?: string }).targetSeatId);
      return lady && isAlly(me, lady, view) && lady.combinedHp < lady.maxCombinedHp ? 'surrender-heal' : 'surrender-damage';
    }
    case 'kindness':
    case 'bestowed-rouse':
    case 'marriage':
      // Helpful: an ally; else cancel, else the seat that gains least.
      if (ally) return ally.id;
      return cancelId ?? [...seats].sort((a, b) => a.maxCombinedHp - a.combinedHp - (b.maxCombinedHp - b.combinedHp))[0]?.id ?? null;
    case 'green-vesicle':
      return (seats.find((s) => s.id === me.id) ?? ally ?? seats[0])?.id ?? null;
    case 'displace':
      return bestHarmed?.id ?? cancelId ?? frozenHarmed?.id ?? harmless?.id ?? null;
    case 'sow-discord':
      // The first pick (no target yet): a non-ally; the second: the likelier winner.
      return (choice.reason.targetSeatId ? byHighestHp(seats)[0] : bestHarmed)?.id ?? cancelId ?? frozenHarmed?.id ?? harmless?.id ?? null;
    // No Planning: pay a token when it has more than 2, else the HP while healthy, else the token.
    case 'no-planning':
      return me.combinedHp > 2 && (me.marks?.['rage'] ?? 0) <= 2 ? 'lose' : 'discard';
    // Qin Music: everyone recovers unless the bot is healthy and foes outnumber the allies; Searing Flame: 1 unit each at the weakest new foes.
    case 'qin-music': {
      const foes = others(view, me).filter((s) => !isAlly(me, s, view)).length;
      const friends = others(view, me).length - foes + 1;
      return me.combinedHp >= 3 && foes > friends ? 'lose' : 'recover';
    }
    // Fighting Soul's tie: a non-ally.
    case 'fighting-soul': {
      const foes = seats.filter((s) => !isAlly(me, s, view));
      return (foes.length > 0 ? foes : seats)[0]?.id ?? null;
    }
    case 'searing-flame': {
      const alloc = (o: PendingChoice['options'][number]) => {
        const step = o.effects.find((e) => e.kind === 'SkillStepEffect');
        return step && step.kind === 'SkillStepEffect' ? ((step.data?.['alloc'] as Record<string, number> | undefined) ?? {}) : {};
      };
      const fresh = choice.options
        .flatMap((o) => (o.shows.kind === 'seat' ? [{ o, seat: view.seats.find((s) => s.id === (o.shows as { seatId: string }).seatId)! }] : []))
        .filter(({ o, seat }) => seat && !isAlly(me, seat, view) && seat.id !== me.id && alloc(o)[seat.id] === 1)
        .sort((a, b) => a.seat.combinedHp - b.seat.combinedHp);
      return fresh[0]?.o.id ?? (choice.options.some((o) => o.id === 'done') ? 'done' : (choice.options[0]?.id ?? null));
    }
    // Strike at the Heart: pick a heart when one can be picked, discard a foe's and keep an ally's on top; else look only.
    case 'strike-at-the-heart': {
      const live = choice.options.find((o) => !o.disabled && o.shows.kind === 'card');
      if (live) return live.id;
      if (choice.options.some((o) => o.id === 'discard')) {
        const targetId = choice.reason.kind === 'ability' ? choice.reason.targetSeatId : undefined;
        const target = view.seats.find((s) => s.id === targetId);
        return target && isAlly(me, target, view) ? 'top' : 'discard';
      }
      return 'done';
    }
    case 'sow-revolt':
      return leastShownSuit(view, choice.reason.owner.seatId);
    // Grudge (the damager's choice): give the least useful heart card when it is spare or HP is 1, else lose the HP.
    case 'grudge': {
      const least = leastUseful(view, registry, choice.options.filter((o) => o.shows.kind === 'card').map((o) => o.id))[0];
      return least && (me.combinedHp <= 1 || keepRank(view, registry, least) < 3) ? least : 'lose-hp';
    }
    // Dazzle: the heart goes to a non-ally, else an ally; the take is a worn card first, else the hand; the taken card
    // goes to an ally, else the bot keeps it.
    case 'dazzle':
      if (seats.length === 0) return (choice.options.find((o) => o.shows.kind === 'card') ?? choice.options[0])?.id ?? null;
      if (seats.some((s) => s.id === me.id)) return (ally ?? me).id;
      return (firstNonAlly ?? harmless)?.id ?? null;
    // Brilliant Scheme: Chen Gong names a foe in the receiver's range; the receiver attacks a foe, else draws.
    case 'brilliant-scheme': {
      const named = choice.options.find((o) => o.shows.kind === 'seat');
      if (choice.options.some((o) => o.id === 'scheme-draw')) {
        const target = view.seats.find((s) => s.id === named?.id);
        return target && !isAlly(me, target, view) ? target.id : 'scheme-draw';
      }
      return (firstNonAlly ?? seats[0])?.id ?? null;
    }
    // Exposure: with a foe first, the partner is one of ours with the fewest equipment; with ours first, the foe with the most.
    case 'exposure': {
      const first = view.seats.find((s) => s.id === (choice.reason as { targetSeatId?: string }).targetSeatId);
      const mine = (s: Seat) => s.id === me.id || isAlly(me, s, view);
      if (first && !mine(first)) return [...seats.filter(mine)].sort((a, b) => equipCountOf(view, a.id) - equipCountOf(view, b.id))[0]?.id ?? seats[0]?.id ?? null;
      return [...seats.filter((s) => !mine(s))].sort((a, b) => equipCountOf(view, b.id) - equipCountOf(view, a.id))[0]?.id ?? seats[0]?.id ?? null;
    }
    // Whirlwind: the first choice is the option (attack a foe, else the damage, else decline); then the weakest non-ally.
    case 'whirlwind': {
      if (seats.length > 0) return (firstNonAlly ?? seats[0])?.id ?? null;
      const foes = others(view, me).filter((s) => !isAlly(me, s, view));
      if (foes.length === 0) return 'decline';
      return choice.options.find((o) => o.id === 'whirlwind-attack')?.id ?? choice.options.find((o) => o.id === 'whirlwind-damage')?.id ?? 'decline';
    }
    // Relief: for a foe-chosen... the answer by whose seat the draw helps: an ally draws; a foe discards a Weapon when it has one.
    case 'relief': {
      const target = view.seats.find((s) => s.id === (choice.reason as { targetSeatId?: string }).targetSeatId);
      const weapon = choice.options.find((o) => o.id !== 'relief-draw');
      if (target && (target.id === me.id || isAlly(me, target, view))) return 'relief-draw';
      return weapon?.id ?? 'relief-draw';
    }
    // Memory: the hurt ally first, else any ally; with no ally, don't give anything to a foe.
    case 'memory': {
      const mates = seats.filter((s) => s.id !== me.id && isAlly(me, s, view)).sort((a, b) => Number(hurt(b)) - Number(hurt(a)));
      return mates[0]?.id ?? 'decline';
    }
    // Secret Plan: the cards go to the ally with the fewest hand cards, else she keeps them.
    case 'secret-plan': {
      const mates = seats.filter((s) => s.id !== me.id && isAlly(me, s, view)).sort((a, b) => handSize(view, a) - handSize(view, b));
      return (mates[0] ?? me).id;
    }
    // Element of Surprise: the Tool that hits the most foes (or heals the most allies), else a Duel at a foe, else Draw Two.
    case 'element-of-surprise': {
      const has = (id: string) => choice.options.some((o) => o.id === `tool/${id}`);
      const foes = others(view, me).filter((s) => !isAlly(me, s, view));
      const friends = others(view, me).filter((s) => isAlly(me, s, view));
      const hurtFriends = [me, ...friends].filter(hurt).length;
      const hurtFoes = foes.filter(hurt).length;
      if (foes.length > friends.length && has('barbarians')) return 'tool/barbarians';
      if (foes.length > friends.length && has('hail-of-arrows')) return 'tool/hail-of-arrows';
      if (hurtFriends > hurtFoes && has('peach-garden')) return 'tool/peach-garden';
      if (foes.length > 0 && has('duel')) return 'tool/duel';
      return has('draw-two') ? 'tool/draw-two' : 'decline';
    }
    // Galloping General: 2 or more Sha and a foe out of reach, the fewer-card option; no Sha at all, the extra card; else decline.
    case 'galloping-general': {
      const shas = handCards(view, me).filter((c) => isShaCard(registry, c.definitionId)).length;
      if (shas >= 2 && farFoes(view, me).length > 0) return 'galloping-less';
      return shas === 0 ? 'galloping-more' : 'decline';
    }
    // Recommendation: the seat that draws is an ally, else the first seat offered.
    case 'recommendation':
      return (ally ?? harmless)?.id ?? null;
    case 'unyielding': {
      const pick = handSize(view, me) > 3 ? 'discard' : me.combinedHp > 1 ? 'damage' : 'discard';
      return choice.options.some((o) => o.id === pick) ? pick : choice.options[0].id;
    }
    default:
      return windChoice(view, me, choice, registry, rank) ?? fireChoice(view, me, choice, registry, rank) ?? forestChoice(view, me, choice, registry, rank) ?? mountainChoice(view, me, choice, registry, rank);
  }
}

// Whom Noble Candour is used on: the first foe with a hand to look at, else with a face-down General. Never an ally.
function candourTarget(view: GameState, me: Seat, ids: readonly string[], rank: TargetRanker | undefined): Seat | undefined {
  const foes = rankHarmTargets(view, me, ids.filter((id) => others(view, me).some((s) => s.id === id && !isAlly(me, s, view))), rank, lowestHpFirst);
  const faceDown = (s: Seat) => !!s.generals && (!s.generals.main.revealed || s.generals.deputy?.revealed === false);
  return foes.find((s) => handSize(view, s) > 0) ?? foes.find(faceDown);
}

// Whether the bot uses `skillId` now, in its Play Phase.
function wantsActive(view: GameState, me: Seat, skillId: string, registry: ContentRegistry, rank: TargetRanker | undefined): boolean {
  const hand = handCards(view, me);
  const spare = hand.filter((c) => keepRank(view, registry, c.instanceId) < 4);
  const allies = others(view, me).filter((s) => isAlly(me, s, view));
  switch (baseSkillId(skillId)) {
    // Reforge (a Hulao Gate Ally): while it holds a Weapon it will not equip.
    case 'ally-reforge':
      return spareReforgeWeapons(view, me, registry).length > 0;
    case 'battered-body':
      return me.combinedHp > 3 || (me.combinedHp > 2 && hand.some((c) => c.definitionId === 'peach'));
    case 'reconsider':
      return hand.some((c) => keepRank(view, registry, c.instanceId) < 3);
    // Swift and Deadly: a Sha in hand, a far foe to reach with it, and another card to spare.
    case 'kingdomWars:swift-and-deadly': {
      const sha = hand.find((c) => isShaCard(registry, c.definitionId));
      return !!sha && swiftTargets(view, me, registry, rank).length > 0 && ownCards(view, me).some((c) => c.instanceId !== sha.instanceId && keepRank(view, registry, c.instanceId) < 3);
    }
    case 'kingdomWars:noble-candour':
      return !!candourTarget(view, me, others(view, me).map((s) => s.id), rank);
    // Save the Heir: when hurt, as her removal gives 1 HP back. Once revealed she has nothing else to give; but when her side has the
    // skill already she is worth more, as one holder serves the whole Kingdom.
    case 'kingdomWars:save-the-heir':
      return hurt(me) && ![me, ...allies].some((s) => s.gainedSkills?.some((g) => g.ofPlayer && g.skillId === 'kingdomWars:bold-resolve'));
    // Shared Shackles: while a foe can be chained.
    case 'kingdomWars:shared-shackles':
      return others(view, me).some((s) => mayHarm(view, me, s, rank) && canBeChained(view, s.id, registry));
    // Call of Valour: once per game, so only when it pays: he is hurt, or an ally of his Kingdom draws too. (Its own Kingdom is a bot's seat's.)
    case 'kingdomWars:call-of-valour':
      return hurt(me) || allies.length > 0;
    // Winning Hearts: the engine offers it only with a hand above his maximum HP; looking and taking hearts costs nothing.
    case 'winning-hearts':
      return true;
    case 'green-vesicle':
      return spare.length > 0 && (hurt(me) || allies.some(hurt));
    // Warrior's Regret: a Sha to spare against a foe, or a poor card to stake when a foe holds cards.
    case 'warriors-regret':
      return others(view, me).some((s) => !isAlly(me, s, view) && handSize(view, s) > 0) && hand.some((c) => keepRank(view, registry, c.instanceId) < 3);
    // Battle's End: a small hand is cheap to spend, and 2 Sha or more are likely to win the Duel.
    case 'battles-end':
      return (hand.length <= 2 || hand.filter((c) => isShaCard(registry, c.definitionId)).length >= 2) && others(view, me).some((s) => !isAlly(me, s, view) && mayHarm(view, me, s, rank));
    // Banquet of Treachery: on a foe.
    case 'banquet-of-treachery':
      return others(view, me).some((s) => !isAlly(me, s, view) && handSize(view, s) + equipCountOf(view, s.id) > 0);
    // Harbor Suspicion: with a foe to take from.
    case 'harbor-suspicion':
      return others(view, me).some((s) => !isAlly(me, s, view) && handSize(view, s) + equipCountOf(view, s.id) > 0);
    // Bird Song: recast a spare Sha.
    case 'bird-song':
      return hand.filter((c) => isShaCard(registry, c.definitionId)).length >= 2;
    // Stabilize the Nation: only when taking a card back helps.
    case 'stabilize-the-nation':
      return returnable(view, me, registry).length > 0;
    // Cautious Action: 2 cards for 1 only pays when the Discard Phase would take them anyway.
    case 'cautious-action':
      return handCards(view, me).length - me.combinedHp >= 2;
    // Production: with an ally (or himself) hurt; a foe would draw for free.
    case 'production':
      return living(view).some((s) => (s.id === me.id || isAlly(me, s, view)) && hurt(s));
    case 'marriage':
      return spare.length >= 2 && (hurt(me) || allies.some((s) => hurt(s) && genderOf(s, registry) === 'male'));
    case 'sow-revolt':
      return others(view, me).some((s) => mayHarm(view, me, s, rank));
    // Unprecedented: tokens to spare and a Sha to use against a foe in armor. Divine Anger: 6 tokens, HP to spare and 2 foes.
    case 'unprecedented':
      return (me.marks?.['rage'] ?? 0) >= 2 && handCards(view, me).some((c) => isShaCard(registry, c.definitionId)) && others(view, me).some((s) => !isAlly(me, s, view) && equipCountOf(view, s.id) > 0);
    case 'divine-anger':
      return (me.marks?.['rage'] ?? 0) >= 6 && me.combinedHp > 2 && others(view, me).filter((s) => !isAlly(me, s, view)).length >= 2;
    // Searing Flame: at least 2 foes to burn.
    case 'searing-flame':
      return others(view, me).filter((s) => !isAlly(me, s, view)).length >= 2;
    // Strike at the Heart: a foe with hand cards to look at.
    case 'strike-at-the-heart':
      return others(view, me).some((s) => !isAlly(me, s, view) && handSize(view, s) > 0);
    // Brilliant Scheme: an ally to give a spare Sha or equipment card to.
    case 'brilliant-scheme':
      return allies.length > 0 && handCards(view, me).some((c) => (isShaCard(registry, c.definitionId) || registry.cards.get(c.definitionId)?.category === 'equipment') && keepRank(view, registry, c.instanceId) < 4);
    // Exposure: hurt, and a foe with more equipment than one of ours, the difference below the HP missing.
    case 'exposure': {
      const missing = me.maxCombinedHp - me.combinedHp;
      const ours = living(view).filter((s) => s.id === me.id || isAlly(me, s, view));
      return missing > 0 && living(view).some((f) => !isAlly(me, f, view) && f.id !== me.id && ours.some((p) => equipCountOf(view, f.id) > equipCountOf(view, p.id) && equipCountOf(view, f.id) - equipCountOf(view, p.id) < missing));
    }
    // Horsebow: a spare card to discard, and a foe to reach or a foe's card to take (any spare card with a foe out of reach).
    case 'horsebow':
      return hand.some((c) => keepRank(view, registry, c.instanceId) < 3) && others(view, me).some((s) => !isAlly(me, s, view));
    // Relief: once per game, for a hurt ally (or himself) that a foe has in range.
    case 'relief':
      return living(view).some((a) => (a.id === me.id || isAlly(me, a, view)) && hurt(a) && living(view).filter((f) => f.id !== a.id && !isAlly(me, f, view) && ringDistance(view, f, a) <= 1).length >= 1);
    // Rejection: a foe whose hand the 2 cards would lift above his own, else an ally still short of cards.
    case 'rejection': {
      const mine = handSize(view, me);
      return others(view, me).some((s) => (!isAlly(me, s, view) && handSize(view, s) + 2 > mine) || (isAlly(me, s, view) && handSize(view, s) < 3)) || mine < 2;
    }
    // Fallen Heir (the attack other seats make on him): when he is a foe within reach, the Sha is offered only then; spend 2
    // Betrayals when he is hurt or weak.
    case 'fallen-heir': {
      const heir = others(view, me).find((s) => s.generals?.main.generalDefinitionId === 'liu-feng' && !isAlly(me, s, view));
      return !!heir && heir.combinedHp <= 2;
    }
    // Surrender: once she is 2 HP down, with 2 or more cards to give an ally.
    case 'surrender':
      return me.maxCombinedHp - me.combinedHp >= 2 && ownCards(view, me).length > hand.length && allies.length > 0;
    // Corporal Punishment: a foe holding cards, and a card to spare.
    case 'corporal-punishment':
      return others(view, me).some((s) => !isAlly(me, s, view) && handSize(view, s) > 0) && hand.some((c) => keepRank(view, registry, c.instanceId) < 2);
    // Pity: an ally to receive a card and a foe holding more cards than it.
    case 'pity': {
      const mates = others(view, me).filter((s) => isAlly(me, s, view));
      const foes = others(view, me).filter((s) => !isAlly(me, s, view));
      return mates.some((m) => foes.some((f) => handSize(view, f) > handSize(view, m)));
    }
    // Element of Surprise: a hand of 3 or more, and a foe to hit.
    case 'element-of-surprise':
      return hand.length >= 3 && others(view, me).some((s) => !isAlly(me, s, view));
    // Recommendation: a card to spare and an ally to draw.
    case 'recommendation':
      return allies.length > 0 && hand.some((c) => keepRank(view, registry, c.instanceId) < 3);
    // Dazzle: a heart card to spare and another seat to give it to.
    case 'dazzle':
      return spare.some((c) => c.suit === 'heart') && others(view, me).length > 0;
    case 'sow-discord': {
      const males = others(view, me).filter((s) => genderOf(s, registry) === 'male' && !isAway(view, s.id));
      return males.length >= 2 && males.some((s) => mayHarm(view, me, s, rank));
    }
    case 'kindness': {
      // Identity's threshold (2) also for a variant (Benevolence heals at 3): legal, not smart.
      const given = givenByEitherGeneral(view, me.id, skillId);
      return allies.length > 0 && (hand.length > 3 || (hurt(me) && given < 2 && hand.length >= 2));
    }
    default:
      return wantsFireActive(view, me, skillId, registry, rank) ?? wantsForestActive(view, me, skillId, rank) ?? wantsMountainActive(view, me, skillId, registry, rank) ?? false;
  }
}

const ACTIVE_ORDER = {
  early: ['ally-reforge', 'kingdomWars:save-the-heir', 'winning-hearts', 'battered-body', 'kingdomWars:swift-and-deadly', 'kingdomWars:noble-candour', 'reconsider', 'green-vesicle', 'marriage', 'shackle', 'heavens-justice', 'ambush', 'rouse-the-tiger', 'alliance'],
  late: ['kingdomWars:shared-shackles', 'searing-flame', 'strike-at-the-heart', 'sow-revolt', 'sow-discord', 'dazzle', 'element-of-surprise', 'pity', 'corporal-punishment', 'cautious-action', 'production', 'surrender', 'stabilize-the-nation', 'warriors-regret', 'bird-song', 'harbor-suspicion', 'battles-end', 'banquet-of-treachery', 'horsebow', 'relief', 'rejection', 'recommendation', 'exposure', 'brilliant-scheme', 'kindness', 'assault', 'upheaval', 'instigate', 'direct-instruction', 'kingdomWars:call-of-valour'],
} as const;

// The active skill to use now from `group`, if any: offered and wanted (using it
// reveals its General: a bot has no reason to hide).
export function pickActiveSkill(view: GameState, me: Seat, legal: Action[], registry: ContentRegistry, group: 'early' | 'late', rank?: TargetRanker): UseSkill | undefined {
  const offered = legal.filter((a): a is UseSkill => a.kind === 'UseSkillAction' && a.owner.kind === 'general');
  for (const skillId of ACTIVE_ORDER[group]) {
    // A variant is offered under its own id and used like its base.
    const action = offered.find((a) => a.owner.kind === 'general' && baseSkillId(a.owner.skillId) === skillId);
    if (!action || action.owner.kind !== 'general') continue;
    if (wantsActive(view, me, action.owner.skillId, registry, rank)) return action;
  }
  return undefined;
}

// Whether `action` uses the General skill `skillId` in its stronger version.
const usesStronger = (view: GameState, me: Seat, action: UseConversion, skillId: string, registry: ContentRegistry): boolean =>
  action.via.owner.kind === 'general' && action.via.owner.skillId === skillId && strengthenedSkillIds(view, me.id, registry).includes(skillId);
// Strengthened, Fighting Saint takes any hand card. In its Play Phase the bot turns to it last, with no better play left for its cards.
export const takesAnyCard = (view: GameState, me: Seat, action: UseConversion, registry: ContentRegistry) => usesStronger(view, me, action, 'fighting-saint', registry);
// Strengthened, Dragon Courage draws a card for each use, so it beats the plain card.
export const drawsForUse = (view: GameState, me: Seat, action: UseConversion, registry: ContentRegistry) => usesStronger(view, me, action, 'dragon-courage', registry);

// The card a Fighting Saint that takes any card spends as a Sha, or undefined. In a play at `targets`: the least useful, but no Peach,
// Shan, Wine or Wuxie, and none the first target's armor or skill would stop. In an answer (`targets` null): any but a Peach, those kinds last.
const KEPT_CARDS: ReadonlySet<string> = new Set(['peach', 'shan', 'wine', 'wuxie']);
function anyCardForSha(view: GameState, me: Seat, ids: readonly string[], targets: Target[] | null, registry: ContentRegistry): string | undefined {
  const mine = usableHandCards(view, me.id);
  const cards = leastUseful(view, registry, ids).flatMap((id) => mine.filter((c) => c.instanceId === id));
  const loose = cards.filter((c) => !KEPT_CARDS.has(registry.cards.get(c.definitionId)?.playsAs ?? c.definitionId));
  if (!targets) return (loose[0] ?? cards.find((c) => c.definitionId !== 'peach'))?.instanceId;
  const [first] = targets;
  const stopped = (c: CardInstance) => first?.kind === 'seat' && wouldStop(view, { card: usedCardFrom([c], 'sha'), userSeatId: me.id, targetSeatId: first.seatId }, registry);
  return loose.find((c) => !stopped(c))?.instanceId;
}

// Whether a conversion is worth it: the least useful cards it would take hold no
// Peach (using it reveals its General: a bot has no reason to hide).
export function conversionSpare(view: GameState, me: Seat, action: UseConversion, registry: ContentRegistry): boolean {
  const owned = conversionsOf(view, me.id, registry).find((o) => o.conversion.id === action.via.conversionId && sameAbilityOwner(o.owner, action.via.owner));
  if (!owned) return false;
  // A conversion of no cards is paid for another way (Wine Poems: turning face down costs the next turn): a boost in the
  // Play Phase is never worth it, but answering a window (a rescue from dying) is.
  const needed = cardsNeeded(owned.conversion, view, me.id);
  if (needed === 0) return !!action.pendingResponseId;
  // A deferred claim (Bewilder): a true claim whenever a hand card is the named
  // card; a bluff only with more than 4 cards.
  if (owned.conversion.deferred) {
    const truthful = conversionCards(view, me.id, owned.conversion, registry).some((c) => c.definitionId === owned.conversion.as);
    return truthful || handCards(view, me).length > 4;
  }
  const from = conversionCards(view, me.id, owned.conversion, registry);
  const usable = from.map((c) => c.instanceId);
  if (takesAnyCard(view, me, action, registry)) return anyCardForSha(view, me, usable, action.pendingResponseId ? null : action.targets, registry) !== undefined;
  const cards = fillSelection(view, { min: needed, barred: barredPicks(view, me.id, from, registry) }, leastUseful(view, registry, usable));
  return cards.length === needed && !cards.some((id) => definitionIdOf(view, id) === 'peach');
}

// The conversion abilities whose card selection the bot fills (least useful first). A variant with an Identity base is
// covered by it; 'kingdomWars:scrutinize' has none and is listed here (the bot never starts it: it does not play Amass yet).
export const CONVERSION_SKILLS: ReadonlySet<string> = new Set(['kingdomWars:scrutinize', 'fighting-saint', 'dragon-courage', 'overturned-country', 'first-aid', 'country-scene', 'surprise', 'fire-strategy', 'see-through', 'random-strike', 'dueling-heroes', 'blockade', 'wine', 'strategic-pass', 'forbid-drink', 'soul-of-the-dragon', 'war-god', 'fierce-fire', 'determination']);
