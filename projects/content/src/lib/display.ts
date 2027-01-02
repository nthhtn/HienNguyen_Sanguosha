import type { SkillTrait } from './skillTraits';
import { cardsData, CardData } from '../../data/cards';
import { generalsData } from '../../data/generals';
import { kingdomWarsCardData } from './kingdomWarsCards';
import { packCardData } from './packs';
import { kingdomWarsDifferenceNote, kingdomWarsGeneralRecords } from './kingdomWarsGenerals';
import { skillIdOf } from './skillId';
import { baseSkillId, lookupWithBase } from './kingdomWarsBase';
import { kingdomWarsGeneralId, baseGeneralId, isKingdomWarsGeneralId } from './generalIds';
import { soldierName } from './soldiers';
import viCards from '../../data/locales/vi/cards.json';
import viKingdomWarsCards from '../../data/locales/vi/kingdom-wars-cards.json';
import viPackCards from '../../data/locales/vi/pack-cards.json';
import viGenerals from '../../data/locales/vi/generals.json';
import viKingdomWarsGenerals from '../../data/locales/vi/kingdom-wars-generals.json';
import viProse from '../../data/locales/vi/prose.json';

// One language's names and rules text, keyed by the same ids as the English data. A missing
// id, skill or field reads English, so a language can be filled in piece by piece.
export interface GeneralTranslation {
  name: string;
  title?: string;
  skills?: Record<string, { name: string; text?: string }>;
}
export interface CardTranslation {
  name: string;
  text?: string;
}
const GENERAL_TEXT: Record<string, Record<string, GeneralTranslation>> = { vi: viGenerals };
const CARD_TEXT: Record<string, Record<string, CardTranslation>> = { vi: viCards };

// Names and text of cards only the Kingdom Wars deck has, by card id; a card Identity also has is in CARD_TEXT.
const KINGDOM_WARS_CARD_TEXT: Record<string, Record<string, CardTranslation>> = { vi: viKingdomWarsCards };
export function kingdomWarsCardTranslation(id: string, locale: string): CardTranslation | null {
  return lookup(KINGDOM_WARS_CARD_TEXT, locale)?.[id] ?? null;
}

// Names and text of the cards only an add-on pack has.
const PACK_CARD_TEXT: Record<string, Record<string, CardTranslation>> = { vi: viPackCards };

// The Kingdom Wars deck's Generals, by their id (which is Identity's id when Identity has the General, so the
// two tables never mix: a Kingdom Wars entry always reads its own file). Everything a translation can hold
// is optional, so a language can be filled in piece by piece.
export interface KingdomWarsGeneralTranslation {
  name: string;
  title?: string;
  // Keyed by the skill id of the Kingdom Wars English skill name (skillIdOf).
  skills?: Record<string, { name: string; text?: string }>;
  differenceNote?: string;
  // Each Synergistic Partners entry translated whole, in the English list's order.
  partners?: string[];
}
const KINGDOM_WARS_GENERAL_TEXT: Record<string, Record<string, KingdomWarsGeneralTranslation>> = { vi: viKingdomWarsGenerals };
export function kingdomWarsGeneralTranslations(locale: string): Record<string, KingdomWarsGeneralTranslation> {
  return lookup(KINGDOM_WARS_GENERAL_TEXT, locale) ?? {};
}

export interface KingdomWarsGeneralDisplayData {
  name: string;
  title: string | null;
  skills: { name: string; text: string }[];
  differenceNote: string | null;
  partners: string[];
}

export function kingdomWarsGeneralDisplayData(id: string, locale = 'en'): KingdomWarsGeneralDisplayData | null {
  const record = kingdomWarsGeneralRecords().find((g) => g.id === id);
  if (!record) return null;
  const translated = lookup(kingdomWarsGeneralTranslations(locale), id);
  const partners = translated?.partners;
  return {
    name: translated?.name ?? record.name,
    title: translated?.title ?? record.title ?? null,
    skills: record.skills.map(({ name, text }) => {
      const skill = lookup(translated?.skills, skillIdOf(name));
      return { name: skill?.name ?? name, text: skill?.text ?? text };
    }),
    differenceNote: translated?.differenceNote ?? kingdomWarsDifferenceNote(id),
    partners: partners && partners.length === record.synergisticPartners.length ? partners : record.synergisticPartners,
  };
}

// Every General and card id, from the English data (the ids a translation has to cover).
export const generalIds = (): string[] => Object.keys(generalsData);
export const cardIds = (): string[] => Object.keys(cardsData);
// The ids the Vietnamese review file can list for Generals: Identity's, then the Kingdom Wars deck's written
// `kingdomWars:<id>` (their ids overlap Identity's, so they need the prefix).
export const reviewGeneralIds = (): string[] => [...generalIds(), ...kingdomWarsGeneralRecords().map((g) => kingdomWarsGeneralId(g.id))];

// The translations of a language, exported for the parity spec.
export function generalTranslations(locale: string): Record<string, GeneralTranslation> {
  return lookup(GENERAL_TEXT, locale) ?? {};
}
export function cardTranslations(locale: string): Record<string, CardTranslation> {
  return lookup(CARD_TEXT, locale) ?? {};
}

export interface GeneralDisplayData {
  name: string;
  title: string | null;
  // inGame is set for Kingdom Wars skills only: false when the game does not play this skill yet. Absent means in the game.
  // traits comes from generalDisplayData with inGame, as does slotOnly, set for a skill tied to one slot.
  // id is the skill the game plays for the line (its name may differ), absent when it plays none. strengthens lists the skills
  // the line's own skill makes stronger, each with its stronger text (Bestowed Command).
  skills: { name: string; text: string; id?: string; inGame?: boolean; traits?: SkillTrait[]; slotOnly?: 'main' | 'deputy'; strengthens?: { name: string; text: string }[] }[];
}
export type SkillLine = GeneralDisplayData['skills'][number];

// Presentation-facing view of a general's data file, so UI code never imports
// raw content JSON. `inGame` is added by generalDisplayData (generalDisplay.ts), which needs the skill
// registry; this file must not import it, since the General skills import this file.
export function generalTextData(id: string, locale = 'en'): GeneralDisplayData | null {
  const soldier = soldierName(id, locale);
  if (soldier !== null) return { name: soldier, title: null, skills: [] };
  if (isKingdomWarsGeneralId(id)) {
    const kingdomWars = kingdomWarsGeneralDisplayData(baseGeneralId(id), locale);
    if (!kingdomWars) return null;
    return { name: kingdomWars.name, title: kingdomWars.title, skills: kingdomWars.skills };
  }
  if (!Object.prototype.hasOwnProperty.call(generalsData, id)) return null;
  const data = generalsData[id];
  const translated = lookup(generalTranslations(locale), id);
  return {
    name: translated?.name ?? data.name,
    title: translated?.title ?? data.title ?? null,
    skills: data.skills.map(({ name, text }) => {
      const skill = lookup(translated?.skills, skillIdOf(name));
      return { name: skill?.name ?? name, text: skill?.text ?? text };
    }),
  };
}

export interface CardDisplayData {
  name: string;
  category: CardData['category'];
  subtype: NonNullable<CardData['subtype']> | null;
  range: number | null;
  // Horses only: defensive (+1) or offensive (-1).
  mount: 'defensive' | 'offensive' | null;
  text: string | null;
}

