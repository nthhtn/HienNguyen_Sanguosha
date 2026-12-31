import type { Action, ContentRegistry, Effect, GameState, PendingChoice, Seat } from 'engine';
import { conversionsOf, findSkill, handLimit, isInPlay, sameAbilityOwner } from 'engine';
import { baseSkillId, FORMATION_CALL_OPTIONS, isFormationCallChoice } from 'content';
import { BotDecision, BotPolicy, BotTurnMemory, MAX_BOT_ACTIONS_PER_TURN } from './policy';
import { attackable, claimsCard, definitionIdOf, handCards, isShaCard, fillPick, fillSelection, isAlly, keepRank, leastUseful, lordAction, RankerFactory, takenWhenWorn, TargetRanker, weakestFirst } from './helpers';
import { tableRank } from './table-rank';
import { massAttackWorthIt, relationOf } from './table';
import { dangerOf } from './danger';
import { isIdentityView, markDealsReading } from './identity';
import { CardPlayRules, NO_CARD_PLAY_RULES, discardRank, isEquipUpgrade, peachWorthPlaying, wineWorthPlaying } from './card-play';
import { fireSelection } from './fire';
import { bestPair, choiceHp, GENERAL_VALUES, generalValueIn, KINGDOM_WARS_TABLE, PickTables, pickTablesOf } from './general-values';
import { NO_RESPONSE_RULES, ResponseRules, shouldHoldShan, wuxieWorthCancelling } from './responses';
import { massAttackRisksLord, wuxieForLord } from './guard-lord';
import { upheavalVictimIsFoe } from './forest';
import { BotFeatures, BotRule, BotRuleContext, NO_FEATURES } from './rules/registry';
import { KINGDOM_WARS_RULES } from './rules/kingdom-wars';
import { withoutWaste } from './waste';
import { duelWorthStarting, shouldAnswer } from './answer';
import { CONVERSION_SKILLS, conversionSpare, drawsForUse, pickActiveSkill, skillChoice, skillSelection, takesAnyCard, wantsSkill } from './skills';

type ChooseGenerals = Extract<Action, { kind: 'ChooseGeneralsAction' }>;
type PlayCard = Extract<Action, { kind: 'PlayCardAction' }>;
type DiscardCard = Extract<Action, { kind: 'DiscardCardAction' }>;
type ChooseOption = Extract<Action, { kind: 'ChooseOptionAction' }>;
type Select = Extract<Action, { kind: 'SelectAction' }>;
type UseConversion = Extract<Action, { kind: 'UseConversionAction' }>;
type Arrange = Extract<Action, { kind: 'ArrangeCardsAction' }>;



// Plays of `definitionId` aimed at a living, attackable seat, best target first.
function targetedPlays(view: GameState, self: Seat, plays: PlayCard[], definitionId: string, rank: TargetRanker, registry: ContentRegistry): PlayCard[] {
  const matches = (id: string | undefined) => (definitionId === 'sha' ? isShaCard(registry, id) : id === definitionId);
  return plays
    .filter((p) => p.targets.length >= 1 && p.targets[0].kind === 'seat' && matches(definitionIdOf(view, p.cardInstanceId)))
    .map((p) => ({ play: p, target: view.seats.find((s) => p.targets[0].kind === 'seat' && s.id === p.targets[0].seatId) }))
    .filter((t): t is { play: PlayCard; target: Seat } => !!t.target && isInPlay(t.target) && attackable(view, self, t.target, rank))
    .sort((a, b) => rank(view, self, b.target) - rank(view, self, a.target) || a.target.index - b.target.index)
    .map((t) => t.play);
}



// Whether to use an optional ability (the Sha-Equipment spec's bot rules).
function wantsToUse(view: GameState, self: Seat, abilityId: string, targetSeatId: string | undefined): boolean {
  const target = view.seats.find((s) => s.id === targetSeatId);
  const hostile = !!target && !isAlly(self, target, view);
  switch (abilityId) {
    case 'eight-trigrams':
    case 'longbow':
    case 'gender-swords':
    case 'green-dragon-blade':
      return true;
    case 'axe':
    case 'dragon-phoenix':
      return hostile;
    case 'ice-sword': {
      const wears = !!target && (view.zones.find((z) => z.id === target.equipped.zoneId)?.cards.length ?? 0) > 0;
      return hostile && !!target && target.combinedHp > 1 && wears;
    }
    default:
      return false;
  }
}


// Cards worth drawing soon: kept on top when arranging the draw pile.
const KEEP_ON_TOP = new Set(['peach', 'shan']);

// Abilities whose discard choice (a judgment card) the skill rules pick: Soar (Landlord) and Asura (Hulao Gate).
const DISCARD_PICKS: ReadonlySet<string> = new Set(['soar', 'asura']);

// Abilities whose card selections the bot fills rather than cancels.
const SELECTS_FOR = new Set(['axe', 'green-dragon-blade', 'serpent-spear', ...CONVERSION_SKILLS]);

// What a conversion action makes, read from the seat's conversions.
const conversionAs = (a: UseConversion, view: GameState, registry: ContentRegistry) =>
  conversionsOf(view, a.seatId, registry).find((o) => o.conversion.id === a.via.conversionId && sameAbilityOwner(o.owner, a.via.owner))?.conversion.as;

// The registry's rule for a card or skill id; none when the policy has no registry.
const ruleFor = (features: BotFeatures, id: string | undefined): BotRule | undefined => (id === undefined ? undefined : features.rules?.get(id));

