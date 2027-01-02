import { ContentRegistry, ModeRegistry, CardDefinition, GeneralDefinition, GameModeDefinition, SkillDefinition } from './types';

export function lookupCard(registry: ContentRegistry, id: string): CardDefinition {
  const card = registry.cards.get(id);
  if (!card) throw new Error(`Unknown card definition id: ${id}`);
  return card;
}

export function lookupGeneral(registry: ContentRegistry, id: string): GeneralDefinition {
  const general = registry.generals.get(id);
  if (!general) throw new Error(`Unknown general definition id: ${id}`);
  return general;
}

// The Soldier who replaces `general` when it is removed: same Kingdom and gender (male when the General has none).
export function soldierFor(registry: ContentRegistry, general: Pick<GeneralDefinition, 'id' | 'kingdom' | 'gender'>): GeneralDefinition {
  const gender = general.gender ?? 'male';
  for (const g of registry.generals.values()) if (g.soldier && g.kingdom === general.kingdom && g.gender === gender) return g;
  throw new Error(`No Soldier for ${general.id}: the registry has none that is ${general.kingdom} and ${gender}`);
}

export function lookupMode(modes: ModeRegistry, id: string): GameModeDefinition {
  const mode = modes.get(id);
  if (!mode) throw new Error(`Unknown game mode id: ${id}`);
  return mode;
}

// A skill by id, from whichever General has it. Skill ids are unique across Generals.
export function findSkill(registry: ContentRegistry, skillId: string): SkillDefinition | undefined {
  for (const general of registry.generals.values()) {
    const found = general.skills.find((s) => s.id === skillId);
    if (found) return found;
  }
  return registry.skills?.get(skillId);
}