// Presentation-facing view of a card's data file (rules text etc.).
export function cardDisplayData(id: string, locale = 'en'): CardDisplayData | null {
  if (!Object.prototype.hasOwnProperty.call(cardsData, id)) return kingdomWarsDisplayData(id, locale);
  const data = cardsData[id];
  const translated = lookup(cardTranslations(locale), id);
  return {
    name: translated?.name ?? data.name,
    category: data.category,
    subtype: data.subtype ?? null,
    range: data.range ?? null,
    mount: data.mount ?? null,
    text: translated?.text ?? data.text ?? null,
  };
}
function kingdomWarsDisplayData(id: string, locale: string): CardDisplayData | null {
  const data = kingdomWarsCardData(id);
  if (!data) return packDisplayData(id, locale);
  const translated = kingdomWarsCardTranslation(id, locale);
  return {
    name: translated?.name ?? data.name,
    category: data.category,
    subtype: data.subtype,
    range: data.range,
    mount: null,
    text: translated?.text ?? data.text,
  };
}

function packDisplayData(id: string, locale: string): CardDisplayData | null {
  const data = packCardData(id);
  if (!data) return null;
  const translated = lookup(PACK_CARD_TEXT, locale)?.[id];
  return {
    name: translated?.name ?? data.name,
    category: data.category,
    subtype: data.subtype,
    range: data.range,
    mount: data.mount,
    text: translated?.text ?? data.text,
  };
}

