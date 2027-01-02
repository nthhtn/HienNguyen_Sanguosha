import { Action, ChoiceOption, GameState, PendingChoice, Player, Seat } from 'engine';
import { abilityName, cardDisplayData, choicePromptText, generalDisplayData, isFormationCallChoice, seatPickText } from 'content';
import { englishTranslator, localeOf, Translator } from '../i18n/translator';
import { describeCompeteCards } from './compete-cards';
import { abilityDisplayName, cardFaceLabel, cardIdDisplayName, seatForce, generalDisplayName, seatName, suitLabel } from '../labels';
import type { MessageKey } from '../i18n/messages';
import type { ChoiceDialogOption } from './choice-dialog';

// The wording of the engine's fixed label options, by the option's id. The engine still
// supplies its English text; a label is only replaced when the English template, filled with
// the numbers of that text, gives the text back, so a label this table does not know keeps
// showing the engine's own words.
const LABEL_OPTIONS: Record<string, { key: MessageKey; params: (numbers: string[]) => Record<string, string> }> = {
  'draw-x': { key: 'choice.label.drawXDiscard1', params: (n) => ({ n: n[0] }) },
  'draw-1': { key: 'choice.label.draw1DiscardX', params: (n) => ({ n: n[1] }) },
  'lose-hp': { key: 'choice.label.loseHp', params: () => ({}) },
  'reduce-max-hp': { key: 'choice.label.reduceMaxHp', params: () => ({}) },
  cancel: { key: 'selection.cancel', params: () => ({}) },
  pass: { key: 'choice.label.pass', params: () => ({}) },
  recover: { key: 'choice.label.recover', params: () => ({}) },
  draw: { key: 'choice.label.draw2', params: () => ({}) },
  believe: { key: 'choice.label.believe', params: () => ({}) },
  doubt: { key: 'choice.label.doubt', params: () => ({}) },
  discard: { key: 'choice.label.discard2', params: () => ({}) },
  damage: { key: 'choice.label.damage1', params: () => ({}) },
  'move-card': { key: 'choice.label.moveToEquipment', params: () => ({}) },
  'discard-card': { key: 'choice.label.discardIt', params: () => ({}) },
  'scheme-draw': { key: 'choice.label.draw1Card', params: () => ({}) },
  'relief-draw': { key: 'choice.label.reliefDraw', params: () => ({}) },
  'galloping-more': { key: 'choice.label.gallopingMore', params: () => ({}) },
  'galloping-less': { key: 'choice.label.gallopingLess', params: () => ({}) },
  'whirlwind-attack': { key: 'choice.label.whirlwindAttack', params: () => ({}) },
  'whirlwind-damage': { key: 'choice.label.whirlwindDamage', params: () => ({}) },
  'drowning-discard': { key: 'choice.label.drowningDiscard', params: () => ({}) },
  'drowning-damage': { key: 'choice.label.drowningDamage', params: () => ({}) },
  'order-reveal-main': { key: 'choice.label.orderRevealMain', params: () => ({}) },
  'order-reveal-deputy': { key: 'choice.label.orderRevealDeputy', params: () => ({}) },
  'order-discard': { key: 'choice.label.orderDiscard', params: () => ({}) },
  'order-lose-hp': { key: 'choice.label.loseHp', params: () => ({}) },
  'feast-recover': { key: 'choice.label.recover', params: () => ({}) },
  'feast-draw': { key: 'choice.label.feastDraw', params: () => ({}) },
  'pierced-discard': { key: 'choice.label.piercedDiscard', params: () => ({}) },
  'pierced-remove': { key: 'choice.label.piercedRemove', params: () => ({}) },
  'rank-up': { key: 'choice.label.raiseBy', params: (n) => ({ n: n[0] }) },
  'rank-down': { key: 'choice.label.lowerBy', params: (n) => ({ n: n[0] }) },
  'burn-discard': { key: 'choice.label.burnDiscard', params: (n) => ({ n: n[0] }) },
  'burn-damage': { key: 'choice.label.burnDamage', params: () => ({}) },
  'persuade-add': { key: 'choice.label.addTarget', params: () => ({}) },
  'persuade-remove': { key: 'choice.label.removeTarget', params: () => ({}) },
  'corporal-discard': { key: 'choice.label.discardOtherType', params: () => ({}) },
  'defense-discard': { key: 'choice.label.discardOtherType', params: () => ({}) },
  'corporal-flip': { key: 'choice.label.corporalFlip', params: (n) => ({ n: n[0] }) },
  'slander-give': { key: 'choice.label.slanderGive', params: () => ({}) },
  'slander-target': { key: 'choice.label.slanderTarget', params: () => ({}) },
  'suspicion-red': { key: 'choice.label.discardRed', params: () => ({}) },
  'suspicion-black': { key: 'choice.label.discardBlack', params: () => ({}) },
  'rise-heal': { key: 'choice.label.riseHeal', params: () => ({}) },
  'banquet-discard': { key: 'choice.label.banquetDiscard', params: () => ({}) },
  'banquet-give': { key: 'choice.label.banquetGive', params: () => ({}) },
  'eavesdrop-draw': { key: 'choice.label.draw1Card', params: () => ({}) },
  'surrender-heal': { key: 'choice.label.surrenderHeal', params: () => ({}) },
  'surrender-damage': { key: 'choice.label.surrenderDamage', params: () => ({}) },
  'defense-recover': { key: 'choice.label.defenseRecover', params: () => ({}) },
  'join-main': { key: 'choice.label.joinMain', params: () => ({}) },
  'join-deputy': { key: 'choice.label.joinDeputy', params: () => ({}) },
  decline: { key: 'choice.label.refuse', params: () => ({}) },
  done: { key: 'choice.label.done', params: () => ({}) },
  'look-hand': { key: 'choice.label.lookAtHand', params: () => ({}) },
  'look-generals': { key: 'choice.label.lookAtGenerals', params: () => ({}) },
};