function decide(
  ranker: TargetRanker | RankerFactory,
  rules: CardPlayRules,
  responseRules: ResponseRules,
  generalValues: Readonly<Record<string, number>> | PickTables | undefined,
  features: BotFeatures,
  view: GameState,
  seatId: string,
  offered: Action[],
  registry: ContentRegistry,
  memory: BotTurnMemory | null
): BotDecision {
  if (offered.length === 0) throw new Error(`Bot ${seatId} has no legal action`);
  const rank: TargetRanker = 'forRegistry' in ranker ? ranker.forRegistry(registry) : ranker;
  // Target templates filled in (several targets in one pick), or dropped when no attackable seat fits.
  const mine = view.seats.find((s) => s.id === seatId);
  if (features.roleReading === 'deals' && mine && isIdentityView(view, mine)) markDealsReading(view);
  const fromPick = new Set<Action>();
  const filledLegal = offered.flatMap((a): Action[] => {
    if ((a.kind !== 'PlayCardAction' && a.kind !== 'UseConversionAction') || !a.pickTargets) return [a];
    const filled = mine ? fillPick(view, mine, a, rank) : null;
    if (filled) fromPick.add(filled);
    return filled ? [filled] : [];
  });
  // Rules A1, A3, B2: drop plays a visible stop would cancel and costly targets not worth it.
  const legal = features.noWaste && mine ? withoutWaste(view, mine, filledLegal, registry, rank, fromPick) : filledLegal;
  const mem: BotTurnMemory =
    memory && memory.turnNumber === view.turn.turnNumber
      ? memory
      : { turnNumber: view.turn.turnNumber, shaPlayed: 0, actionsThisTurn: 0 };
  const take = (action: Action, shaPlayed = 0): BotDecision => ({
    action,
    memory: { ...mem, shaPlayed: mem.shaPlayed + shaPlayed, actionsThisTurn: mem.actionsThisTurn + 1 },
  });
  const me = view.seats.find((s) => s.id === seatId);
  // A skill id with a registry entry belongs to its rule: the per-skill Identity code (skills.ts and the
  // fire, forest, mountain and wind helpers) skips it, and a hook returning undefined leaves the generic fallback.
  const ruled = (id: string) => ruleFor(features, id) !== undefined;
  // Rule D1: the cards the Discard Phase would throw away, spent first by the Tool rules.
  const surplusOf = (self: Seat) => (features.noWaste ? Math.max(0, handCards(view, self).length - handLimit(view, self.id, registry)) : 0);
  // Rule R5: rules read General values from the policy's tables; with none, today's Identity table.
  const tables = pickTablesOf(generalValues ?? GENERAL_VALUES);
  const generalValue = (generalId: string) => generalValueIn(tables, generalId);
  const ruleContext = (self: Seat): BotRuleContext => ({ view, me: self, legal, offered, registry, rank, surplus: surplusOf(self), generalValue });
  // Rule E1: the legacy per-skill picks rank the seats they harm (and drop HOLD_FIRE ones) only with noWaste;
  // without, they keep their own order, so the frozen policies decide as before.
  const legacyRank = features.noWaste ? rank : undefined;

  // 1. General selection: highest combined max HP, first on ties.
  if (view.phase === 'GeneralSelection') {
    const choices = legal.filter((a): a is ChooseGenerals => a.kind === 'ChooseGeneralsAction');
    const hp = (a: ChooseGenerals) => choiceHp(registry, a);
    if (choices.length > 0) return take(generalValues ? bestPair(generalValues, registry, choices, view.rules?.addOnPackIds) : choices.reduce((best, a) => (hp(a) > hp(best) ? a : best)));
  }

  // 1a00. The start of its first turn: it becomes the Lord whenever it can.
  const lord = lordAction(legal);
  if (lord) return take(lord);

  // 1a0. An arrangement: Peach, Shan and Sha on top, the rest at the bottom.
  const arrangeTemplate = legal.find((a): a is Arrange => a.kind === 'ArrangeCardsAction');
  if (arrangeTemplate && view.pendingArrangement) {
    const ids = view.pendingArrangement.cardInstanceIds;
    const onTop = (id: string) => KEEP_ON_TOP.has(definitionIdOf(view, id) ?? '') || isShaCard(registry, definitionIdOf(view, id));
    // Cards to take (Quiet Respect): the ones it values most.
    const { take: count } = view.pendingArrangement;
    if (count !== undefined) {
      const worst = leastUseful(view, registry, ids);
      const split = worst.length - count;
      return take({ ...arrangeTemplate, top: [], bottom: worst.slice(0, split), taken: worst.slice(split) });
    }
    // Top only (Winning Hearts): everything goes back on top, the cards worth drawing first.
    if (view.pendingArrangement.topOnly) return take({ ...arrangeTemplate, top: [...ids.filter(onTop), ...ids.filter((id) => !onTop(id))], bottom: [] });
    return take({ ...arrangeTemplate, top: ids.filter(onTop), bottom: ids.filter((id) => !onTop(id)) });
  }

  // 1a. A selection. Sky Scorcher's seats: attackable seats only (no ally, no HOLD_FIRE), else cancel. Cards
  // for Axe, Green Dragon Blade, Serpent Spear: the least useful. Anything
  // else: cancel when allowed.
  const selectTemplate = legal.find((a): a is Select => a.kind === 'SelectAction');
  if (selectTemplate && view.pendingSelection && me) {
    const selection = view.pendingSelection;
    const cancel = legal.find((a) => a.kind === 'CancelSelectionAction');
    const reason = selection.reason;
    const ruleId = reason.kind === 'ability' ? reason.abilityId : reason.kind === 'card-effect' ? reason.card.as : undefined;
    const rulePick = ruleFor(features, ruleId)?.select?.(ruleContext(me), selection);
    const skillPick =
      rulePick ?? (reason.kind === 'ability' && ruled(reason.abilityId) ? null : (fireSelection(view, me, selection, registry, legacyRank) ?? skillSelection(view, me, selection, registry, legacyRank)));
    if (skillPick === 'cancel' && cancel) return take(cancel);
    if (Array.isArray(skillPick) && skillPick.length >= selection.min) return take({ ...selectTemplate, ids: skillPick });
    if (selection.of === 'seats') {
      const ids = selection.eligibleIds
        .filter((id) => {
          const other = view.seats.find((s) => s.id === id);
          return !!other && attackable(view, me, other, rank);
        })
        .slice(0, selection.max);
      if (ids.length >= selection.min) return take({ ...selectTemplate, ids });
      if (cancel) return take(cancel);
    }
    const known = selection.reason.kind === 'ability' && SELECTS_FOR.has(baseSkillId(selection.reason.abilityId));
    if (cancel && !known) return take(cancel);
    return take({ ...selectTemplate, ids: fillSelection(view, selection, leastUseful(view, registry, selection.eligibleIds)) });
  }

  // 1a'. An ability's ask; Gender Swords' choice for its target.
  const choiceNow = view.pendingChoice;
  const choiceActions = legal.filter((a): a is ChooseOption => a.kind === 'ChooseOptionAction');
  if (choiceNow && me && choiceActions.length > 0) {
    // A formation call: join when the engine offers it (only to a player of the caller's Kingdom), else decline.
    if (isFormationCallChoice(choiceNow)) {
      const pick = choiceActions.find((a) => a.optionId === FORMATION_CALL_OPTIONS.main) ?? choiceActions.find((a) => a.optionId === FORMATION_CALL_OPTIONS.refuse);
      if (pick) return take(pick);
    }
    // The Synergistic Partners reward: recover when it is on offer (the engine leaves it out at full HP), else draw.
    if (choiceNow.reason.kind === 'partner-reward') {
      const pick = choiceActions.find((a) => a.optionId === 'recover') ?? choiceActions.find((a) => a.optionId === 'draw');
      if (pick) return take(pick);
    }
    // The Hulao Gate death penalty: recover when it is on offer (the engine offers it only to a hurt Ally), else draw.
    if (choiceNow.reason.kind === 'death-penalty') {
      const pick = choiceActions.find((a) => a.optionId === 'recover') ?? choiceActions.find((a) => a.optionId === 'draw');
      if (pick) return take(pick);
    }
    // The Peasant reward: recover at 2 HP or less, else draw.
    if (choiceNow.reason.kind === 'peasant-reward') {
      const want = me.combinedHp <= 2 ? 'recover' : 'draw';
      const pick = choiceActions.find((a) => a.optionId === want) ?? choiceActions[0];
      if (pick) return take(pick);
    }
    if (choiceNow.reason.kind === 'ability' && choiceNow.verb === 'use') {
      const abilityId = choiceNow.reason.abilityId;
      const ruleWants = ruleFor(features, abilityId)?.wantsToUse?.(ruleContext(me), choiceNow);
      const skillWants = ruled(abilityId) ? null : wantsSkill(view, me, choiceNow, registry, legacyRank);
      // A compulsory skill's ask is only about revealing, and a bot has no reason to hide: it says Use.
      const compulsory = findSkill(registry, abilityId)?.compulsory === true;
      // Rule D2: an optional ask whose only effect is revealing the General (and the log line) is declined.
      const revealOnly = features.noWaste && !compulsory && revealsForNothing(choiceNow);
      const wants = !revealOnly && (compulsory || (ruleWants ?? skillWants ?? wantsToUse(view, me, abilityId, choiceNow.reason.targetSeatId)));
      const pick = choiceActions.find((a) => a.optionId === (wants ? 'use' : 'decline'));
      if (pick) return take(pick);
    }
    // A Tool's own choice for a target (Drowning, Alliance Feast): that Tool's rule picks.
    if (choiceNow.reason.kind === 'choice') {
      const optionId = ruleFor(features, choiceNow.reason.card.as)?.choose?.(ruleContext(me), choiceNow);
      const pick = choiceActions.find((a) => a.optionId === optionId);
      if (pick) return take(pick);
    }
    // A skill's pick of a seat, a suit or a label, or who gets given cards.
    if (choiceNow.reason.kind === 'ability' && (choiceNow.verb === 'pick' || choiceNow.verb === 'give' || (choiceNow.verb === 'discard' && DISCARD_PICKS.has(baseSkillId(choiceNow.reason.abilityId))))) {
      const abilityId = choiceNow.reason.abilityId;
      const optionId = ruleFor(features, abilityId)?.choose?.(ruleContext(me), choiceNow) ?? (ruled(abilityId) ? null : skillChoice(view, me, choiceNow, registry, legacyRank));
      return take(choiceActions.find((a) => a.optionId === optionId) ?? choiceActions[0]);
    }
    const decline = choiceActions.find((a) => a.optionId === 'decline');
    if (decline && choiceNow.reason.kind === 'choice' && choiceNow.reason.targetSeatId === seatId) {
      const handSize = view.zones.find((z) => z.id === me.hand.zoneId)?.cards.length ?? 0;
      const discards = choiceActions.filter((a) => a !== decline);
      if (handSize <= 2 || discards.length === 0) return take(decline);
      return take(discards.reduce((best, a) => (keepRank(view, registry, a.optionId) < keepRank(view, registry, best.optionId) ? a : best)));
    }
  }

  // 1b. A pick (Steal, Break, Harvest): a weapon, then armour, then a mount,
  // then the hand; among Harvest's face-up cards, the one worth keeping most.
  const picks = legal.filter((a): a is ChooseOption => a.kind === 'ChooseOptionAction');
  if (picks.length > 0 && view.pendingChoice) {
    const options = view.pendingChoice.options;
    const worth = (p: ChooseOption): number => {
      const shows = options.find((o) => o.id === p.optionId)?.shows;
      if (!shows) return -1;
      if (shows.kind === 'hidden-hand') return 1;
      if (shows.kind !== 'card') return 0;
      const zone = view.zones.find((z) => z.cards.some((c) => c.instanceId === shows.card.instanceId));
      if (zone?.kind === 'processing') return keepRank(view, registry, shows.card.instanceId);
      // Its holder would draw for losing it.
      if (zone?.ownerSeatId && claimsCard(view, zone.ownerSeatId, shows.card.definitionId, registry)) return -2;
      const slot = registry.cards.get(shows.card.definitionId)?.equipSlot;
      return slot === 'weapon' ? 4 : slot === 'armor' ? 3 : slot ? 2 : 0;
    };
    return take(picks.reduce((best, p) => (worth(p) > worth(best) ? p : best)));
  }

  // 2. Responding. A dying round: spend a Peach only on ourselves, a
  // revealed ally or (rule 7, reading the table) a truce partner. A Wuxie check: cancel only a harmful Tool aimed at us, and
  // never counter a Wuxie. Any other window: every answer cancels damage to us.
  if (view.pendingResponse?.respondingSeatId === seatId) {
    const reason = view.pendingResponse.reason;
    const self = view.seats.find((s) => s.id === seatId);
    const dying = reason?.kind === 'dying' ? view.seats.find((s) => s.id === reason.seatId) : undefined;
    // The answers it can give here: answer cards, and conversions made at response time (Dragon Courage...).
    const answersAvailable = legal.filter((a) => a.kind === 'RespondAction' || (a.kind === 'UseConversionAction' && !!a.pendingResponseId)).length;
    // A window that asks the bot to answer for another seat's hit (Escort, Fierce General): only for an ally of that seat.
    const hitOn = view.pendingResponse.outcome?.kind === 'DamageEffect' && view.pendingResponse.outcome.damage.target.kind === 'seat' ? view.pendingResponse.outcome.damage.target.seatId : undefined;
    const hitSeat = hitOn !== undefined && hitOn !== seatId ? view.seats.find((s) => s.id === hitOn) : undefined;
    const worthAnswering =
      hitSeat && (!reason || reason.kind === 'card-effect')
        ? !!self && (isAlly(self, hitSeat, view) || (features.tableReading && relationOf(view, self, hitSeat) === 'truce'))
        : !reason || reason.kind === 'card-effect'
        ? !(features.noWaste && features.answerRule) || !self || shouldAnswer(view, self, registry, dangerOf(registry), answersAvailable) // rules C3, C3a
        : reason.kind === 'dying'
          ? !!self && !!dying && (dying.id === seatId || isAlly(self, dying, view) || (features.tableReading && relationOf(view, self, dying) === 'truce'))
          : reason.kind === 'wuxie'
            ? !!self && (wuxieWorthCancelling(view, self, reason, responseRules.wuxie) || wuxieForLord(view, self, reason))
            : reason.kind === 'ability' && (baseSkillId(reason.abilityId) === 'upheaval' || reason.abilityId === 'instigate')
              ? !!self && upheavalVictimIsFoe(view, self, reason.targetSeatId, baseSkillId(reason.abilityId) === 'upheaval' ? undefined : legacyRank)
              : false; // never counter a Wuxie Kongjie
    const answers = legal.filter((a): a is Extract<Action, { kind: 'RespondAction' }> => a.kind === 'RespondAction');
    // The first rule whose card is among the answers picks which one to give; then a Peach before anything
    // else (a dying bot drinks Wine only without one).
    const answerRule = self && features.rules ? [...features.rules.values()].find((r) => answers.some((a) => definitionIdOf(view, a.cardInstanceId) === r.id)) : undefined;
    const best = (self && answerRule?.answer?.(ruleContext(self), answers)) ?? answers.find((a) => definitionIdOf(view, a.cardInstanceId) === 'peach') ?? answers[0];
    // Serpent Spear: only with no real answer, and no Peach among the 2 cards it would take.
    const conversions = legal.filter((a): a is UseConversion => a.kind === 'UseConversionAction' && !!self && conversionSpare(view, self, a, registry));
    // One that draws a card beats the real answer.
    const drawing = self && conversions.find((a) => drawsForUse(view, self, a, registry));
    const holding = responseRules.shanHold && !!self && !!best && definitionIdOf(view, best.cardInstanceId) === 'shan' && shouldHoldShan(view, self);
    const chosen = holding ? undefined : (drawing ?? best ?? conversions[0]);
    const answer = (worthAnswering ? chosen : undefined) ?? legal.find((a) => a.kind === 'PassAction');
    if (answer) return take(answer);
  }

  // 3. Discard phase: lose the least useful card first, first in hand on ties.
  const discards = legal.filter((a): a is DiscardCard => a.kind === 'DiscardCardAction');
  if (discards.length > 0) {
    const worth = rules.discard ? discardRank : keepRank;
    return take(discards.reduce((best, a) => (worth(view, registry, a.cardInstanceId) < worth(view, registry, best.cardInstanceId) ? a : best)));
  }

  const endPhase = legal.find((a) => a.kind === 'EndPhaseAction');
  // 4. Safety cap.
  if (endPhase && mem.actionsThisTurn >= MAX_BOT_ACTIONS_PER_TURN) return take(endPhase);

  // 5. Play phase.
  const self = view.seats.find((s) => s.id === seatId);
  if (view.phase === 'Play' && self) {
    const plays = legal.filter((a): a is PlayCard => a.kind === 'PlayCardAction');
    const untargeted = (p: PlayCard) => p.targets.length === 0;
    const equippedSlots = new Set(
      (view.zones.find((z) => z.id === self.equipped.zoneId)?.cards ?? []).map(
        (c) => registry.cards.get(c.definitionId)?.equipSlot
      )
    );

    const peach = plays.find((p) => untargeted(p) && definitionIdOf(view, p.cardInstanceId) === 'peach');
    if (peach && self.combinedHp < self.maxCombinedHp && (!rules.peach || peachWorthPlaying(view, self))) return take(peach);

    // The registry's Play Phase rules, in insertion order: before the general equip rule, or before the
    // existing ladder's early or late skills.
    const rulePlay = (when: NonNullable<BotRule['play']>['when']) => {
      for (const rule of features.rules?.values() ?? []) {
        const action = rule.play?.when === when ? rule.play.pick(ruleContext(self)) : undefined;
        if (action) return action;
      }
      return undefined;
    };
    const equipRule = rulePlay('equip');
    if (equipRule) return take(equipRule);

    // Equip into an empty slot, but nothing another player would take at once; with the equipment rule, also swap a worn weapon or armor for a better one.
    const wornIds = (view.zones.find((z) => z.id === self.equipped.zoneId)?.cards ?? []).map((c) => c.definitionId);
    const equipment = plays.find((p) => {
      const definitionId = definitionIdOf(view, p.cardInstanceId);
      const slot = definitionId ? registry.cards.get(definitionId)?.equipSlot : undefined;
      const better = rules.equipment && !!definitionId && isEquipUpgrade(registry, definitionId, wornIds);
      return untargeted(p) && !!slot && (!equippedSlots.has(slot) || better) && !takenWhenWorn(view, self, definitionId, registry);
    });
    if (equipment) return take(equipment);

    const untargetedOf = (definitionId: string) => plays.find((p) => untargeted(p) && definitionIdOf(view, p.cardInstanceId) === definitionId);

    const drawTwo = untargetedOf('draw-two');
    if (drawTwo) return take(drawTwo);

    const peachGarden = untargetedOf('peach-garden');
    if (peachGarden && self.combinedHp < self.maxCombinedHp) return take(peachGarden);

    // The legacy active skills, without any skill a registry rule owns.
    const unruled = features.rules ? legal.filter((a) => !(a.kind === 'UseSkillAction' && a.owner.kind === 'general' && ruled(a.owner.skillId))) : legal;

    // A formation call, before any attack: whoever joins changes the table.
    const call = features.rules && legal.find((a) => a.kind === 'UseSkillAction' && a.owner.kind === 'general' && !!findSkill(registry, a.owner.skillId)?.formation);
    if (call) return take(call);

    const earlyRule = rulePlay('early');
    if (earlyRule) return take(earlyRule);
    const early = pickActiveSkill(view, self, unruled, registry, 'early', legacyRank);
    if (early) return take(early);

    // Barbarians and Hail of Arrows hit everyone else: only worth it when
    // non-allies are at least as many as allies.
    const others = view.seats.filter((s) => s.id !== seatId && isInPlay(s));
    const allies = others.filter((s) => isAlly(self, s, view)).length;
    // An Identity bot that protects the Lord plays none while it could kill him.
    // Rule 8 (reading the table): weigh truce partners by HP and danger; the old count otherwise.
    if (!massAttackRisksLord(view, self) && (features.tableReading ? massAttackWorthIt(view, self, registry, dangerOf(registry)) : others.length - allies >= allies)) {
      const massAttack = untargetedOf('barbarians') ?? untargetedOf('hail-of-arrows');
      if (massAttack) return take(massAttack);
      // Random Strike: a Hail of Arrows from 2 same-suit cards.
      const hailVia = legal.find(
        (a): a is UseConversion => a.kind === 'UseConversionAction' && !a.pendingResponseId && conversionAs(a, view, registry) === 'hail-of-arrows' && conversionSpare(view, self, a, registry)
      );
      if (hailVia) return take(hailVia);
    }

    // Steal and Break: the lowest-HP non-ally, preferring one that wears equipment. A card its holder would draw for losing
    // does not count, and no such Tool goes to a seat that has nothing else in hand or worn (a delayed Tool on it is better left there).
    const cardsIn = (zoneId: string) => view.zones.find((z) => z.id === zoneId)?.cards ?? [];
    const losable = (seat: Seat) => cardsIn(seat.equipped.zoneId).filter((c) => !claimsCard(view, seat.id, c.definitionId, registry));
    const worthTaking = (seat: Seat | undefined) =>
      !!seat && (losable(seat).length === cardsIn(seat.equipped.zoneId).length || losable(seat).length + cardsIn(seat.hand.zoneId).length > 0);
    const grabTarget = (p: PlayCard) => view.seats.find((s) => s.id === p.targets[0]?.seatId);
    const wearsEquipment = (p: PlayCard) => {
      const target = grabTarget(p);
      return !!target && losable(target).length > 0;
    };
    const [grab] = [...targetedPlays(view, self, plays, 'steal', rank, registry), ...targetedPlays(view, self, plays, 'break', rank, registry)].filter((p) => worthTaking(grabTarget(p))).sort(
      (a, b) => Number(wearsEquipment(b)) - Number(wearsEquipment(a))
    );
    if (grab) return take(grab);

    // Conversions into a Break or a Capture, under the same rules as the cards.
    const targetSeat = (a: UseConversion) => view.seats.find((s) => s.id === a.targets[0].seatId)!;
    const conversionsAs = (as: string) =>
      legal.filter(
        (a): a is UseConversion =>
          a.kind === 'UseConversionAction' && !a.pendingResponseId && a.targets.length === 1 && conversionAs(a, view, registry) === as && conversionSpare(view, self, a, registry) && attackable(view, self, targetSeat(a), rank)
      );
    const [breakVia] = conversionsAs('break').filter((a) => worthTaking(targetSeat(a)));
    if (breakVia) return take(breakVia);
    // Strategic Pass and Swift Raid: a Farm as Steal.
    const [stealVia] = conversionsAs('steal').filter((a) => worthTaking(targetSeat(a)));
    if (stealVia) return take(stealVia);
    const [captureVia] = conversionsAs('capture').sort((x, y) => targetSeat(y).combinedHp - targetSeat(x).combinedHp);
    if (captureVia) return take(captureVia);
    // Blockade: a Starvation at the non-ally with the most hand cards.
    const holds = (seat: Seat) => view.zones.find((z) => z.id === seat.hand.zoneId)?.cards.length ?? 0;
    const [starvationVia] = conversionsAs('starvation').sort((x, y) => holds(targetSeat(y)) - holds(targetSeat(x)));
    if (starvationVia) return take(starvationVia);
    // Fire Strategy: Blaze at the weakest non-ally while holding 3 or more hand cards.
    const handCount = view.zones.find((z) => z.id === self.hand.zoneId)?.cards.length ?? 0;
    const byWeakest = (x: UseConversion, y: UseConversion) => rank(view, self, targetSeat(y)) - rank(view, self, targetSeat(x)) || targetSeat(x).index - targetSeat(y).index;
    const [blazeVia] = conversionsAs('blaze').filter((a) => targetSeat(a).id !== seatId).sort(byWeakest);
    if (blazeVia && handCount >= 3) return take(blazeVia);

    // Delayed Tools. Capture: the highest-HP non-ally. Starvation: the
    // non-ally in reach with the most hand cards. Lightning: at 3 HP or more.
    const targetOf = (p: PlayCard) => view.seats.find((s) => s.id === p.targets[0]?.seatId);
    const handSize = (p: PlayCard) => {
      const target = targetOf(p);
      return target ? (view.zones.find((z) => z.id === target.hand.zoneId)?.cards.length ?? 0) : 0;
    };
    const best = (candidates: PlayCard[], score: (p: PlayCard) => number) =>
      candidates.reduce<PlayCard | undefined>((top, p) => (!top || score(p) > score(top) ? p : top), undefined);
    const capture = best(targetedPlays(view, self, plays, 'capture', rank, registry), (p) => targetOf(p)?.combinedHp ?? 0);
    if (capture) return take(capture);
    const starvation = best(targetedPlays(view, self, plays, 'starvation', rank, registry), handSize);
    if (starvation) return take(starvation);
    const lightning = untargetedOf('lightning');
    if (lightning && self.combinedHp >= 3) return take(lightning);

    // Wine first when a Sha at a non-ally is legal: the Sha follows next.
    const shaPlays = targetedPlays(view, self, plays, 'sha', rank, registry);
    const shaTarget = view.seats.find((s) => s.id === shaPlays[0]?.targets[0]?.seatId);
    const wineOk = shaPlays.length > 0 && (!rules.wine || wineWorthPlaying(shaTarget));
    const wine = untargetedOf('wine');
    if (wine && wineOk) return take(wine);
    // Dong Zhuo's Wine, made from a spade, when he holds no real one.
    const wineVia = legal.find((a): a is UseConversion => a.kind === 'UseConversionAction' && !a.pendingResponseId && a.targets.length === 0 && conversionAs(a, view, registry) === 'wine' && conversionSpare(view, self, a, registry));
    if (wineVia && wineOk) return take(wineVia);
    // Whenever the engine offers a Sha (Crossbow lifts the limit); the safety cap still ends the turn.
    // Fierce Fire: a plain Sha as a Fire Attack (1 more target), at the weakest non-ally, while the HP loss is affordable.
    const [fireVia] = legal
      .filter((a): a is UseConversion => a.kind === 'UseConversionAction' && !a.pendingResponseId && a.targets.length >= 1 && conversionAs(a, view, registry) === 'fire-attack')
      .map((a) => ({ a, target: view.seats.find((s) => s.id === a.targets[0].seatId) }))
      .filter((t): t is { a: UseConversion; target: Seat } => !!t.target && isInPlay(t.target) && attackable(view, self, t.target, rank))
      .sort((x, y) => rank(view, self, y.target) - rank(view, self, x.target) || x.target.index - y.target.index)
      .map((t) => t.a);
    if (fireVia && self.combinedHp > 1 && conversionSpare(view, self, fireVia, registry)) return take(fireVia, 1);
    // The conversions into a Sha (Serpent Spear, Fighting Saint…), at the weakest non-ally first.
    const shaVias = legal
      .filter((a): a is UseConversion => a.kind === 'UseConversionAction' && a.targets.length >= 1 && conversionAs(a, view, registry) === 'sha')
      .map((a) => ({ a, target: view.seats.find((s) => s.id === a.targets[0].seatId) }))
      .filter((t): t is { a: UseConversion; target: Seat } => !!t.target && isInPlay(t.target) && attackable(view, self, t.target, rank))
      .sort((x, y) => rank(view, self, y.target) - rank(view, self, x.target) || x.target.index - y.target.index)
      .map((t) => t.a);
    // One that draws a card beats a real Sha at no better a target.
    const drawing = shaVias.find((a) => drawsForUse(view, self, a, registry) && conversionSpare(view, self, a, registry));
    if (drawing && (!shaTarget || rank(view, self, targetSeat(drawing)) >= rank(view, self, shaTarget))) return take(drawing, 1);
    const [sha] = shaPlays;
    if (sha) return take(sha, 1);
    // With no real Sha, any of them; one that takes any card waits for the better plays below.
    const [conversion] = shaVias.filter((a) => !takesAnyCard(view, self, a, registry));
    if (conversion && conversionSpare(view, self, conversion, registry)) return take(conversion, 1);
    // Rule C4: no Duel on a seat expected to outlast the bot (only with noWaste).
    const duelWorth = (target: Seat | undefined) => !(features.noWaste && features.answerRule) || (!!target && duelWorthStarting(view, self, target, registry));
    const [duel] = targetedPlays(view, self, plays, 'duel', rank, registry).filter((p) => duelWorth(view.seats.find((s) => s.id === p.targets[0]?.seatId)));
    if (duel) return take(duel);
    // Dueling Heroes: a Duel from an opposite-colour card, at the weakest non-ally.
    const [duelVia] = conversionsAs('duel').filter((a) => duelWorth(targetSeat(a))).sort(byWeakest);
    if (duelVia) return take(duelVia);
    // Coerce: when one attackable seat's weapon can reach another.
    const coerce = plays.find((p) => {
      if (p.targets.length !== 2 || definitionIdOf(view, p.cardInstanceId) !== 'coerce') return false;
      const [holder, victim] = p.targets.map((t) => view.seats.find((s) => s.id === t.seatId));
      return !!holder && !!victim && victim.id !== seatId && attackable(view, self, holder, rank) && attackable(view, self, victim, rank);
    });
    if (coerce) return take(coerce);
    const lateRule = rulePlay('late');
    if (lateRule) return take(lateRule);
    const late = pickActiveSkill(view, self, unruled, registry, 'late', legacyRank);
    if (late) return take(late);
    const anyCard = shaVias.find((a) => takesAnyCard(view, self, a, registry) && conversionSpare(view, self, a, registry));
    if (anyCard) return take(anyCard, 1);
    const lastRule = rulePlay('last');
    if (lastRule) return take(lastRule);
    if (endPhase) return take(endPhase);
  }

  // 6. Fallback: never stall.
  return take(endPhase ?? legal.find((a) => a.kind === 'PassAction') ?? legal[0]);
}

