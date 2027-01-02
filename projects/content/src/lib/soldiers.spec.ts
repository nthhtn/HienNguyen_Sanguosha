import { soldierFor } from 'engine';
import { generalDisplayData } from './generalDisplay';
import { generalPool } from './modes/guozhan';
import { buildContentRegistry } from './registry';
import { soldierName, SOLDIERS } from './soldiers';
import { wikiKingdomWarsGenerals } from './wikiKingdomWarsGenerals';

const registry = buildContentRegistry();

describe('Soldiers', () => {
  it('has one Soldier for each Kingdom and gender, without skills', () => {
    expect(SOLDIERS.map((s) => `${s.kingdom}/${s.gender}`).sort()).toEqual(['Qun/female', 'Qun/male', 'Shu/female', 'Shu/male', 'Wei/female', 'Wei/male', 'Wu/female', 'Wu/male']);
    for (const s of SOLDIERS) expect(registry.generals.get(s.id)).toMatchObject({ soldier: true, skills: [], maxHp: 0 });
    expect(soldierFor(registry, registry.generals.get('kingdomWars:zhen-ji')!).id).toBe('kingdomWars:soldier-wei-female');
    expect(soldierFor(registry, { id: 'x', kingdom: 'Wu' }).id).toBe('kingdomWars:soldier-wu-male');
  });

  it('is named in both languages', () => {
    expect(generalDisplayData('kingdomWars:soldier-shu-male')).toEqual({ name: 'Soldier', title: null, skills: [] });
    expect(generalDisplayData('kingdomWars:soldier-shu-male', 'vi')?.name).toBe('Binh sĩ');
    expect(soldierName('kingdomWars:zhen-ji')).toBeNull();
  });

  it('is in no pool, with every pack ticked', () => {
    const pool = generalPool(registry, 'kingdomWars', ['strategicAdvantage', 'formation', 'momentum']);
    expect(pool.filter((id) => registry.generals.get(id)?.soldier)).toEqual([]);
  });

  it('is in no Wiki list', () => {
    expect(wikiKingdomWarsGenerals(['formation', 'momentum']).some((g) => g.id.includes('soldier'))).toBe(false);
  });
});