// The language's wording of a label the engine sent, found from its English text alone (the
// Action History has no option id); the text itself when no known label matches.
export function translateLabelText(text: string, tr: Translator): string {
  const numbers = text.match(/\d+/g) ?? [];
  for (const entry of Object.values(LABEL_OPTIONS)) {
    const params = entry.params(numbers);
    if (englishTranslator(entry.key, params) === text) return tr(entry.key, params);
  }
  return text;
}

// The labels of a Tool's secret look (Ascertain), by option id; as LABEL_OPTIONS, only when the
// engine's English text is the one expected.
const LOOK_LABELS: Record<string, MessageKey> = {
  main: 'choice.label.mainGeneral',
  deputy: 'choice.label.deputyGeneral',
  hand: 'choice.label.handCards',
  done: 'choice.label.done',
};

function labelOptionText(optionId: string | undefined, text: string, tr: Translator): string {
  if (!optionId) return text;
  const look = Object.prototype.hasOwnProperty.call(LOOK_LABELS, optionId) ? LOOK_LABELS[optionId] : undefined;
  if (look && englishTranslator(look) === text) return tr(look);
  // Xun You's Element of Surprise: a Tool by its card id, shown by the card's name in the viewer's language.
  if (optionId.startsWith('tool/')) {
    const toolId = optionId.slice('tool/'.length);
    return (cardDisplayData(toolId, 'en')?.name ?? '') === text ? cardName(toolId, tr) : text;
  }
  const form = optionId.split('/');
  if (form.length === 2) {
    // Zuo Ci's pick of a Form's skill: "Skill (General)".
    const locale = localeOf(tr);
    const general = generalDisplayData(form[0])?.name ?? form[0];
    if (text !== `${abilityName(form[1])} (${general})`) return text;
    return tr('choice.label.form', { skill: abilityName(form[1], locale), general: generalDisplayData(form[0], locale)?.name ?? form[0] });
  }
  const entry = Object.prototype.hasOwnProperty.call(LABEL_OPTIONS, optionId) ? LABEL_OPTIONS[optionId] : undefined;
  if (!entry) return text;
  const params = entry.params(text.match(/\d+/g) ?? []);
  // A text of another label's (the death penalty's Draw 1 Card, under the id of the 2-card draw) is still found by its words.
  return englishTranslator(entry.key, params) === text ? tr(entry.key, params) : translateLabelText(text, tr);
}

export interface ChoiceDescription {
  // The Tool's name, e.g. "Steal".
  title: string;
  // What to do, e.g. "Choose a card to take from Seat 1".
  prompt: string;
  // The primary button: "Take", "Discard", "Give" or "Choose".
  confirmLabel: string;
  // The label of a "decline" option, when the choice has one (Gender Swords: "Let Seat 1 Draw").
  declineLabel?: string;
}