// Whether `effects` do nothing but reveal a General and log the use (no draw, heal, damage, card move or next step).
const onlyReveals = (effects: Effect[]) => effects.every((e) => e.kind === 'RevealGeneralEffect' || e.kind === 'AbilityUsedEffect');
// Rule D2: a hidden General's optional ask where Use only reveals it (and logs) and Decline changes nothing else.
const revealsForNothing = (choice: PendingChoice) => {
  const use = choice.options.find((o) => o.id === 'use');
  const decline = choice.options.find((o) => o.id === 'decline');
  return !!use && use.effects.some((e) => e.kind === 'RevealGeneralEffect') && onlyReveals(use.effects) && onlyReveals(decline?.effects ?? []);
};

// Simple, explainable opponent; see the bot-opponents design spec for its rules.
// The ranker decides which non-ally a targeted play goes to (a RankerFactory is built per decision).
export function createRuleBasedPolicy(id: string, rank: TargetRanker | RankerFactory, rules: CardPlayRules = NO_CARD_PLAY_RULES, responseRules: ResponseRules = NO_RESPONSE_RULES, generalValues?: Readonly<Record<string, number>> | PickTables, features: BotFeatures = NO_FEATURES): BotPolicy {
  return { id, decide: (view, seatId, legal, registry, memory) => decide(rank, rules, responseRules, generalValues, features, view, seatId, legal, registry, memory) };
}