// What an optional ability does, for its ask, in the game's own terms.
// '{target}' stands for the seat it is aimed at.
const ABILITY_HINTS: Record<string, string> = {
  'eight-trigrams': 'Judge: on red, it counts as a Dodge',
  breastplate: 'Discard it to prevent the damage',
  'gender-swords': "{target} discards a hand card or lets you draw 1 card",
  'dragon-phoenix': 'Make {target} discard a card?',
  axe: 'Discard 2 cards to make your Slash hit {target}',
  'green-dragon-blade': 'Play another Slash at {target}',
  'ice-sword': "Prevent the damage and discard 2 of {target}'s cards instead",
  longbow: "Discard one of {target}'s Mounts",
  'evil-hero': 'Take the card that damaged you into your hand',
  feedback: "Take one of {target}'s cards",
  'fierce-wind': 'Discard a Star: a seat takes 1 more fire damage until your next turn',
  'heavy-fog': 'Discard a Star for each seat: they take only lightning damage until your next turn',
  'seven-stars': 'Exchange hand cards for Stars',
  'breaking-links': 'Take an extra turn after this one',
  'complete-kill-turn': 'Pay an Endurance Token: only you and the dying seat can use Peach this turn',
  'qin-music': 'Make every player recover or lose 1 HP',
  study: 'Flip the top 5 cards and take one of each suit',
  tribute: 'Take a card from each other seat, then turn your seat over',
  unyielding: 'Judge: unless it is a heart, {target} discards 2 hand cards or takes 1 damage',
  'bestowed-rouse': 'Draw 2 cards, then give any of them away',
  'heavens-envy': 'Take the judgment card into your hand',
  devil: "Replace {target}'s judgment card with one of your hand cards",
  'river-goddess': 'Judge: keep each black card and judge again; a red card ends it',
  'kingdomWars:goddess-luo': 'Judge: set each black card aside and judge again or stop; a red card ends it, then take the black cards',
  'bare-the-chest': 'Draw 1 fewer card; your Slash and Duel deal 1 more damage this turn',
  raid: 'Instead of drawing, take a hand card from 1 or 2 other seats',
  'brave-gesture': 'Draw 1 more card',
  'gathering-wisdom': 'Draw 1 card',
  'kingdomWars:envious-moon': 'Draw 1 card',
  'kingdomWars:warrior-lady': 'Draw 2 cards',
  'iron-cavalry': "Judge: on red, {target} can't play a Dodge against this Slash",
  'iron-cavalry/strengthened': "Judge: unless it is a spade, {target} can't play a Dodge against this Slash",
  astrology: 'Look at the top cards of the draw pile and put them back in any order',
  displace: 'Discard 1 card to move the Slash to another seat in your attack range',
  'self-restraint': 'Skip your Discard Phase',
  entrench: 'Turn face down and draw 3 cards',
  godspeed: 'Skip phases to use a Slash on any seat, ignoring distance',
  'strong-bow': 'Make your Slash unblockable for {target}',
  fantasy: 'Discard a heart card to pass the damage to another seat',
  'refusing-death': 'Turn the top card of the draw pile under your General to stay alive',
  'lightning-strike': 'A seat of your choice judges: on a spade it takes 2 thunder damage',
  'dark-magic': "Replace {target}'s judgment card with a black card, and take the old one",
  'eternal-loyalty': 'A seat of your choice draws up to its max HP',
  'kingdomWars:eternal-loyalty': 'A seat of your choice draws up to its max HP, but never above 5 cards',
  'kingdomWars:bequeathed-strategy': 'Look at the top 2 cards of the draw pile, then give one to any player and the other to any player',
  'kingdomWars:prudence': 'Another seat of your Kingdom draws 1 card',
  'kingdomWars:divine-wisdom': 'Discard all your hand cards; if you discard at least as many as your HP, recover 1 HP',
  'kingdomWars:call-of-valour': 'Every seat of your Kingdom draws 3 cards; if your Kingdom has the fewest seats, recover 1 HP',
  'kingdomWars:close-combat': 'When you use Sha, you can add one more target within distance 1 of you and in your attack range',
  'kingdomWars:swift-and-deadly': 'Discard a card and choose a seat; your distance to it counts as 1 until the end of the turn',
  'kingdomWars:deathly-counsel': 'Discard a card from the hand or equipment area of another seat',
  'kingdomWars:with-the-tide': 'Draw 1 card when a seat of your Kingdom brings another seat to dying; lose 1 HP when another seat of your Kingdom dies',
  'kingdomWars:celebrity': 'Damage to you from a seat with a hidden General is reduced by 1',
  'kingdomWars:comity': 'When cards you discard or lose from your hand or equipment area would go to the discard pile, give them to another seat instead',
  'kingdomWars:double-edged': 'Compete with another seat; if you win, use Sha on the loser or a seat of its Kingdom, ignoring distance; if not, your Play Phase ends',
  'kingdomWars:insanity-axe': 'After your Sha damages {target}, move a card of its equipment area into yours, or discard it',
  'kingdomWars:dauntless': 'Discard a Basic card from your hand; {target} then discards an Equipment card or takes 1 damage from you',
  'kingdomWars:grain-supply': 'Give {target} one of your Farms',
  'kingdomWars:guardian-aid': "Put one of your Equipment cards into a player's free slot; then you may discard a card of a player at distance 1 from them",
  'kingdomWars:quiet-growth': 'Draw 2 cards; they count toward your hand limit',
  'kingdomWars:keep-the-realm': 'A player of your Kingdom lost their last hand card; they draw 1 card',
  'kingdomWars:noble-candour': 'Show another player your hand; then look at theirs and you may discard a black card of it, or look at their face-down Generals',
  'kingdomWars:decoy-walls': 'The target of the Sha draws 1 card, then discards 1 card',
  'kingdomWars:thousand-illusions': 'Put the top card of the draw pile on this General as an Illusion; if its suit is already there, it is discarded',
  'kingdomWars:gentlewoman': 'Revealed: draw 2 cards. Removed: recover 1 HP',
  // `<ability>/card`: what an ask about a card says, as its question ({card} at {target}).
  'kingdomWars:thousand-illusions/card': 'Discard an Illusion to cancel {card} on {target}?',
  'kingdomWars:bold-resolve/card': 'Take back {card}?',
  'kingdomWars:poisoned-wine': 'Discard a hand card; {target} counts as using Wine, then takes 1 damage from you',
  'kingdomWars:palace-revolt': 'You killed someone in the turn that just ended; draw 3 cards',
  'kingdomWars:stirring-edict': 'Refill your hand and recover to 2 HP?',
  'kingdomWars:quiet-respect': 'Instead of drawing, look at the top 4 cards of the draw pile, take 2 and put the rest at the bottom',
  'kingdomWars:forget-grudges': 'You and {target} each draw 1 card',
  'kingdomWars:bar-the-river': "Lower {target}'s hand limit by 1 until the turn ends",
  'kingdomWars:shared-shackles': 'Chain another player; then you are chained too',
  'kingdomWars:fight-to-the-death': 'Discard 1 card of every chained player, you included',
  'kingdomWars:extortion': 'Instead of drawing, take 1 card from every other player',
  'kingdomWars:passion': 'Draw 1 card',
  'kingdomWars:eagles-flight': 'Raise or lower the number of your card by 3',
  'kingdomWars:sneak-attack': 'Judge, then choose a player at distance 1: this turn they cannot use or play hand cards of that colour',
  'kingdomWars:fallen-soul': 'This turn, you have Heroic Demeanor and Heroic Spirit',
  'kingdomWars:pierce-the-heart': 'Prevent the damage; the target discards all Equipment and loses 1 HP, or removes their Deputy General',
  'kingdomWars:femme-fatale': 'Reveal this General; while it is revealed, other seats cannot reveal Generals in your turn',
  'kingdomWars:impetus-for-conflicts': 'Discard an Equipment card to hide a General of a seat whose Generals are both revealed',
  nirvana: 'Discard every card, draw 3, recover to 3 HP and turn face up',
  'kingdomWars:resurrection': 'Discard every card, draw 3, recover to 3 HP and turn face up and unchained',
  'eight-arrays': 'Judge: on red, it counts as a Dodge',
  'sudden-attack': "Discard one of {target}'s cards",
  'dueling-heroes': 'Instead of drawing, judge and take the card; cards of the other colour can be used as Duel this turn',
  'unnatural-death': "Take all of {target}'s cards into your hand",
  'fallen-bloom': 'Take the club card into your hand',
  'wine-poems': 'Turn face up',
  exile: 'A seat of your choice turns over and draws cards',
  resurgence: 'Instead of drawing, reveal cards: each heart recovers 1 HP, the rest go to your hand',
  'intense-edge': 'Compete with {target}; if you win, take one of its cards',
  'brave-spirit': 'A seat of your choice draws and discards cards',
  charity: 'Draw 2 more cards; with more than 5, give half to the seat with the fewest',
  'clever-change': 'Discard a hand card to skip this phase',
  soar: 'Discard 2 hand cards to discard 1 card from your judgment area',
  asura: 'Discard a hand card to discard a judgment card of the same suit',
  'ally-reforge': 'Discard a Weapon from your hand to draw 1 card',
  'military-farm': 'Judge: a card that is not a heart becomes a Farm under your General',
  decentralization: 'Skip your Play Phase; at the end of your turn another seat takes an extra turn',
  stubborn: 'Give one of the discarded cards back and take the rest',
  'kingdomWars:stabilization': 'Give one of the discarded cards back and take the rest, if there are any',
  lament: 'Discard a card: {target} judges, and a heart, diamond, club or spade has its effect',
  incarnation: 'Choose a skill of one of your Forms',
  instigate: 'Choose a seat to play a Slash at you, or you discard one of its cards',
  'direct-instruction': "Place an Equipment card from your hand in another seat's empty slot, then draw 1 card",
  'seem-foolish': 'Gain 1 max HP and 1 HP, and keep Fierce General for good',
  exaltation: 'Let Cao Pi draw 1 card',
  rescued: 'A Peach from another Wu seat heals 2 HP instead of 1',
  takeover: 'Let {target} Compete with you; if you win, you keep both cards',
  'violent-tyrant': 'Let Dong Zhuo flip a Judgment card: on a spade he heals 1 HP',
  chastity: 'Flip a second judgment card; it replaces the first',
  'plotting-for-power': 'Draw 1 card, then set 1 hand card aside as a Rite',
  insurrection: 'Recover 1 HP or draw 2 cards, then lose 1 max HP and gain Rejection',
  rejection: 'Discard 1 Rite: a seat draws 2 cards, and takes 1 damage if it then has more hand cards than you',
  'self-defense': 'Draw as many extra cards as HP lost, then skip your Play Phase',
  'reliant-on-valor': 'Damaged by a red Sha or a Sha with Wine: lose 1 max HP',
  horsebow: 'Discard 1 card: your Sha reaches any distance this turn; an Equipment card also lets you discard 1 card of another seat',
  relief: 'Once per game: choose a seat; each seat with it in range discards 1 Weapon or lets it draw 1 card',
  'fierce-fire': 'A normal Sha as a Fire Attack: it takes 1 more target, but you lose 1 HP if it deals damage',
  'strong-wine': 'Set Sha aside as Alcohol Tokens, or discard 1 Alcohol Token: the dying seat recovers 1 HP',
  pity: 'Two seats with different hand sizes: the smaller takes a random card from the larger and shows it; not a spade, you draw 1',
  memory: 'Choose a seat that did not kill you: it recovers 1 HP and draws 3 cards',
  'paternal-souls': 'Instead of drawing, flip the top 2 cards and keep them; if they differ in colour, gain Roar and Fighting Saint this turn',
  aspiration: 'Flip face down and return with as much HP as there are Forces still in the game',
  'sneak-attack': 'Judge: unless it is a heart, the target loses 1 max HP instead of taking damage',
  'secret-plan': 'Judge: on black, draw as many cards as HP lost and give them all to one seat',
  'weigh-the-elephant': 'Reveal 4 cards, keep any whose ranks sum below 13',
  benevolence: 'Give your whole hand to a dying seat, turn over, it recovers 1 HP',
  'refined-strategy': 'Draw 2 cards if you used at least as many cards this turn as your HP',
  'vanishing-act': 'On your turn, another seat loses its last hand card: deal it 1 damage',
  extermination: 'A black Tool with 1 target may take 1 more target',
  'progressive-strategy': "A card of the same suit or number as your last one: draw 1 card",
  'arrow-of-the-north': "First damage in a turn: recover 1 HP; later damage: lose 1 HP",
  'stabilize-the-nation': "Play Phase: a seat takes back 1 equipped card; if its reach shrinks, draw 1 card",
  'warriors-regret': "Play Phase: both show a hand card; Sha against no Shan deals 1 damage, no Sha against Shan takes a card",
  'determination': "At 1 HP your Shan are only Sha",
  'collect-firewood': "Another seat's End Phase: with equal hands, you both draw 1 card",
  'bird-song': "Play Phase: recast a Sha; after 2, a male player draws 2 cards",
  'harbor-suspicion': "Play Phase: show your hand, discard one colour, take from that many seats",
  'battles-end': "Play Phase: your whole hand is a Duel; you and whoever it damages draw 1 card",
  'rally-to-the-king': "Lord: discard a card to ask Shu for a Sha; the giver draws 1 card",
  'expand-and-recover': "After damage: a player judges; red recovers 1 HP, black draws",
  'clear-insight': "Start of Play Phase: give your hand away; that player plays instead",
  'rise-and-decline': "Lord, once per game: Wei players heal you, then take damage",
  'banquet-of-treachery': "Play Phase: a player discards a card, or gives up their equipment",
  'promote-learning': "End Phase: players draw 1 card, then put 1 card on the deck",
  'imperial-command': "Lord: players next to you are within Wu\u2019s attack range",
  'inspire-courage': "Swap hands with a smaller hand to use a Basic card",
  'trap': "After targeting one player: borrow a card of theirs; unused, lose 1 HP",
  'living-ink': "Put a black non-Basic card on the deck to use a Basic card",
  'secure': "A spade card with no damage this phase: a target draws 1 card",
  'fierce-assault': "Play Phase starts: draw 2; hand limit is the damage you then deal",
  'feign-innocence': "Need a Shan: the turn player draws 1, then you discard from the largest hand",
  'lure': "End Phase: a seat discards one of your hand cards; unless it is a Sha, take one of its cards",
  'loyal-bravery': "Your Sha is dodged: give the Shan away, then you may use another Sha on the same seat",
  'keen-insight': "Play Phase: reveal a card of another seat; cards of its type you use may draw 1 card",
  'image-offering': "Another seat's Play Phase: draw 2 and give 2; if it kills no one, lose 1 HP",
  'production': "Discard a card of a new type; a hurt seat judges: black, it draws its lost HP; red, you turn over",
  'justice-and-mercy': "A seat turns over or is chained: it may draw 1 card",
  'enemy-foresight': "Shan: may put the top card on your General; discard it to take 1 Sha from another seat's Play Phase",
  'ruin-with-slander': "Your Sha or black Tool has 1 target: another player gives you a card and uses it, or is targeted too",
  'pride': "A male damages you: discard an Equipment card to take 1 less",
  'reckless-abandon': "Your black Basic card is discarded: place it on another player as Starvation",
  'bold-strategy': "A seat in range starts judging: discard 1 card there as a Sha on it; no damage, draw 1",
  'eavesdrop': "A turn ends with no card used on others: draw 1, or take a worn card",
  'surrender': "Once per game: give all worn cards; the receiver heals you, or damages seats you pick",
  'distant-charge': "Your turn: each card used brings others 1 closer; all at distance 1, ignore Armor and Sha takes 1 more target",
  'cautious-action': 'Discard 2 cards to draw 1 card',
  'uphold-unity': 'End Phase: show your hand; if it is one colour, up to that many seats draw 1 card',
  'burn-the-city': 'Every other seat discards X cards or takes 1 fire damage (once per game)',
  'anxious-fear': "Compete when another seat's turn starts: win, it skips its Play Phase; lose, its distance to you counts as 1",
  plead: 'A third seat gives you 1 hand card; unless it is a Shan, that seat is also a target of the Sha',
  'release-into-abyss': 'Put a card of yours that is about to be discarded on top of the Draw Pile',
  'blunt-words': 'Pick a seat: it turns up the top card; Equipment is worn and heals 1 HP, any other card goes to its hand',
  'nerves-of-steel': 'Draw 1 card and end the current turn after you deal damage',
  'seize-weapon': 'Discard 1 card: take the Weapon of the seat whose Sha damaged you',
  'silent-arrow': 'Damage to a seat whose attack range does not reach you is 1 more',
  persuade: 'Compete at your Play Phase start: win, your next card gains or loses 1 target; lose, no Tool this turn',
  'ignore-formalities': "Keep the loser's competition card instead of discarding it",
  'fallen-heir': 'Take 1 card from up to 2 seats as Betrayals; another seat may discard 2 Betrayals to use a Sha on you',
  'dragon-roar': 'Discard 1 card: the Sha\'s user may use 1 more Sha; if it is red, draw 1 card',
  'corporal-punishment': 'Discard cards: another seat discards a card of another type, or turns over and draws as many',
  'defense-strategy': 'Show a hand card: the damage source discards a card of another type, or you recover 1 HP',
};