const cardName = (definitionId: string, tr: Translator) => cardDisplayData(definitionId, localeOf(tr))?.name ?? cardIdDisplayName(definitionId, tr);

// "Choose a card to take from Seat 1", or without "from ..." when no seat is named.
const chooseCardTo = (tr: Translator, verb: PendingChoice['verb'], from: string | null): string =>
  from === null ? tr(`choice.cardTo.${verb}` as const) : tr(`choice.cardTo.${verb}.from` as const, { seat: from });

// "These are Seat 1's hand cards": whose cards or face-down Generals a secret look shows.
function lookPrompt(options: readonly ChoiceOption[], seat: string, tr: Translator): string {
  const generals = options.filter((o) => o.shows.kind === 'general').length;
  if (generals > 0) return tr(generals > 1 ? 'choice.look.generals' : 'choice.look.general', { seat });
  return tr(options.some((o) => o.shows.kind === 'card') ? 'choice.look.hand' : 'choice.look.emptyHand', { seat });
}

// A skill's secret look at another seat's hand or Generals (Noble Candour), told by its kind and by the skill's own words
// for a pick among the cards shown. Null for any other choice.
function describeSkillLook(state: GameState, choice: PendingChoice, tr: Translator): ChoiceDescription | null {
  const { reason } = choice;
  if (reason.kind !== 'ability' || !reason.targetSeatId || !choice.secret) return null;
  const title = abilityDisplayName(reason.abilityId, tr);
  const done = tr('choice.label.done');
  // Its target looks at the owner's hand.
  if (choice.look && reason.targetSeatId === choice.seatId) return { title, prompt: tr('choice.look.shown', { seat: seatName(state.players, reason.owner.seatId, tr) }), confirmLabel: done };
  const shown = lookPrompt(choice.options, seatName(state.players, reason.targetSeatId, tr), tr);
  if (choice.look) return { title, prompt: shown, confirmLabel: done };
  const may = choice.options.some((o) => o.shows.kind === 'card') ? choicePromptText(`${reason.abilityId}/cards`, localeOf(tr)) : null;
  if (!may) return null;
  const pickable = choice.options.some((o) => o.shows.kind === 'card' && !o.disabled);
  return pickable ? { title, prompt: `${shown}. ${may}`, confirmLabel: tr('choice.confirm.choose') } : { title, prompt: shown, confirmLabel: done };
}