// Stage 4 shipped: General pairs are chosen with the measured value table (max HP breaks ties). Kingdom Wars
// Part 1 shipped: the rule registry decides when each Kingdom Wars card and skill is worth using. Kingdom Wars
// Part 2 shipped: the bot reads the table (forces, the leading force, truce partners) and ranks targets by it
// (tableRank, rule 6). Kingdom Wars Part 3 shipped without rule C: no wasted plays, costly targets, surplus
// Tools, no reveal for nothing, legacy picks on the ranker; it still answers every hit (answerRule off). Kingdom
// Wars Part 4 shipped by the developer's decision (2026-11-12): the force-adjusted Kingdom Wars table picks Kingdom
// Wars Generals, although gate 6 (all-bot force spread) failed on one run (see docs/deferrals.md); Identity keeps
// GENERAL_VALUES. In Identity it reads hidden roles by weighing role deals (role-deals.ts). 'rule-based-picks-kw' keeps the same picks as a reference; 'rule-based-v6' stays frozen.
export const ruleBasedPolicy: BotPolicy = createRuleBasedPolicy('rule-based', tableRank, NO_CARD_PLAY_RULES, NO_RESPONSE_RULES, { identity: GENERAL_VALUES, kingdomWars: KINGDOM_WARS_TABLE }, { rules: KINGDOM_WARS_RULES, tableReading: true, noWaste: true, answerRule: false, roleReading: 'deals' });

