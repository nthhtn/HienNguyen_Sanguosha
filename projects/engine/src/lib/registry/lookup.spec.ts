import { findSkill, lookupCard, lookupGeneral, lookupMode, soldierFor } from './lookup';
import { ContentRegistry, ModeRegistry, CardDefinition, GeneralDefinition, GameModeDefinition, SkillDefinition } from './types';

describe('registry lookups', () => {
  it('finds a registered card definition by id', () => {
    const sha: CardDefinition = { id: 'sha', name: 'Slash', category: 'basic', play: () => [] };
    const registry: ContentRegistry = { cards: new Map([['sha', sha]]), generals: new Map() };
    expect(lookupCard(registry, 'sha')).toBe(sha);
  });

  it('throws a clear error for an unregistered card id', () => {
    const registry: ContentRegistry = { cards: new Map(), generals: new Map() };
    expect(() => lookupCard(registry, 'does-not-exist')).toThrow(/does-not-exist/);
  });

  it('finds a registered general definition by id', () => {
    const general: GeneralDefinition = { id: 'g1', kingdom: 'Wei', maxHp: 4, skills: [] };
    const registry: ContentRegistry = { cards: new Map(), generals: new Map([['g1', general]]) };
    expect(lookupGeneral(registry, 'g1')).toBe(general);
  });

  it('finds the Soldier of a General’s Kingdom and gender, male when it has none, or fails clearly', () => {
    const general = (id: string, change: Partial<GeneralDefinition>): GeneralDefinition => ({ id, kingdom: 'Wei', maxHp: 0, skills: [], ...change });
    const all = [general('plain', { gender: 'female' }), general('man', { gender: 'male', soldier: true }), general('woman', { gender: 'female', soldier: true })];
    const registry: ContentRegistry = { cards: new Map(), generals: new Map(all.map((g) => [g.id, g])) };
    expect(soldierFor(registry, all[0]).id).toBe('woman');
    expect(soldierFor(registry, { id: 'x', kingdom: 'Wei' }).id).toBe('man');
    expect(() => soldierFor(registry, { id: 'x', kingdom: 'Shu' })).toThrow('No Soldier for x: the registry has none that is Shu and male');
  });

  it('finds a registered game mode by id', () => {
    const mode: GameModeDefinition = {
      id: 'guozhan',
      setup: (() => { throw new Error('not used in this test'); }) as GameModeDefinition['setup'],
      checkWinCondition: () => null,
      triggers: [],
    };
    const modes: ModeRegistry = new Map([['guozhan', mode]]);
    expect(lookupMode(modes, 'guozhan')).toBe(mode);
  });

  it('finds a mode skill no General prints', () => {
    const soar: SkillDefinition = { id: 'test-mode-skill' };
    const registry: ContentRegistry = { cards: new Map(), generals: new Map(), skills: new Map([[soar.id, soar]]) };
    expect(findSkill(registry, 'test-mode-skill')).toBe(soar);
  });

  it('prefers a General skill over a mode skill of the same id', () => {
    const printed: SkillDefinition = { id: 'dup' };
    const mode: SkillDefinition = { id: 'dup' };
    const general: GeneralDefinition = { id: 'g1', kingdom: 'Wei', maxHp: 4, skills: [printed] };
    const registry: ContentRegistry = { cards: new Map(), generals: new Map([['g1', general]]), skills: new Map([['dup', mode]]) };
    expect(findSkill(registry, 'dup')).toBe(printed);
  });
});