// The key of the text an ability shows instead while it is strengthened, when it differs.
const strengthenedKey = (id: string) => `${id}/strengthened`;

// `strengthened`: the ability uses its stronger version (strengthenedSkillIds).
export function abilityHint(abilityId: string, locale = 'en', strengthened = false): string | null {
  const stronger = strengthened ? abilityHint(strengthenedKey(abilityId), locale) : null;
  if (stronger !== null) return stronger;
  return lookupWithBase(proseOf(locale)?.hints, abilityId) ?? lookupWithBase(ABILITY_HINTS, abilityId) ?? null;
}

// What a skill's selection says: its prompt, its confirm button and, when
// cancelling means something else than "back", its cancel button.
const SELECTION_TEXT: Record<string, { prompt: string; confirm: string; cancel?: string }> = {
  reconsider: { prompt: 'Choose cards to discard, then draw as many', confirm: 'Discard' },
  kindness: { prompt: 'Choose cards to give', confirm: 'Give' },
  'bestowed-rouse': { prompt: 'Choose drawn cards to give away', confirm: 'Give', cancel: 'Keep the Rest' },
  marriage: { prompt: 'Choose 2 hand cards to discard', confirm: 'Discard' },
  'stabilize-the-nation': { prompt: "Choose a seat with equipment", confirm: "Choose" },
  'warriors-regret': { prompt: "Choose who to challenge, then a hand card to show", confirm: "Choose" },
  'bird-song': { prompt: "Choose a card or a seat for Bird Song", confirm: "Choose" },
  'harbor-suspicion': { prompt: "Choose who to take from", confirm: "Choose" },
  'battles-end': { prompt: "Choose who to Duel", confirm: "Duel" },
  'rally-to-the-king': { prompt: "Choose a card to discard", confirm: "Discard" },
  'expand-and-recover': { prompt: "Choose who judges", confirm: "Choose" },
  'clear-insight': { prompt: "Choose who to give your hand to", confirm: "Give" },
  'rise-and-decline': { prompt: "Let Cao Rui recover?", confirm: "Choose" },
  'banquet-of-treachery': { prompt: "Choose a player or card", confirm: "Choose" },
  'promote-learning': { prompt: "Choose players or a card", confirm: "Choose" },
  'inspire-courage': { prompt: "Choose who to swap hands with", confirm: "Swap" },
  'living-ink': { prompt: "Choose a card for the deck", confirm: "Put" },
  'secure': { prompt: "Choose a target to draw", confirm: "Choose" },
  'feign-innocence': { prompt: "Choose a player or card to discard from", confirm: "Choose" },
  'lure': { prompt: "Choose a seat to lure", confirm: "Choose" },
  'loyal-bravery': { prompt: "Choose a Sha to use on the same seat", confirm: "Use" },
  'keen-insight': { prompt: "Choose a seat to look at", confirm: "Reveal" },
  'image-offering': { prompt: "Choose 2 cards to give", confirm: "Give" },
  'production': { prompt: "Choose a card of a new type to discard", confirm: "Discard" },
  'ruin-with-slander': { prompt: "Choose another seat to slander", confirm: "Choose" },
  'pride': { prompt: "Discard an Equipment card to take 1 less damage", confirm: "Discard" },
  'reckless-abandon': { prompt: "Choose a seat to starve", confirm: "Place" },
  'surrender': { prompt: "Choose seats", confirm: "Choose" },
  'cautious-action': { prompt: 'Choose 2 cards to discard', confirm: 'Discard' },
  'uphold-unity': { prompt: 'Choose seats to draw 1 card', confirm: 'Choose' },
  'green-vesicle': { prompt: 'Choose a hand card to discard', confirm: 'Discard' },
  dazzle: { prompt: 'Choose a heart card to give', confirm: 'Give' },
  recommendation: { prompt: 'Choose 1 to 3 cards to discard', confirm: 'Discard' },
  horsebow: { prompt: 'Choose a card to discard', confirm: 'Discard' },
  'plotting-for-power': { prompt: 'Choose a hand card to set aside as a Rite', confirm: 'Set Aside' },
  rejection: { prompt: 'Choose a seat to draw 2 cards', confirm: 'Choose' },
  relief: { prompt: 'Choose the seat', confirm: 'Choose' },
  'strong-wine': { prompt: 'Choose Sha to set aside as Alcohol Tokens', confirm: 'Set Aside' },
  exposure: { prompt: 'Choose a seat to swap equipment', confirm: 'Choose' },
  'brilliant-scheme': { prompt: 'Choose a Sha or equipment card to give', confirm: 'Give' },
  ambush: { prompt: 'Choose a seat to compete with', confirm: 'Choose' },
  amend: { prompt: 'Choose one of your hand cards to reveal', confirm: 'Reveal' },
  'sow-discord': { prompt: 'Choose a card to discard', confirm: 'Discard' },
  displace: { prompt: 'Choose a card to discard', confirm: 'Discard' },
  raid: { prompt: 'Choose 1 or 2 seats to take a hand card from', confirm: 'Take' },
  'sow-revolt': { prompt: 'Choose a seat', confirm: 'Choose' },
  'strike-at-the-heart': { prompt: 'Choose a seat to look at', confirm: 'Look' },
  'kingdomWars:noble-candour': { prompt: 'Choose a seat to show your hand to', confirm: 'Show' },
  'kingdomWars:shared-shackles': { prompt: 'Choose a player to chain', confirm: 'Chain' },
  unprecedented: { prompt: 'Choose a seat whose Armor to switch off', confirm: 'Choose' },
  fantasy: { prompt: 'Choose a heart card to discard', confirm: 'Discard' },
  godspeed: { prompt: 'Choose an Equipment card to discard', confirm: 'Discard' },
  'refusing-death': { prompt: 'Choose a card under your General to discard', confirm: 'Discard', cancel: 'Keep Them' },
  'dark-magic': { prompt: 'Choose a black card to replace the judgment', confirm: 'Replace' },
  shackle: { prompt: 'Choose a club to discard, then draw 1', confirm: 'Recast' },
  assault: { prompt: 'Choose a Weapon to discard, or none to lose 1 HP', confirm: 'Confirm' },
  'rouse-the-tiger': { prompt: 'Choose a seat with more HP to compete with', confirm: 'Choose' },
  'amber-sky': { prompt: 'Choose a Shan or a Lightning to give', confirm: 'Give' },
  'heavens-justice': { prompt: 'Choose a seat to compete with', confirm: 'Choose' },
  'kingdomWars:double-edged': { prompt: 'Choose a seat to compete with', confirm: 'Choose' },
  alliance: { prompt: 'Choose a seat to swap hands', confirm: 'Choose' },
  'brave-spirit': { prompt: 'Choose cards to discard', confirm: 'Discard' },
  charity: { prompt: 'Choose half of your hand to give away', confirm: 'Give' },
  'clever-change': { prompt: 'Choose a hand card to discard to skip the phase', confirm: 'Discard' },
  soar: { prompt: 'Choose 2 hand cards to discard', confirm: 'Discard' },
  asura: { prompt: 'Choose a hand card to discard', confirm: 'Discard' },
  'ally-reforge': { prompt: 'Choose a Weapon to discard, then draw 1', confirm: 'Reforge' },
  pleasure: { prompt: 'Choose a Basic card to discard, or the Slash has no effect', confirm: 'Discard', cancel: 'Give Up' },
  decentralization: { prompt: 'Choose a hand card to discard', confirm: 'Discard' },
  lament: { prompt: 'Choose cards to discard', confirm: 'Discard' },
  'direct-instruction': { prompt: 'Choose an Equipment card to place', confirm: 'Place' },
  instigate: { prompt: 'Choose a seat to play a Slash at you', confirm: 'Choose' },
  'kingdomWars:sneak-attack': { prompt: 'Choose a player at distance 1', confirm: 'Choose' },
  'kingdomWars:save-the-heir': { prompt: 'Choose who gains Bold Resolve', confirm: 'Choose' },
};