// Weakest-first targeting and highest-max-HP General pairs, frozen as a fixed opponent for the tournament
// harness. 'rule-based-v1' was 'rule-based' before the Stage 4 value table; 'rule-based-v2' is the same bot,
// kept as the baseline Stage 4 was judged against.
export const ruleBasedV1Policy: BotPolicy = createRuleBasedPolicy('rule-based-v1', weakestFirst);
export const ruleBasedV2Policy: BotPolicy = createRuleBasedPolicy('rule-based-v2', weakestFirst);

// 'rule-based' as it was before Kingdom Wars Part 1, frozen as the baseline Part 1 was judged against.
export const ruleBasedV3Policy: BotPolicy = createRuleBasedPolicy('rule-based-v3', weakestFirst, NO_CARD_PLAY_RULES, NO_RESPONSE_RULES, GENERAL_VALUES, NO_FEATURES);

// 'rule-based' as it was at the end of Kingdom Wars Part 1, frozen as the baseline Part 2 was judged against.
export const ruleBasedV4Policy: BotPolicy = createRuleBasedPolicy('rule-based-v4', weakestFirst, NO_CARD_PLAY_RULES, NO_RESPONSE_RULES, GENERAL_VALUES, { rules: KINGDOM_WARS_RULES, tableReading: false, noWaste: false, answerRule: false });