// What the Choice window says, read off the pending choice. Null unless the
// viewer is the one choosing.
export function describeChoice(state: GameState, viewerSeatId: string, tr: Translator = englishTranslator): ChoiceDescription | null {
  const choice = state.pendingChoice;
  if (!choice || choice.seatId !== viewerSeatId) return null;
  // A formation call: the caller is named, and nothing tells what may be answered.
  if (choice.reason.kind === 'ability' && isFormationCallChoice(choice)) {
    const seat = seatName(state.players, choice.reason.owner.seatId, tr);
    return { title: tr('choice.formationCall.title'), prompt: tr('choice.formationCall.prompt', { seat }), confirmLabel: tr('choice.confirm.choose') };
  }
  // A claim to believe or doubt (Bewilder).
  if (choice.reason.kind === 'ability' && choice.reason.cardId && choice.verb === 'pick') {
    const claimer = seatName(state.players, choice.reason.owner.seatId, tr);
    return { title: abilityDisplayName(choice.reason.abilityId, tr), prompt: tr('choice.claim', { claimer, card: cardName(choice.reason.cardId, tr) }), confirmLabel: tr('choice.confirm.choose') };
  }
  const skillLook = describeSkillLook(state, choice, tr);
  if (skillLook) return skillLook;
  // A skill's take from, or discard of, another seat's card (Feedback, Sudden Attack).
  if (choice.reason.kind === 'ability' && (choice.verb === 'take' || choice.verb === 'discard')) {
    const from = choice.reason.targetSeatId ? seatName(state.players, choice.reason.targetSeatId, tr) : null;
    const take = choice.verb === 'take';
    // A skill's own words, its target named (Fight to the Death).
    const own = from === null ? null : choicePromptText(`${choice.reason.abilityId}/cards`, localeOf(tr))?.replace('{target}', from);
    return { title: abilityDisplayName(choice.reason.abilityId, tr), prompt: own ?? chooseCardTo(tr, choice.verb, from), confirmLabel: tr(take ? 'choice.confirm.take' : 'choice.confirm.discard') };
  }
  // A skill's pick (a seat, a suit, one of several labels) or who gets given cards.
  if (choice.reason.kind === 'ability' && (choice.verb === 'pick' || choice.verb === 'give')) {
    const title = abilityDisplayName(choice.reason.abilityId, tr);
    if (choice.verb === 'give') return { title, prompt: tr('choice.give'), confirmLabel: tr('choice.confirm.give') };
    // A change to a Compete's number: both shown cards (Eagle's Flight).
    const cards = describeCompeteCards(state, viewerSeatId, tr);
    if (cards) return { title, prompt: cards, confirmLabel: tr('choice.confirm.choose') };
    const fixed = choicePromptText(choice.reason.abilityId, localeOf(tr));
    // A seat pick keeps the seat wording (Exile, Alliance); a mixed or label pick uses its own prompt.
    const onlySeats = choice.options.every((o) => o.shows.kind === 'seat');
    if (fixed && !(onlySeats && seatPickText(choice.reason.abilityId, localeOf(tr)))) {
      // A fixed prompt may name the seat the skill was used on (Brave Spirit's mode).
      const named = choice.reason.targetSeatId ? seatName(state.players, choice.reason.targetSeatId, tr) : tr('choice.aSeat');
      return { title, prompt: fixed.replace('{target}', named), confirmLabel: tr('choice.confirm.choose') };
    }
    const kinds = new Set(choice.options.map((o) => o.shows.kind));
    const only = kinds.size === 1 ? [...kinds][0] : null;
    // A skill's own words for its seat pick (Rouse the Tiger), its target named.
    const own = seatPickText(choice.reason.abilityId, localeOf(tr));
    const target = choice.reason.targetSeatId;
    // A card the options carry (Bequeathed Strategy: the card being given) is named with its face.
    const carried = choice.options.find((o) => o.card)?.card;
    const cardText = carried ? `${cardName(carried.definitionId, tr)} (${cardFaceLabel(carried)})` : tr('choice.aCard');
    const seatPrompt = own ? own.replace('{target}', target ? seatName(state.players, target, tr) : tr('choice.aSeat')).replace('{card}', cardText) : tr('choice.pick.seat');
    const prompt = only === 'seat' ? seatPrompt : only === 'suit' ? tr('choice.pick.suit') : tr('choice.pick.one');
    return { title, prompt, confirmLabel: tr('choice.confirm.choose') };
  }
  // The Synergistic Partners reward (Guozhan): draw 2 cards or recover 1 HP.
  // Hulao Gate: an Ally fell, each other Ally in play draws 1 card or recovers 1 HP.
  if (choice.reason.kind === 'death-penalty') return { title: tr('choice.deathPenalty.title'), prompt: tr('choice.deathPenalty.prompt'), confirmLabel: tr('choice.confirm.choose') };
  if (choice.reason.kind === 'peasant-reward') return { title: tr('choice.peasantReward.title'), prompt: tr('choice.peasantReward.prompt'), confirmLabel: tr('choice.confirm.choose') };
  if (choice.reason.kind === 'partner-reward') return { title: tr('wiki.partners'), prompt: tr('choice.partnerReward.prompt'), confirmLabel: tr('choice.confirm.choose') };
  if (choice.reason.kind !== 'choice') return null;
  const { card, targetSeatId } = choice.reason;
  // A Tool's secret look at another seat (Ascertain): what to look at, then the cards or the General shown.
  if (choice.verb === 'pick' && choice.secret && targetSeatId && targetSeatId !== viewerSeatId) {
    const seat = seatName(state.players, targetSeatId, tr);
    const picking = choice.options.some((o) => o.shows.kind === 'label' && o.id !== 'done');
    const prompt = picking ? tr('choice.look.pick', { seat }) : lookPrompt(choice.options, seat, tr);
    // Its second stage (the choice id `ascertain-look-…`) only shows what was picked, closed with Done.
    const looking = choice.id.startsWith('ascertain-look-');
    return { title: cardName(card.as, tr), prompt, confirmLabel: tr(looking ? 'choice.label.done' : 'choice.confirm.choose') };
  }
  // A Tool's pick among labels (Drowning's target, Alliance Feast's, Imperial Order's).
  if (choice.verb === 'pick' && choice.options.length > 0 && choice.options.every((o) => o.shows.kind === 'label')) {
    return { title: cardName(card.as, tr), prompt: tr('choice.pick.one'), confirmLabel: tr('choice.confirm.choose') };
  }
  // Choosing among your own cards (Gender Swords): discard one, or let the user draw.
  if (targetSeatId === viewerSeatId && choice.options.some((o) => o.shows.kind === 'decline')) {
    const user = seatName(state.players, choice.reason.userSeatId, tr);
    return { title: cardName(card.as, tr), prompt: tr('choice.discardOrDraw', { user }), confirmLabel: tr('choice.confirm.discard'), declineLabel: tr('choice.letDraw', { user }) };
  }
  const from = targetSeatId ? seatName(state.players, targetSeatId, tr) : null;
  return {
    title: cardName(card.as, tr),
    prompt: chooseCardTo(tr, choice.verb, from),
    confirmLabel: tr(choice.verb === 'take' ? 'choice.confirm.take' : 'choice.confirm.discard'),
  };
}