export function selectionText(abilityId: string, locale = 'en'): { prompt: string; confirm: string; cancel?: string } | null {
  return lookupWithBase(proseOf(locale)?.selection, abilityId) ?? lookupWithBase(SELECTION_TEXT, abilityId) ?? null;
}

// What a skill's seat pick asks, when "Choose a seat" says too little.
// '{target}' stands for the seat the skill is aimed at.
const SEAT_PICK_TEXT: Record<string, string> = {
  whirlwind: 'Choose a target seat',
  recommendation: 'Choose a seat to draw the cards',
  exposure: 'Choose the other seat',
  'brilliant-scheme': 'Choose the seat for the receiver to attack',
  'rouse-the-tiger': 'Choose a seat for {target} to damage',
  exile: 'Choose a seat to turn over',
  'brave-spirit': 'Choose a seat to draw and discard cards',
  alliance: 'Choose a seat to swap hands with {target}',
  'clever-change': 'Choose a seat to move the card to',
  decentralization: 'Choose a seat to take an extra turn',
  'direct-instruction': 'Choose a seat to place the card in',
  'kingdomWars:bequeathed-strategy': 'Choose a seat to give {card} to',
  'kingdomWars:prudence': 'Choose a seat of your Kingdom to draw 1 card',
  'kingdomWars:deathly-counsel': 'Choose a seat to discard a card from',
  'kingdomWars:comity': 'Choose a seat to give the cards to',
  'kingdomWars:double-edged': 'Choose {target} or a seat of its Kingdom to use Sha on',
  'kingdomWars:swift-and-deadly': 'Choose a seat to be at distance 1 from you until the end of the turn',
};

export function seatPickText(abilityId: string, locale = 'en'): string | null {
  return lookupWithBase(proseOf(locale)?.seatPick, abilityId) ?? lookupWithBase(SEAT_PICK_TEXT, abilityId) ?? null;
}

// What a skill's pick says when it mixes seats and labels, or is all labels.
const CHOICE_PROMPT_TEXT: Record<string, string> = {
  eavesdrop: 'Draw 1 card, or take an Equipment card from {target}',
  surrender: 'Let {target} recover HP, or deal damage to seats in your range',
  'ruin-with-slander': 'Give {target} 1 card and become the user, or be a target too',
  'winning-hearts': 'Take this heart card?',
  'element-of-surprise': 'Choose a Tool to use with your whole hand',
  relief: 'Discard a Weapon, or let {target} draw 1 card',
  'brilliant-scheme': 'Attack the named seat, or draw 1 card',
  upheaval: 'Choose a seat to play a Slash at, or pass',
  collapse: 'Choose how Collapse costs you',
  'brave-spirit': 'Choose how {target} draws and discards',
  'clever-change': 'Choose a card to move',
  soar: 'Choose a card in your judgment area to discard',
  asura: 'Choose a card of the same suit in your judgment area to discard',
  'follow-the-master': 'Choose how Follow the Master helps you',
  insurrection: 'Choose how Insurrection helps you',
  incarnation: 'Choose a Form skill',
  stubborn: 'Choose a card to give back; you take the others',
  'kingdomWars:stabilization': 'Choose a card to give back; you take the others, if there are any',
  'kingdomWars:bequeathed-strategy': 'Choose a card to give first; the other is given next',
  'kingdomWars:grain-supply': 'Choose a Farm to give {target}',
  'kingdomWars:sorrow': "Choose which of {target}'s Generals loses its skills",
  'kingdomWars:impetus-for-conflicts': "Choose which of {target}'s Generals to hide",
  // Beside another seat's cards it may pick from ("skill/cards").
  'kingdomWars:noble-candour/cards': 'You may discard a black card',
  // Instead of "Choose a card to discard from {target}".
  'kingdomWars:fight-to-the-death/cards': 'Choose a card of {target}',
  'kingdomWars:extortion/cards': 'Choose a card of {target}',
  'kingdomWars:collapse': 'Choose how Collapse costs you',
};

