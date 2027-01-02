import { DECK_IDS } from '../decks';
import { buildContentRegistry } from '../registry';
import { guozhanMaxSeats } from './guozhan';
import { identityMaxSeats } from './identity';
import { MODES } from './index';
import { MODE_REGISTRATIONS, PACKS, addOnPackIdsOf, checkRoomSetup, deckForPacks, modeStyleOf, seatLimitsFor, sidesOf } from './registry';
import { generalPool } from './guozhan';

const prod = { production: true };
const dev = { production: false };

describe('mode and content pack registries', () => {
  it('Identity is a Single General mode and Guozhan a Dual General mode', () => {
    expect(modeStyleOf('identity')).toBe('single');
    expect(modeStyleOf('guozhan')).toBe('dual');
    expect(() => modeStyleOf('nope')).toThrow();
  });

  it('the Strategic Advantage pack is a Kingdom Wars add-on of Guozhan, in production too', () => {
    const setup = { modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage'] };
    expect(checkRoomSetup(setup, dev)).toEqual({ ok: true });
    expect(checkRoomSetup(setup, prod)).toEqual({ ok: true });
    expect(checkRoomSetup({ modeId: 'guozhan', contentPackIds: ['identity', 'strategicAdvantage'] }, dev)).toEqual({ ok: false, reason: 'pack_not_accepted' });
    expect(checkRoomSetup({ modeId: 'identity', contentPackIds: ['identity', 'strategicAdvantage'] }, dev)).toEqual({ ok: false, reason: 'pack_not_accepted' });
  });

  it('the Formation pack is a Kingdom Wars add-on of Guozhan, development only', () => {
    const setup = { modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage', 'formation'] };
    expect(checkRoomSetup(setup, dev)).toEqual({ ok: true });
    expect(checkRoomSetup(setup, prod)).toEqual({ ok: false, reason: 'development_only' });
    expect(checkRoomSetup({ modeId: 'guozhan', contentPackIds: ['identity', 'formation'] }, dev)).toEqual({ ok: false, reason: 'pack_not_accepted' });
  });

  it('the Momentum pack is a Kingdom Wars add-on of Guozhan, development only', () => {
    const setup = { modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage', 'formation', 'momentum'] };
    expect(checkRoomSetup(setup, dev)).toEqual({ ok: true });
    expect(checkRoomSetup(setup, prod)).toEqual({ ok: false, reason: 'development_only' });
    expect(checkRoomSetup({ modeId: 'guozhan', contentPackIds: ['identity', 'momentum'] }, dev)).toEqual({ ok: false, reason: 'pack_not_accepted' });
  });

  it('exactly the Formation, Momentum and God packs are held back from production', () => {
    expect(Object.values(PACKS).filter((p) => !p.production).map((p) => p.id)).toEqual(['god', 'formation', 'momentum']);
    expect(Object.values(MODE_REGISTRATIONS).filter((m) => !m.production)).toEqual([]);
  });

  it('the God Generals pack is an Identity add-on, development only, and Guozhan refuses it', () => {
    expect(checkRoomSetup({ modeId: 'identity', contentPackIds: ['identity', 'god'] }, dev)).toEqual({ ok: true });
    expect(checkRoomSetup({ modeId: 'identity', contentPackIds: ['identity', 'god'] }, prod)).toEqual({ ok: false, reason: 'development_only' });
    expect(checkRoomSetup({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'god'] }, dev)).toEqual({ ok: false, reason: 'pack_not_accepted' });
  });

  it('the Identity pool has no God General until the pack is ticked, then all eight', () => {
    const registry = buildContentRegistry();
    expect(generalPool(registry, 'identity').filter((id) => id.startsWith('god-'))).toEqual([]);
    expect(generalPool(registry, 'identity', ['god']).filter((id) => id.startsWith('god-'))).toHaveLength(8);
  });

  it('Guozhan with Kingdom Wars is allowed in production', () => {
    expect(checkRoomSetup({ modeId: 'guozhan', contentPackIds: ['kingdomWars'] }, prod)).toEqual({ ok: true });
  });

  it('Guozhan with the Identity pack is allowed in production and in development', () => {
    const setup = { modeId: 'guozhan', contentPackIds: ['identity'] };
    expect(checkRoomSetup(setup, prod)).toEqual({ ok: true });
    expect(checkRoomSetup(setup, dev)).toEqual({ ok: true });
  });

  it('Identity is allowed in production and in development', () => {
    const setup = { modeId: 'identity', contentPackIds: ['identity'] };
    expect(checkRoomSetup(setup, prod)).toEqual({ ok: true });
    expect(checkRoomSetup(setup, dev)).toEqual({ ok: true });
  });

  it('an unknown mode, an unknown pack and an empty pack list are refused with their reasons', () => {
    expect(checkRoomSetup({ modeId: 'nope', contentPackIds: ['kingdomWars'] }, dev)).toEqual({ ok: false, reason: 'unknown_mode' });
    expect(checkRoomSetup({ modeId: 'guozhan', contentPackIds: ['nope'] }, dev)).toEqual({ ok: false, reason: 'unknown_pack' });
    expect(checkRoomSetup({ modeId: 'guozhan', contentPackIds: [] }, dev)).toEqual({ ok: false, reason: 'unknown_pack' });
  });

  it('Identity with the Kingdom Wars pack is pack_not_accepted', () => {
    expect(checkRoomSetup({ modeId: 'identity', contentPackIds: ['kingdomWars'] }, dev)).toEqual({ ok: false, reason: 'pack_not_accepted' });
  });

  it('a pack id listed twice is refused', () => {
    expect(checkRoomSetup({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'kingdomWars'] }, dev)).toEqual({ ok: false, reason: 'unknown_pack' });
  });

  it('deckForPacks maps identity to the identity deck', () => {
    expect(deckForPacks(['identity'])).toBe('identity');
    expect(deckForPacks(['kingdomWars'])).toBe('kingdomWars');
  });

  it('seatLimitsFor gives 2 to guozhanMaxSeats for Guozhan and 4 to identityMaxSeats for Identity', () => {
    const registry = buildContentRegistry();
    expect(seatLimitsFor('guozhan', registry)).toEqual({ min: 2, max: guozhanMaxSeats(registry) });
    expect(seatLimitsFor('identity', registry)).toEqual({ min: 4, max: identityMaxSeats(registry) });
  });

  it('modeById and MODE_REGISTRATIONS list the same ids', () => {
    expect(Object.keys(MODE_REGISTRATIONS).sort()).toEqual(Object.keys(MODES).sort());
  });

  it('every pack names a known deck, and every mode names known packs', () => {
    for (const pack of Object.values(PACKS)) expect(DECK_IDS as readonly string[]).toContain(pack.deckId);
    for (const mode of Object.values(MODE_REGISTRATIONS)) {
      for (const id of mode.packIds) expect(Object.keys(PACKS)).toContain(id);
      expect(Object.keys(PACKS)).toContain(mode.defaultPackId);
      expect(mode.packIds).toContain(mode.defaultPackId);
    }
  });
});

describe('the OKF add-on pack', () => {
  it('is an add-on of the Identity deck, in production too', () => {
    expect(PACKS['okf']).toEqual({ id: 'okf', deckId: 'identity', production: true, addOn: true });
  });

  it('Identity with okf is allowed in development and in production', () => {
    const setup = { modeId: 'identity', contentPackIds: ['identity', 'okf'] };
    expect(checkRoomSetup(setup, dev)).toEqual({ ok: true });
    expect(checkRoomSetup(setup, prod)).toEqual({ ok: true });
  });

  it('okf is refused on Guozhan, with the Kingdom Wars pack, and on its own', () => {
    expect(checkRoomSetup({ modeId: 'guozhan', contentPackIds: ['identity', 'okf'] }, dev)).toEqual({ ok: false, reason: 'pack_not_accepted' });
    expect(checkRoomSetup({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'okf'] }, dev)).toEqual({ ok: false, reason: 'pack_not_accepted' });
    expect(checkRoomSetup({ modeId: 'identity', contentPackIds: ['kingdomWars', 'okf'] }, dev)).toEqual({ ok: false, reason: 'pack_not_accepted' });
    expect(checkRoomSetup({ modeId: 'identity', contentPackIds: ['okf'] }, dev)).toEqual({ ok: false, reason: 'pack_not_accepted' });
  });

  it('deckForPacks skips add-ons and throws when only add-ons are given', () => {
    expect(deckForPacks(['okf', 'identity'])).toBe('identity');
    expect(() => deckForPacks(['okf'])).toThrow(/base content pack/);
  });

  it('addOnPackIdsOf keeps the add-ons, in order', () => {
    expect(addOnPackIdsOf(['identity', 'okf'])).toEqual(['okf']);
    expect(addOnPackIdsOf(['identity'])).toEqual([]);
  });

  it('seatLimitsFor grows with okf when tagged Generals add to a short pool', () => {
    const real = buildContentRegistry();
    const plain = generalPool(real, 'identity').filter((id) => !real.generals.get(id)!.skills.some((sk) => sk.lord)).slice(0, 20);
    const generals = new Map(plain.map((id) => [id, real.generals.get(id)!] as const));
    for (let i = 0; i < 12; i++) generals.set(`okf-test-${i}`, { id: `okf-test-${i}`, kingdom: 'Wei', maxHp: 3, skills: [], pack: 'okf' });
    const registry = { cards: real.cards, generals };
    expect(seatLimitsFor('identity', registry)).toEqual({ min: 4, max: 7 });
    expect(seatLimitsFor('identity', registry, ['identity', 'okf'])).toEqual({ min: 4, max: 8 });
  });

  it('Landlord is a 3 seat Single General mode that takes the Identity and OKF packs, never God, in production too', () => {
    expect(modeStyleOf('landlord')).toBe('single');
    expect(seatLimitsFor('landlord', buildContentRegistry())).toEqual({ min: 3, max: 3 });
    expect(checkRoomSetup({ modeId: 'landlord', contentPackIds: ['identity', 'god'] }, dev)).toEqual({ ok: false, reason: 'pack_not_accepted' });
    expect(checkRoomSetup({ modeId: 'landlord', contentPackIds: ['identity', 'okf'] }, dev)).toEqual({ ok: true });
    expect(checkRoomSetup({ modeId: 'landlord', contentPackIds: ['identity', 'okf'] }, prod)).toEqual({ ok: true });
  });

  it('Hulao Gate is a 4 seat Single General mode that takes the Identity and OKF packs, never God, in production too', () => {
    expect(MODE_REGISTRATIONS['hulao-gate'].mode.id).toBe('hulao-gate');
    expect(MODE_REGISTRATIONS['hulao-gate'].defaultPackId).toBe('identity');
    expect(modeStyleOf('hulao-gate')).toBe('single');
    expect(seatLimitsFor('hulao-gate', buildContentRegistry())).toEqual({ min: 4, max: 4 });
    expect(checkRoomSetup({ modeId: 'hulao-gate', contentPackIds: ['identity', 'god'] }, dev)).toEqual({ ok: false, reason: 'pack_not_accepted' });
    expect(checkRoomSetup({ modeId: 'hulao-gate', contentPackIds: ['kingdomWars'] }, dev)).toEqual({ ok: false, reason: 'pack_not_accepted' });
    expect(checkRoomSetup({ modeId: 'hulao-gate', contentPackIds: ['identity', 'okf'] }, dev)).toEqual({ ok: true });
    expect(checkRoomSetup({ modeId: 'hulao-gate', contentPackIds: ['identity', 'okf'] }, prod)).toEqual({ ok: true });
  });

  describe('mode sides', () => {
    it('Hulao Gate declares its sides and turns them into rules', () => {
      expect(sidesOf('hulao-gate')!.list).toEqual([{ id: 'lubu', count: 1 }, { id: 'ally', count: 3 }]);
      expect(sidesOf('hulao-gate')!.rules({ lubu: ['seat-3'], ally: ['seat-0', 'seat-1', 'seat-2'] })).toEqual({ lubuSeatId: 'seat-3' });
    });

    const LANDLORD = [{ id: 'landlord', count: 1 }, { id: 'peasant', count: 2 }];

    it('Landlord declares its sides and turns them into rules', () => {
      expect(sidesOf('landlord')!.list).toEqual(LANDLORD);
      expect(sidesOf('landlord')!.rules({ landlord: ['seat-2'], peasant: ['seat-0', 'seat-1'] })).toEqual({ landlordSeatId: 'seat-2' });
    });

    it('Identity, Guozhan and unknown modes have no sides', () => {
      expect(sidesOf('identity')).toBeUndefined();
      expect(sidesOf('guozhan')).toBeUndefined();
      expect(sidesOf('nope')).toBeUndefined();
    });

    it('the counts of every mode with sides sum to its seats', () => {
      const registry = buildContentRegistry();
      for (const reg of Object.values(MODE_REGISTRATIONS).filter((r) => r.sides)) {
        expect(reg.sides!.list.reduce((n, s) => n + s.count, 0)).toBe(reg.minSeats);
        expect(reg.minSeats).toBe(reg.maxSeats(registry));
      }
    });
  });

  it('only Landlord and Hulao Gate are kept out of the Library, by their inLibrary flag', () => {
    const hidden = Object.values(MODE_REGISTRATIONS).filter((m) => m.inLibrary === false).map((m) => m.id);
    expect(hidden).toEqual(['landlord', 'hulao-gate']);
  });
});