// An option's label: a hand by its owner and size, a card by its name and face.
export function choiceOptionLabel(shows: ChoiceOption['shows'], players: readonly Player[], declineLabel?: string, tr: Translator = englishTranslator, optionId?: string): string {
  if (shows.kind === 'seat') return seatName(players, shows.seatId, tr);
  if (shows.kind === 'suit') return suitLabel(shows.suit, tr);
  if (shows.kind === 'label') return labelOptionText(optionId, shows.text, tr);
  if (shows.kind === 'use') return tr('choice.option.use');
  if (shows.kind === 'decline') return declineLabel ?? tr('choice.option.decline');
  if (shows.kind === 'general') return generalDisplayData(shows.generalId, localeOf(tr))?.name ?? generalDisplayName(shows.generalId, tr);
  if (shows.kind === 'hidden-hand') {
    return tr(shows.count === 1 ? 'choice.option.hand.one' : 'choice.option.hand.other', { seat: seatName(players, shows.seatId, tr), count: shows.count });
  }
  return tr('card.named', { name: cardName(shows.card.definitionId, tr), face: cardFaceLabel(shows.card) });
}

// What the Choice window offers: the engine's options it can legally pick. A
// hand shows as one face-down card per card in it; every one of them picks the
// hand, and the engine takes a card from it at random.
export function choiceDialogOptions(
  options: readonly ChoiceOption[],
  legal: readonly Action[],
  players: readonly Player[],
  declineLabel?: string,
  seats: readonly Seat[] = [],
  tr: Translator = englishTranslator
): ChoiceDialogOption[] {
  // A disabled option is shown though the engine does not offer it: it borrows the shape of an offered pick and is never sent.
  const sample = legal.find((a): a is Extract<Action, { kind: 'ChooseOptionAction' }> => a.kind === 'ChooseOptionAction');
  const shown = (option: ChoiceOption): ChoiceDialogOption[] => {
    const offered = legal.find((a) => a.kind === 'ChooseOptionAction' && a.optionId === option.id);
    const action = offered ?? (option.disabled && sample ? { ...sample, optionId: option.id } : undefined);
    if (!action) return [];
    if (option.shows.kind === 'hidden-hand') {
      return Array.from({ length: option.shows.count }, (_, i) => ({ id: `${option.id}#${i + 1}`, action, faceDown: true as const, label: tr('choice.option.handCard', { n: i + 1 }) }));
    }
    if (option.shows.kind === 'card') {
      return [{ id: option.id, action, card: option.shows.card, label: choiceOptionLabel(option.shows, players, undefined, tr, option.id) }];
    }
    const label = choiceOptionLabel(option.shows, players, declineLabel, tr, option.id);
    if (option.shows.kind === 'seat') {
      const seatId = option.shows.seatId;
      const seat = seats.find((s) => s.id === seatId);
      return [{ id: option.id, action, label, force: seatForce(seat), generals: seat?.generals ?? null }];
    }
    if (option.shows.kind === 'suit') return [{ id: option.id, action, label, suit: option.shows.suit }];
    if (option.shows.kind === 'general') return [{ id: option.id, action, label, generalId: option.shows.generalId }];
    return [{ id: option.id, action, label }];
  };
  return options.flatMap((option) => shown(option).map((o) => (option.disabled ? { ...o, disabled: true as const } : o)));
}