export function choicePromptText(abilityId: string, locale = 'en'): string | null {
  return lookupWithBase(proseOf(locale)?.choicePrompt, abilityId) ?? lookupWithBase(CHOICE_PROMPT_TEXT, abilityId) ?? null;
}

// What a selection says by the step it leads to: competing and Blaze's picks
// (any skill's), and a skill's own step keyed "skill/step".
const STEP_SELECTION_TEXT: Record<string, { prompt: string; confirm: string; cancel?: string }> = {
  'compete-user': { prompt: 'Choose a hand card to compete with', confirm: 'Compete' },
  'compete-target': { prompt: 'Choose a hand card to compete with', confirm: 'Compete' },
  'blaze-shown': { prompt: 'Choose a hand card to show', confirm: 'Show' },
  'blaze-hit': { prompt: 'Discard a card of the same suit to deal 1 damage', confirm: 'Discard' },
  'divine-anger/discarded': { prompt: 'Choose 4 hand cards to discard', confirm: 'Discard' },
  'seven-stars/filed': { prompt: 'Choose 7 cards to put face down as Stars', confirm: 'Put Down' },
  'seven-stars/swap-stars': { prompt: 'Choose hand cards to exchange for Stars', confirm: 'Choose' },
  'seven-stars/swapped': { prompt: 'Choose as many Stars to take into your hand', confirm: 'Exchange' },
  'fierce-wind/seat': { prompt: 'Choose a Star to discard', confirm: 'Discard' },
  'heavy-fog/stars': { prompt: 'Choose the seats to shield', confirm: 'Choose' },
  'heavy-fog/fog': { prompt: 'Choose a Star to discard for each seat', confirm: 'Discard' },
  'horsebow/bonus': { prompt: 'Choose a seat to discard a card from', confirm: 'Choose' },
  'pity/first': { prompt: 'Choose the seat that takes the card', confirm: 'Choose' },
  'pity/second': { prompt: 'Choose the seat to take a card from', confirm: 'Choose' },
  'element-of-surprise/target': { prompt: 'Choose the targets', confirm: 'Choose' },
  'wisdom-and-foolishness/discarded': { prompt: 'Choose a hand card to discard', confirm: 'Discard' },
  'alliance/swap': { prompt: 'Choose cards to discard for Alliance', confirm: 'Discard' },
  'brilliant-scheme/recipient': { prompt: 'Choose a seat to give the card to', confirm: 'Give' },
  'draw-take': { prompt: 'Choose up to 2 seats to take a hand card from', confirm: 'Take' },
  'jade-seal-target': { prompt: 'Choose a seat to use Ascertain on', confirm: 'Choose' },
  'threaten-emperor-turn': { prompt: 'Discard a hand card to take an extra turn', confirm: 'Discard', cancel: 'No Extra Turn' },
  'wooden-ox-store': { prompt: 'Choose a hand card to put under Wooden Ox', confirm: 'Put Under' },
  'wooden-ox-pass': { prompt: 'You may move Wooden Ox to another seat', confirm: 'Move', cancel: 'Keep It' },
  'move-card': { prompt: 'Choose a seat to move a card from', confirm: 'Choose' },
  'kingdomWars:swift-and-deadly/discarded': { prompt: 'Choose a card to discard', confirm: 'Discard' },
  'kingdomWars:dauntless/discarded': { prompt: 'Choose a Basic card from your hand to discard', confirm: 'Discard' },
  'kingdomWars:impetus-for-conflicts/discarded': { prompt: 'Choose an Equipment card to discard', confirm: 'Discard' },
  'kingdomWars:impetus-for-conflicts/chosen': { prompt: 'Choose a seat whose Generals are both revealed', confirm: 'Choose' },
  'kingdomWars:dauntless/paid': { prompt: 'Choose an Equipment card to discard, or take 1 damage', confirm: 'Discard', cancel: 'Take the Damage' },
  'kingdomWars:guardian-aid/receiver': { prompt: 'Choose an Equipment card', confirm: 'Choose' },
  'kingdomWars:guardian-aid/place': { prompt: 'Choose who receives it', confirm: 'Place' },
  'kingdomWars:guardian-aid/discard': { prompt: 'Choose whose card to discard', confirm: 'Choose' },
  'kingdomWars:guardian-aid/discard-own': { prompt: 'Choose a card to discard', confirm: 'Discard' },
  'kingdomWars:decoy-walls/discarded': { prompt: 'Choose a card to discard', confirm: 'Discard' },
  'kingdomWars:arrowhead/discarded': { prompt: 'Choose an Equipment card to discard', confirm: 'Discard' },
  'kingdomWars:fight-to-the-death/discard': { prompt: 'Choose a card to discard', confirm: 'Discard' },
  'kingdomWars:poisoned-wine/discarded': { prompt: 'Choose a hand card to discard', confirm: 'Discard' },
};

// A skill's own step ("alliance/swap") is found before a step name shared by any skill.
export function stepSelectionText(step: string, locale = 'en', skillId?: string): { prompt: string; confirm: string; cancel?: string } | null {
  const keys = skillId ? [...new Set([skillId, baseSkillId(skillId)])].map((id) => `${id}/${step}`).concat(step) : [step];
  for (const key of keys) {
    const found = lookup(proseOf(locale)?.stepSelection, key) ?? lookup(STEP_SELECTION_TEXT, key);
    if (found) return found;
  }
  return null;
}

export { skillIdOf };

const SKILL_NAMES: ReadonlyMap<string, string> = new Map(
  Object.values(generalsData).flatMap((g) => g.skills.map((s): [string, string] => [skillIdOf(s.name), s.name]))
);

// A Kingdom Wars skill's name by its `kingdomWars:` skill id, in a language: the Kingdom Wars record's English
// name, or its translation.
const KINGDOM_WARS_SKILL_NAMES_BY_LOCALE = new Map<string, ReadonlyMap<string, string>>();
function kingdomWarsSkillNames(locale: string): ReadonlyMap<string, string> {
  let names = KINGDOM_WARS_SKILL_NAMES_BY_LOCALE.get(locale);
  if (!names) {
    const translations = kingdomWarsGeneralTranslations(locale);
    names = new Map(kingdomWarsGeneralRecords().flatMap((rec) => rec.skills.map((s): [string, string] => {
      const id = skillIdOf(s.name);
      return [`kingdomWars:${id}`, translations[rec.id]?.skills?.[id]?.name ?? s.name];
    })));
    KINGDOM_WARS_SKILL_NAMES_BY_LOCALE.set(locale, names);
  }
  return names;
}

// The names of skills no General prints (GAINED_ONLY_SKILLS): a mode's own (the Landlord's Soar and Domineer; Hulao Gate's four),
// and those another skill gives in play (Brutality's Collapse, Save the Heir's Bold Resolve).
const MODE_SKILL_NAMES: Record<string, string> = {
  soar: 'Soar',
  domineer: 'Domineer',
  asura: 'Asura',
  'divine-wrath': 'Divine Wrath',
  'divine-halberd': 'Divine Halberd',
  'ally-reforge': 'Reforge',
  'kingdomWars:collapse': 'Collapse',
  'kingdomWars:bold-resolve': 'Bold Resolve',
};

