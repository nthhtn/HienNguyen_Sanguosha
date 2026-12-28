import { allianceMarksRule } from './alliance-marks';
import { fireFanRule, tridentGlaiveRule } from './equipment';
import { botRules, BotRuleRegistry } from './registry';
import { allianceFeastRule, breastplateRule, burningCampsRule, drowningRule, fightTogetherRule, imperialOrderRule, ironArmorRule, lureTigerRule, threatenEmperorRule } from './strategic-advantage';
import { benevolenceRule, femmeFataleRule, impetusForConflictsRule } from './skills';
import { allyFarAttackNearRule, amassRule, ascertainRule, blazeRule, chainsRule, harvestRule } from './tools';
import { jadeSealRule, woodenOxRule } from './treasures';
import { wuxieKingdomRule } from './wuxie-guo';

// Kingdom Wars card and skill knowledge for the bot (the Strategic Advantage pack's included), keyed by card
// or skill id.
export const KINGDOM_WARS_RULES: BotRuleRegistry = botRules([
  amassRule, allyFarAttackNearRule, harvestRule, ascertainRule, chainsRule, blazeRule,
  wuxieKingdomRule, fireFanRule, tridentGlaiveRule,
  femmeFataleRule, impetusForConflictsRule, benevolenceRule,
  drowningRule, fightTogetherRule, allianceFeastRule, ironArmorRule, breastplateRule, jadeSealRule,
  lureTigerRule, burningCampsRule, imperialOrderRule, threatenEmperorRule,
  // Late plays, after every other rule's: marked cards are given away before one is put under a Wooden Ox.
  allianceMarksRule, woodenOxRule,
]);
