import type { Abilities, CardDefinition, Effect, EquipSlot, GameState } from 'engine';
import { requireZoneOfKind, isInPlay } from 'engine';
import { cardsData } from '../../../../data/cards';
import { armorIgnored } from '../../shared/abilities';

// Every equipment card's slot, keyed by definition id. play() has no registry
// access, so this is how an equip finds the slot of the card already worn.
const EQUIP_SLOT_BY_ID = new Map<string, EquipSlot>();

export function equipSlotOf(definitionId: string): EquipSlot | null {
  return EQUIP_SLOT_BY_ID.get(definitionId) ?? null;
}

interface EquipmentExtras {
  abilities?: Abilities;
  onUnequip?: CardDefinition['onUnequip'];
  onJudged?: CardDefinition['onJudged'];
  // Steps of a worn card's own ability (CardStepEffect with the card as `card`).
  onStep?: CardDefinition['onStep'];
  // What its wearer may start on purpose in its Play Phase.
  wornActive?: CardDefinition['wornActive'];
}

export function makeEquipmentCard(id: string, name: string, equipSlot: EquipSlot, weaponRange?: number, extras: EquipmentExtras = {}): CardDefinition {
  EQUIP_SLOT_BY_ID.set(id, equipSlot);
  return {
    id,
    name,
    category: 'equipment',
    equipSlot,
    ...(weaponRange !== undefined ? { weaponRange } : {}),
    ...(extras.abilities ? { abilities: extras.abilities } : {}),
    ...(extras.onUnequip ? { onUnequip: extras.onUnequip } : {}),
    ...(extras.onJudged ? { onJudged: extras.onJudged } : {}),
    ...(extras.onStep ? { onStep: extras.onStep } : {}),
    ...(extras.wornActive ? { wornActive: extras.wornActive } : {}),
    legalPlayTargets: () => [[]],
    // One card per slot: whatever already fills this slot goes to the discard
    // pile first, then the played card is equipped. A Treasure played from
    // under the Treasure it replaces waits in `processing` meanwhile: the cards
    // under a lost one are discarded, and it is not one of them any more.
    play: (state: GameState, ctx) => {
      const equipZoneId = `${ctx.seatId}:equip`;
      const cardsIn = (zoneId: string | undefined) => state.zones.find((z) => z.id === zoneId)?.cards ?? [];
      const worn = cardsIn(equipZoneId);
      const replaced = worn.filter((c) => equipSlotOf(c.definitionId) === equipSlot);
      const discardPile = requireZoneOfKind(state.zones, 'discardPile');
      const underTreasure = cardsIn(state.seats.find((s) => s.id === ctx.seatId)?.underTreasure?.zoneId);
      const fromUnderReplaced = equipSlot === 'treasure' && replaced.length > 0 && underTreasure.some((c) => c.instanceId === ctx.cardInstanceId);
      const effects: Effect[] = [
        ...(fromUnderReplaced ? [{ kind: 'MoveCardEffect' as const, cardInstanceId: ctx.cardInstanceId, toZoneId: requireZoneOfKind(state.zones, 'processing').id }] : []),
        ...replaced.map((c): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId: discardPile.id })),
      ];
      effects.push({ kind: 'MoveCardEffect', cardInstanceId: ctx.cardInstanceId, toZoneId: equipZoneId });
      return effects;
    },
  };
}

type DamageStep = Extract<Effect, { kind: 'DamageEffect' }>;

// Silver Lion: damage over 1 to its wearer becomes 1, unless it comes from a
// Sha whose user ignores armour. When it leaves its wearer's equipment for any
// reason, the wearer recovers 1 HP (not once they're out of the game).
export const silverLionCard = makeEquipmentCard('silver-lion', 'Silver Lion', 'armor', undefined, {
  abilities: {
    triggers: [
      {
        point: 'before:DamageEffect',
        // The amount is not tested here: triggers are gathered on the damage as first dealt, and a skill may
        // still raise it before the effect runs.
        condition: (state, subject, owner, registry) => {
          const { damage } = subject as DamageStep;
          return (
            owner?.kind === 'equipment' &&
            damage.target.kind === 'seat' &&
            damage.target.seatId === owner.seatId &&
            !(registry && armorIgnored(state, damage, registry))
          );
        },
        effect: (_state, subject) => {
          const step = subject as DamageStep;
          return step.damage.amount > 1 ? [{ ...step, damage: { ...step.damage, amount: 1 } }] : [step];
        },
      },
    ],
  },
  onUnequip: (state, { seatId }) =>
    state.seats.some((s) => s.id === seatId && isInPlay(s)) ? [{ kind: 'HealEffect', target: { kind: 'seat', seatId }, amount: 1 }] : [],
});
const HORSE_IDS = ['di-lu', 'shadow-runner', 'storm-runner', 'hua-liu', 'red-hare', 'da-yuan', 'zi-xing'];

// Horses: the data's `mount` names the slot. Distance is read from the slot (seatDistance).
export const horseCards: CardDefinition[] = HORSE_IDS.map((id) => {
  const data = cardsData[id];
  if (!data?.mount) throw new Error(`Horse "${id}" has no mount in the data`);
  return makeEquipmentCard(id, data.name, data.mount === 'defensive' ? 'defensiveMount' : 'offensiveMount');
});

// Crossbow: any number of Sha a turn while worn.
export const crossbowCard = makeEquipmentCard('crossbow', 'Crossbow', 'weapon', cardsData['crossbow'].range, {
  abilities: { modifiers: { shaLimit: Number.POSITIVE_INFINITY } },
});

// Black Pommel: the target's armour has no effect on your Sha's damage.
export const blackPommelCard = makeEquipmentCard('black-pommel', 'Black Pommel', 'weapon', cardsData['black-pommel'].range, {
  abilities: { modifiers: { ignoresArmor: true } },
});

// Jing Fan: an offensive Mount (Strategic Advantage).
export const jingFanCard = makeEquipmentCard('jing-fan', 'Jing Fan', 'offensiveMount');
