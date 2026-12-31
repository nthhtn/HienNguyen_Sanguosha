import type { ContentRegistry, GeneralDefinition } from 'engine';
import { generalsData } from '../../data/generals';
import { GENERAL_SKILLS } from './generals';
import { kingdomWarsGeneralRecords, type KingdomWarsGeneralRecord } from './kingdomWarsGenerals';
import { readyKingdomWarsSkills } from './kingdomWarsSkills';
import { kingdomWarsGeneralId } from './generalIds';
import { LANDLORD_SKILLS } from './modes/landlordSkills';
import { HULAO_GATE_SKILLS } from './modes/hulaoGateSkills';
import { SOLDIERS } from './soldiers';
import { allianceGiftRule } from './shared/alliance';
import { fireAttackCard, lightningAttackCard, shaCard } from './cards/sha';
import { shanCard } from './cards/shan';
import { peachCard } from './cards/peach';
import { wineCard } from './cards/wine';
import { duelCard } from './cards/duel';
import { wuxieCard } from './cards/wuxie';
import { wuxieGuoCard } from './cards/wuxie-guo';
import { amassCard } from './cards/amass';
import { allyFarAttackNearCard } from './cards/ally-far-attack-near';
import { ascertainCard } from './cards/ascertain';
import { drawTwoCard } from './cards/draw-two';
import { barbariansCard, hailOfArrowsCard } from './cards/mass-attack';
import { peachGardenCard } from './cards/peach-garden';
import { stealCard } from './cards/steal';
import { breakCard } from './cards/break';
import { harvestCard } from './cards/harvest';
import { coerceCard } from './cards/coerce';
import { captureCard } from './cards/capture';
import { starvationCard } from './cards/starvation';
import { lightningCard } from './cards/lightning';
import { silverLionCard, horseCards, crossbowCard, blackPommelCard, jingFanCard } from './cards/equipment';
import { ironArmorCard } from './cards/equipment/iron-armor';
import { breastplateCard } from './cards/equipment/breastplate';
import { jadeSealCard } from './cards/equipment/jade-seal';
import { woodenOxCard } from './cards/equipment/wooden-ox';
import { greenDragonBladeCard } from './cards/equipment/green-dragon-blade';
import { axeCard } from './cards/equipment/axe';
import { skyScorcherCard } from './cards/equipment/sky-scorcher';
import { drowningCard } from './cards/drowning';
import { burningCampsCard } from './cards/burning-camps';
import { imperialOrderCard } from './cards/imperial-order';
import { threatenEmperorCard } from './cards/threaten-emperor';
import { dragonPhoenixCard } from './cards/equipment/dragon-phoenix';
import { strategicGreenDragonBladeCard, strategicSkyScorcherCard } from './cards/equipment/strategic-weapons';
import { lureTigerCard } from './cards/lure-tiger';
import { fightTogetherCard } from './cards/fight-together';
import { allianceFeastCard } from './cards/alliance-feast';
import { blazeCard } from './cards/blaze';
import { chainsCard } from './cards/chains';
import { serpentSpearCard } from './cards/equipment/serpent-spear';
import { eightTrigramsCard } from './cards/equipment/eight-trigrams';
import { blackShieldCard } from './cards/equipment/black-shield';
import { woodArmorCard } from './cards/equipment/wood-armor';
import { genderSwordsCard } from './cards/equipment/gender-swords';
import { ancientScimitarCard } from './cards/equipment/ancient-scimitar';
import { iceSwordCard } from './cards/equipment/ice-sword';
import { fireFanCard } from './cards/equipment/fire-fan';
import { wuSixSwordsCard } from './cards/equipment/wu-six-swords';
import { tridentGlaiveCard } from './cards/equipment/trident-glaive';
import { longbowCard } from './cards/equipment/longbow';