// 'rule-based' as it was at the end of Kingdom Wars Part 2, frozen as the baseline Part 3 is judged against.
export const ruleBasedV5Policy: BotPolicy = createRuleBasedPolicy('rule-based-v5', tableRank, NO_CARD_PLAY_RULES, NO_RESPONSE_RULES, GENERAL_VALUES, { rules: KINGDOM_WARS_RULES, tableReading: true, noWaste: false, answerRule: false });

// Part 3 candidate: 'rule-based' with the no-waste rules on; judged against 'rule-based-v5'.
export const ruleBasedWastePolicy: BotPolicy = createRuleBasedPolicy('rule-based-waste', tableRank, NO_CARD_PLAY_RULES, NO_RESPONSE_RULES, GENERAL_VALUES, { rules: KINGDOM_WARS_RULES, tableReading: true, noWaste: true, answerRule: true });

// Part 3 without rule C: the same bot, but it answers every hit and starts Duels as v5 does.
export const ruleBasedWasteNoCPolicy: BotPolicy = createRuleBasedPolicy('rule-based-waste-no-c', tableRank, NO_CARD_PLAY_RULES, NO_RESPONSE_RULES, GENERAL_VALUES, { rules: KINGDOM_WARS_RULES, tableReading: true, noWaste: true, answerRule: false });

