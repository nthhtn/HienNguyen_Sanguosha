/*
 * Public API Surface of content
 */
export * from './lib/registry';
export * from './lib/modes/guozhan';
export { identityMode, identityMaxSeats, identityPool, identityLordPool, godGenerals, isGodGeneral, IDENTITY_EXCLUDED_GENERAL_IDS } from './lib/modes/identity';
export { IDENTITY_MIN_SEATS, IDENTITY_MAX_SEATS, roleSet, dealRoles, identityResult } from './lib/modes/identityRules';
export type { IdentityRole } from './lib/modes/identityRules';
export { landlordMode, LANDLORD_SKILL_IDS } from './lib/modes/landlord';
export { LANDLORD_SEATS, LANDLORD_SIDES, landlordResult } from './lib/modes/landlordRules';
export type { LandlordRole } from './lib/modes/landlordRules';
export { hulaoGateMode, hulaoGatePool, ALLY_SKILL_ID, FLIP_AT_HP, LUBU_FIRST_FORM_HP, LUBU_FLIPPED_MARK, LUBU_GENERAL_ID, LUBU_SECOND_FORM_HP, LUBU_SECOND_FORM_SKILL_IDS } from './lib/modes/hulaoGate';
export { HULAO_GATE_SEATS, HULAO_GATE_SIDES, ALLY_ROLES_IN_TURN_ORDER, BANNED_GENERAL_IDS, EXCLUDED_CARD_IDS, OPENING_HANDS, RETREAT_TURNS, REGROUP_DRAW, hulaoGateResult } from './lib/modes/hulaoGateRules';
export type { HulaoGateRole } from './lib/modes/hulaoGateRules';
export { MODES, modeIdOfState, modeById, modeForDeck, PACKS, MODE_REGISTRATIONS, checkRoomSetup, deckForPacks, addOnPackIdsOf, libraryAddOnPackIds, modeStyleOf, seatLimitsFor, sidesOf, arrivalSide, dealSides, sidesBalanced } from './lib/modes';
export type { ContentPackRegistration, ModeRegistration, ModeSide, ModeSides, ModeStyle, SetupCheck } from './lib/modes';
export * from './lib/decks';
export * from './lib/artSets';
export * from './lib/assets';
export * from './lib/kingdomWarsCards';
export * from './lib/packs';
export * from './lib/kingdomWarsGenerals';
export * from './lib/synergisticPartners';
export * from './lib/comboPairs';
export * from './lib/generalIds';
export * from './lib/soldiers';
export * from './lib/wikiKingdomWarsGenerals';
export {
  abilityHint, abilityName, kingdomWarsCardTranslation, kingdomWarsGeneralDisplayData, kingdomWarsGeneralTranslations, cardDisplayData, cardIds,
  cardTranslations, choicePromptText, competeOutcomeText, ENGLISH_PROSE, generalIds, generalTranslations, judgmentOutcomeText, judgmentRuleText, modeSkillText,
  reviewGeneralIds, seatPickText, selectionText, skillIdOf, stepSelectionText, strengthenedSkillText,
} from './lib/display';
export type {
  KingdomWarsGeneralDisplayData, KingdomWarsGeneralTranslation, CardDisplayData, CardTranslation, GeneralDisplayData, GeneralTranslation, JudgmentOutcomeNames, SkillLine,
} from './lib/display';
export { baseSkillId } from './lib/kingdomWarsBase';
export * from './lib/generalDisplay';
export * from './lib/seatSkills';
export * from './lib/botNames';
export * from './lib/judgmentOutcome';
export * from './lib/resolutionNotice';
export { seatGender } from './lib/shared/gender';
export { besiegersOf, bigKingdoms, kingdomHasRoom, kingdomSize, livingLordOf, lordFallen, seatsOfSize } from './lib/shared/kingdom';
export type { KingdomSize } from './lib/shared/kingdom';
export { removeGeneral } from './lib/shared/removal';
export { besiegedSeatIds, FORMATION_CALL_OPTIONS, formationMates, isFormationCallChoice, withFormationCall } from './lib/shared/formation';
export { isStrengthened, strengthenedSkillIds } from './lib/shared/strengthened';
export { equipSlotOf } from './lib/cards/equipment';
export { isRecast, isRecastPlay } from './lib/cards/chains';
export * from './lib/wiki';
export { BASE_GENERAL_IDS, FIRE_GENERAL_IDS, FOREST_GENERAL_IDS, MOUNTAIN_GENERAL_IDS, OKF_2011_GENERAL_IDS, OKF_2012_GENERAL_IDS, OKF_2013_GENERAL_IDS, OKF_2014_GENERAL_IDS, OKF_2015_GENERAL_IDS, OKF_GENERAL_IDS, WIND_GENERAL_IDS } from './lib/generals';
export { attackRange, distanceAura, seatDistance } from './lib/shared/queries';
export { shaTargetIds } from './lib/shared/shaRules';
export * from './lib/wikiDistance';
export * from './lib/skill-danger';
export { competeAsked, COMPETE_SHIFTS, shiftedRank, type CompeteAsked, type CompeteShift } from './lib/shared/compete';
export { activeAbilities, answersNeededAgainst, canBeChained } from './lib/shared/abilities';
export { extraCostOf, wouldStop } from './lib/shared/stops';
export * from './lib/resolutionSpans';