// The General a Kingdom Wars record registers as, tagged with its add-on pack when it has one, and with the General it replaces when it is a Lord.
export function kingdomWarsGeneralDefinition(rec: KingdomWarsGeneralRecord): GeneralDefinition {
  const kingdom = (rec.force[0].toUpperCase() + rec.force.slice(1)) as GeneralDefinition['kingdom'];
  return {
    id: kingdomWarsGeneralId(rec.id), kingdom, maxHp: rec.maxHp, gender: rec.gender, skills: readyKingdomWarsSkills(rec),
    ...(rec.pack ? { pack: rec.pack } : {}),
    ...(rec.lordOf ? { lordOf: kingdomWarsGeneralId(rec.lordOf) } : {}),
  };
}

function buildGenerals(): GeneralDefinition[] {
  const generals: GeneralDefinition[] = [];
  for (const [id, data] of Object.entries(generalsData)) {
    // maxHp is load-bearing for combined HP, so a general without one stays out
    // of play rather than silently defaulting.
    if (data.maxHp === null) {
      console.warn(`Excluding general "${id}" from registry: maxHp not yet known.`);
      continue;
    }
    generals.push({ id, kingdom: data.kingdom, maxHp: data.maxHp, gender: data.gender, ...(data.pack ? { pack: data.pack } : {}), skills: GENERAL_SKILLS.get(id) ?? [] });
  }
  // Skill logic with no data file would silently never be playable.
  for (const id of GENERAL_SKILLS.keys()) {
    if (!generals.some((g) => g.id === id)) {
      throw new Error(`Hand-coded skills exist for general "${id}" but it has no data file`);
    }
  }
  generals.push(...kingdomWarsGeneralRecords().map(kingdomWarsGeneralDefinition));
  // Last: the Soldiers are never dealt, and the first ids stay real Generals.
  generals.push(...SOLDIERS);
  return generals;
}

export function buildContentRegistry(): ContentRegistry {
  const cards = [shaCard, fireAttackCard, lightningAttackCard, shanCard, peachCard, wineCard, duelCard, wuxieCard, drawTwoCard, barbariansCard, hailOfArrowsCard, peachGardenCard, stealCard, breakCard, harvestCard, coerceCard, captureCard, starvationCard, lightningCard, silverLionCard, greenDragonBladeCard, ...horseCards, crossbowCard, blackPommelCard, eightTrigramsCard, blackShieldCard, woodArmorCard, genderSwordsCard, ancientScimitarCard, iceSwordCard, fireFanCard, longbowCard, axeCard, skyScorcherCard, serpentSpearCard, blazeCard, chainsCard, wuSixSwordsCard, tridentGlaiveCard, wuxieGuoCard, amassCard, allyFarAttackNearCard, ascertainCard, jingFanCard, ironArmorCard, breastplateCard, jadeSealCard, woodenOxCard, drowningCard, fightTogetherCard, allianceFeastCard, lureTigerCard, burningCampsCard, imperialOrderCard, threatenEmperorCard, strategicGreenDragonBladeCard, strategicSkyScorcherCard, dragonPhoenixCard];
  const generals = buildGenerals();
  return {
    cards: new Map(cards.map((c) => [c.id, c])),
    generals: new Map(generals.map((g) => [g.id, g])),
    allianceGift: allianceGiftRule,
    // Skills no General prints, gained in a mode (the Landlord's Soar and Domineer; Hulao Gate's Asura, Divine
    // Wrath, Divine Halberd and the Allies' Reforge).
    skills: new Map([...LANDLORD_SKILLS, ...HULAO_GATE_SKILLS].map((s) => [s.id, s])),
  };
}

let natureRegistry: ContentRegistry | undefined;

// The element an elemental card carries (Fire Attack: fire, Lightning Attack:
// thunder), for the UI to mark it; null for any other card.
// Whether the card may be Recast (CardDefinition.recastable), for the app's labels, which hold no registry.
export function isRecastable(id: string): boolean {
  natureRegistry ??= buildContentRegistry();
  return natureRegistry.cards.get(id)?.recastable === true;
}

export function cardNature(id: string): 'fire' | 'thunder' | null {
  natureRegistry ??= buildContentRegistry();
  return natureRegistry.cards.get(id)?.nature ?? null;
}