// The effect text of those skills, as a General's printed skill text reads.
const MODE_SKILL_TEXTS: Record<string, string> = {
  soar: 'At the start of your Judgment Phase, you may discard 2 hand cards to discard 1 card from your judgment area.',
  domineer: 'Compulsory. At the start of your Prepare Phase, draw 1 card. In your Play Phase, you may use 1 extra Sha.',
  asura: 'During your Prepare Phase, you may discard a hand card to discard a delayed Tool card of the same suit from your judgment area.',
  'divine-wrath': 'Compulsory. In your Draw Phase, you draw 2 extra cards. Your hand limit is raised by 2.',
  'divine-halberd': 'While you have no Weapon equipped, your Sha can target up to 3 players.',
  'ally-reforge': 'In your Play Phase, you may put a Weapon card from your hand into the discard pile to draw 1 card, any number of times.',
  'kingdomWars:collapse': 'Compulsory. In your End Phase, if you do not have the lowest HP, choose: Lose 1 HP, or lower your max HP by 1.',
  'kingdomWars:bold-resolve':
    'When a Sha that a player of your Kingdom used in their Play Phase is resolved and enters the discard pile, if it was the first card they used in that phase, they may take it back.',
};

// The effect text of a skill no General prints, in a language; null for any other.
export function modeSkillText(abilityId: string, locale = 'en'): string | null {
  return lookup(proseOf(locale)?.modeSkillTexts, abilityId) ?? lookup(MODE_SKILL_TEXTS, abilityId) ?? null;
}

// The effect text of each skill's stronger version (SkillDefinition.strongerVersion), by skill id, whichever General holds it.
// `addsToPrinted`: the text only adds to the printed one, so both are shown. Any other stands in its place.
const STRENGTHENED_SKILL_TEXTS: Record<string, { text: string; addsToPrinted?: true }> = {
  'fighting-saint': { text: 'You may use or play any hand card as a Sha.' },
  roar: { text: "You may use any number of Sha. Your Sha ignores the target's armor." },
  'dragon-courage': { text: 'You may use or play a Sha as a Shan and the reverse. Each time you do, draw 1 card.' },
  'strong-bow': { text: 'As before, and your attack range is 1 more.', addsToPrinted: true },
  'iron-cavalry': { text: 'When your Sha targets a player, you may judge. If the result is not a spade, they cannot use Shan against this Sha.' },
};

// The effect text of a skill's stronger version, in a language; null for a skill that has none.
export function strengthenedSkillText(skillId: string, locale = 'en'): string | null {
  return lookup(proseOf(locale)?.strengthenedSkills, skillId) ?? lookup(STRENGTHENED_SKILL_TEXTS, skillId)?.text ?? null;
}

// The skills with a stronger version, in the order they are listed.
export const STRENGTHENED_SKILL_IDS: readonly string[] = Object.keys(STRENGTHENED_SKILL_TEXTS);

// Whether that text only adds to the printed one (`addsToPrinted`).
export const strengthenedTextAdds = (skillId: string): boolean => lookup(STRENGTHENED_SKILL_TEXTS, skillId)?.addsToPrinted === true;

const titleCase = (id: string) => id.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

// The name of an ability, for any text: a worn card's name, else a skill's
// name from the General data, else its id in Title Case.
export function abilityName(abilityId: string, locale = 'en'): string {
  const kingdomWars = kingdomWarsSkillNames(locale).get(abilityId);
  if (kingdomWars) return kingdomWars;
  const modeSkill = lookup(proseOf(locale)?.modeSkillNames, abilityId) ?? lookup(MODE_SKILL_NAMES, abilityId);
  if (modeSkill) return modeSkill;
  const card = cardDisplayData(abilityId, locale);
  // A General's skill can share an id with a card (Dong Zhuo's Wine skill and the Wine card): a
  // worn card is an ability only through its Equipment, so a skill of that id wins otherwise.
  const skill = skillNames(locale).get(abilityId);
  if (skill && card?.category !== 'equipment') return skill;
  return card?.name ?? SKILL_NAMES.get(abilityId) ?? titleCase(abilityId);
}

// A language's skill names by skill id, built once per language.
const SKILL_NAMES_BY_LOCALE = new Map<string, ReadonlyMap<string, string>>();
function skillNames(locale: string): ReadonlyMap<string, string> {
  let names = SKILL_NAMES_BY_LOCALE.get(locale);
  if (!names) {
    names = new Map(Object.values(generalTranslations(locale)).flatMap((g) => Object.entries(g.skills ?? {}).map(([id, skill]): [string, string] => [id, skill.name])));
    SKILL_NAMES_BY_LOCALE.set(locale, names);
  }
  return names;
}

// What a Compete leads to for the skill that started it: `{user}` competed
// with `{target}`. `null` for an ability that does not compete.
const COMPETE_OUTCOMES: Record<string, { won: string; lost: string }> = {
  ambush: {
    won: "{user}'s Slash at {target} ignore armor and distance and are not limited this turn",
    lost: "{user} can't play a Slash this turn",
  },
  'heavens-justice': {
    won: '{user} can play one more Slash this turn, at any distance, with one more target',
    lost: "{user} can't play a Slash this turn",
  },
  'rouse-the-tiger': {
    won: "{user} will choose a seat within {target}'s attack range; {target} deals it 1 damage",
    lost: '{target} deals 1 damage to {user}',
  },
  takeover: {
    won: '{user} keeps both cards',
    lost: '{user} does not take the cards',
  },
  'intense-edge': {
    won: "{user} will take one of {target}'s cards",
    lost: 'No card is taken',
  },
  'kingdomWars:double-edged': {
    won: '{user} will use Sha on {target} or a seat of its Kingdom',
    lost: "{user}'s Play Phase ends",
  },
};

export function competeOutcomeText(abilityId: string, won: boolean, names: { user: string; target: string }, locale = 'en'): string | null {
  const outcome = lookupWithBase(proseOf(locale)?.competeOutcomes, abilityId) ?? lookupWithBase(COMPETE_OUTCOMES, abilityId);
  return outcome ? (won ? outcome.won : outcome.lost).replaceAll('{user}', names.user).replaceAll('{target}', names.target) : null;
}