// 'rule-based' as it was at the end of Kingdom Wars Part 3, frozen as the baseline Part 4 is judged against.
export const ruleBasedV6Policy: BotPolicy = createRuleBasedPolicy('rule-based-v6', tableRank, NO_CARD_PLAY_RULES, NO_RESPONSE_RULES, GENERAL_VALUES, { rules: KINGDOM_WARS_RULES, tableReading: true, noWaste: true, answerRule: false });

// 'rule-based' as it was before the Identity role reading (2026-12-25), frozen as the baseline that is judged against.
export const ruleBasedV7Policy: BotPolicy = createRuleBasedPolicy('rule-based-v7', tableRank, NO_CARD_PLAY_RULES, NO_RESPONSE_RULES, { identity: GENERAL_VALUES, kingdomWars: KINGDOM_WARS_TABLE }, { rules: KINGDOM_WARS_RULES, tableReading: true, noWaste: true, answerRule: false });

// Part 4 challenger: 'rule-based' picking Kingdom Wars Generals (and choosing for Impetus for Conflicts) by the
// fitted Kingdom Wars table and pair bonuses; Identity games keep today's table (rule R5).
export const ruleBasedPicksKwPolicy: BotPolicy = createRuleBasedPolicy('rule-based-picks-kw', tableRank, NO_CARD_PLAY_RULES, NO_RESPONSE_RULES, { identity: GENERAL_VALUES, kingdomWars: KINGDOM_WARS_TABLE }, { rules: KINGDOM_WARS_RULES, tableReading: true, noWaste: true, answerRule: false });