// What a judgment's final card will do, for the skill or card that required it: by reader id
// (a card's id, or a skill's id), then outcome key. `{seat}` is the judged seat, `{owner}` the
// owner of the reader, `{source}` a third seat it acts on (a damage source).
const JUDGMENT_OUTCOMES: Record<string, Record<string, string>> = {
  lightning: {
    struck: '{seat} takes 3 thunder damage',
    moves: 'Lightning moves to the next seat',
    stays: 'Lightning stays where it is',
  },
  capture: { skip: '{seat} skips the Play Phase', spared: '{seat} resumes the Play Phase normally' },
  starvation: { skip: '{seat} skips the Draw Phase', spared: '{seat} resumes the Draw Phase normally' },
  'eight-trigrams': { shan: '{seat} counts as having played a Shan', none: '{seat} does not count as having played a Shan' },
  'eight-arrays': { shan: '{seat} counts as having played a Shan', none: '{seat} does not count as having played a Shan' },
  unyielding: {
    'discard-or-damage': '{source} discards 2 cards or takes 1 damage',
    damage: '{source} takes 1 damage',
    spared: '{source} takes no damage and discards nothing',
  },
  'river-goddess': { again: '{owner} takes the card and judges again', ends: 'The card is discarded and the judging ends' },
  'kingdomWars:goddess-luo': {
    again: '{owner} sets the card aside and may judge again',
    ends: 'The card is discarded and the judging ends; {owner} takes any cards set aside',
  },
  'iron-cavalry': { unblockable: 'The Slash cannot be dodged', none: 'The Slash can still be dodged' },
  'lightning-strike': { damage: '{seat} takes 2 thunder damage', none: '{seat} takes no damage' },
  'kingdomWars:lightning-strike': { damage: '{seat} takes 2 thunder damage', none: '{seat} takes no damage' },
  'dueling-heroes': {
    red: '{owner} takes the card and may play black hand cards as Duel this turn',
    black: '{owner} takes the card and may play red hand cards as Duel this turn',
  },
  'kingdomWars:sneak-attack': {
    red: '{owner} chooses a player at distance 1, who cannot use or play red hand cards this turn',
    black: '{owner} chooses a player at distance 1, who cannot use or play black hand cards this turn',
  },
  'military-farm': { farm: '{owner} stashes the card as a Farm', discard: 'The card is discarded' },
  'violent-tyrant': { heal: '{owner} heals 1 HP', nothing: 'Dong Zhuo is not healed' },
  'expand-and-recover': { heal: '{seat} recovers 1 HP', draw: '{seat} draws as many cards as the damage' },
  'fighting-soul': { saved: 'A Peach or Peach Garden: {seat} lives', dies: '{seat} dies at once' },
  production: { black: 'The judged seat draws its lost HP', red: '{owner} turns over' },
  'secret-plan': { black: '{owner} draws cards and gives them to one seat', red: 'No cards are drawn' },
  'sneak-attack': { cut: '{source} loses 1 max HP instead of taking damage', damage: 'The damage goes ahead' },
  lament: {
    heal: '{seat} heals 1 HP',
    draw: '{seat} draws 2 cards',
    discard2: '{source} discards 2 cards',
    discard1: '{source} discards 1 card',
    'face-down': '{source} turns face down',
    'face-up': '{source} turns face up',
    none: 'No effect: the damage source is gone or has no cards',
  },
};

// What makes a judgment's card good or bad for the seat that is judged, in one sentence: shown at the
// start of the judgment popup, by reader id (a card's id, or a skill's id).
const JUDGMENT_RULES: Record<string, string> = {
  'expand-and-recover': 'Red recovers 1 HP; black draws as many cards as the damage.',
  lightning: 'A spade from 2 to 9 deals 3 thunder damage. Anything else moves Lightning on.',
  capture: 'Anything but a heart skips the Play Phase.',
  starvation: 'Anything but a club skips the Draw Phase.',
  'eight-trigrams': 'A red card counts as a Shan.',
  'eight-arrays': 'A red card counts as a Shan.',
  unyielding: 'Anything but a heart makes the damage source discard 2 cards or take 1 damage.',
  'river-goddess': 'A black card is kept and the judging goes on. A red card ends it.',
  'kingdomWars:goddess-luo': 'A black card is set aside and the judging goes on. A red card ends it.',
  'iron-cavalry': 'A red card means the Sha cannot be dodged.',
  'iron-cavalry/strengthened': 'Anything but a spade means the Sha cannot be dodged.',
  'lightning-strike': 'A spade deals 2 thunder damage.',
  'kingdomWars:lightning-strike': 'A spade deals 2 thunder damage.',
  'dueling-heroes': 'The card goes to the hand, and its colour decides which hand cards may be played as Duel.',
  'kingdomWars:sneak-attack': 'Its colour decides which hand cards a player at distance 1 cannot use or play this turn.',
  'military-farm': 'Anything but a heart is stashed as a Farm.',
  'violent-tyrant': 'A spade heals Dong Zhuo 1 HP.',
  'fighting-soul': 'A Peach or Peach Garden saves the judged seat. Anything else kills it.',
  production: 'Black: draw as many cards as HP lost. Red: Chen Qun turns over.',
  'secret-plan': 'A black card draws as many cards as HP lost, then all go to one seat.',
  'sneak-attack': "Anything but a heart cuts the target's max HP by 1 instead of dealing damage.",
  lament: 'A heart heals, a diamond draws 2 cards, a club makes the source discard, a spade turns the source face down or up.',
};

// `strengthened`: the reading skill uses its stronger version (strengthenedSkillIds).
export function judgmentRuleText(readerId: string, locale = 'en', strengthened = false): string | null {
  const stronger = strengthened ? judgmentRuleText(strengthenedKey(readerId), locale) : null;
  if (stronger !== null) return stronger;
  return lookup(proseOf(locale)?.judgmentRules, readerId) ?? lookup(JUDGMENT_RULES, readerId) ?? null;
}

export interface JudgmentOutcomeNames {
  seat: string;
  owner: string;
  source: string;
}

export function judgmentOutcomeText(readerId: string, key: string, names: JudgmentOutcomeNames, locale = 'en'): string | null {
  const text = lookup(lookup(proseOf(locale)?.judgmentOutcomes, readerId), key) ?? lookup(lookup(JUDGMENT_OUTCOMES, readerId), key);
  return text === undefined ? null : text.replaceAll('{seat}', names.seat).replaceAll('{owner}', names.owner).replaceAll('{source}', names.source);
}

// The English prose tables, for the parity spec and for translation tools: every
// other language's prose file must cover exactly these ids.
export const ENGLISH_PROSE = {
  hints: ABILITY_HINTS,
  selection: SELECTION_TEXT,
  seatPick: SEAT_PICK_TEXT,
  choicePrompt: CHOICE_PROMPT_TEXT,
  stepSelection: STEP_SELECTION_TEXT,
  competeOutcomes: COMPETE_OUTCOMES,
  judgmentOutcomes: JUDGMENT_OUTCOMES,
  judgmentRules: JUDGMENT_RULES,
  modeSkillNames: MODE_SKILL_NAMES,
  modeSkillTexts: MODE_SKILL_TEXTS,
  strengthenedSkills: Object.fromEntries(Object.entries(STRENGTHENED_SKILL_TEXTS).map(([id, { text }]) => [id, text])),
};

// One language's prose, shaped like the English tables above.
interface ProseText {
  prompt: string;
  confirm: string;
  cancel?: string;
}
interface Prose {
  hints: Record<string, string>;
  selection: Record<string, ProseText>;
  seatPick: Record<string, string>;
  choicePrompt: Record<string, string>;
  stepSelection: Record<string, ProseText>;
  competeOutcomes: Record<string, { won: string; lost: string }>;
  judgmentOutcomes: Record<string, Record<string, string>>;
  judgmentRules: Record<string, string>;
  modeSkillNames: Record<string, string>;
  modeSkillTexts: Record<string, string>;
  strengthenedSkills: Record<string, string>;
}

// Languages other than English that have prose; any other locale reads English.
const PROSE: Record<string, Prose> = { vi: viProse };

function proseOf(locale: string): Prose | undefined {
  return Object.prototype.hasOwnProperty.call(PROSE, locale) ? PROSE[locale] : undefined;
}

// An own entry of a table: an id such as 'constructor' is not an entry.
function lookup<T>(table: Readonly<Record<string, T>> | undefined, id: string): T | undefined {
  return table && Object.prototype.hasOwnProperty.call(table, id) ? table[id] : undefined;
}
