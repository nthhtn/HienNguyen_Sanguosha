import { LUBU_GENERAL_ID, MODE_REGISTRATIONS, PACKS, buildContentRegistry, seatLimitsFor } from 'content';
import { createRng } from 'engine';
import { LineUp, defaultLineUp, fillLineUp, normalizeLineUp } from './line-up';
import { startLineUp } from './start-line-up';

const registry = buildContentRegistry();
const nameOf = (i: number) => `Player ${i}`;

// A complete line-up of `count` seats, its roles turned by `turn` so every seat gets to hold several of them.
function lineUpOf(modeId: string, count: number, seed: number, addOnPackIds: string[] = []): LineUp {
  const empty = Array.from({ length: count }, () => ({ main: null, deputy: null }));
  const base = normalizeLineUp({ ...defaultLineUp(modeId, registry), addOnPackIds, seats: empty }, registry);
  const roles = base.seats.map((s) => s.role);
  const turned = { ...base, seats: base.seats.map((s, i) => (s.role ? { ...s, role: roles[(i + seed) % count] } : s)) };
  return fillLineUp(normalizeLineUp(turned, registry), registry, createRng(seed));
}

describe('starting a test game line-up', () => {
  for (const modeId of Object.keys(MODE_REGISTRATIONS)) {
    const { min, max } = seatLimitsFor(modeId, registry);
    for (let count = min; count <= max; count++) {
      it(`${modeId} with ${count} seats seats exactly the line-up`, () => {
        for (let seed = 1; seed <= 3; seed++) {
          const addOns = MODE_REGISTRATIONS[modeId].packIds.filter((id) => PACKS[id].addOn === true);
          const lineUp = lineUpOf(modeId, count, seed, addOns);
          const state = startLineUp(lineUp, registry, seed, nameOf);
          expect(state.generalSelection).toBeNull();
          expect(state.phase).not.toBe('GeneralSelection');
          state.seats.forEach((seat, i) => {
            const wanted = lineUp.seats[i];
            expect(seat.role).toBe(wanted.role);
            expect(seat.generals?.main.generalDefinitionId).toBe(seat.role === 'lubu' ? LUBU_GENERAL_ID : wanted.main);
            expect(seat.generals?.deputy?.generalDefinitionId ?? null).toBe(wanted.deputy);
          });
          expect(state.players.map((p) => p.kind)).toEqual(state.seats.map((_, i) => (i === 0 ? 'human' : 'bot')));
          expect(state.players.map((p) => p.name)).toEqual(state.seats.map((_, i) => nameOf(i)));
          const seated = lineUp.seats.flatMap((s) => [s.main, s.deputy]);
          expect((state.spareGenerals ?? []).filter((id) => seated.includes(id))).toEqual([]);
        }
      });
    }
  }

  it('gives the Lord the big-table HP bonus, as a normal game does', () => {
    const lineUp = lineUpOf('identity', 5, 1);
    const lord = startLineUp(lineUp, registry, 1, nameOf).seats.find((s) => s.role === 'lord')!;
    expect(lord.maxCombinedHp).toBe(registry.generals.get(lord.generals!.main.generalDefinitionId)!.maxHp + 1);
  });

  it('never deals Zuo Ci a Form that is seated', () => {
    const base = defaultLineUp('identity', registry);
    const lineUp = normalizeLineUp({ ...base, seats: base.seats.map((s, i) => (i === 0 ? { ...s, main: 'zuo-ci' } : s)) }, registry);
    expect(lineUp.seats[0].main).toBe('zuo-ci');
    for (let seed = 0; seed < 25; seed++) {
      const state = startLineUp(lineUp, registry, seed, nameOf);
      const held = state.seats[0].forms!.held;
      expect(held.length).toBeGreaterThan(0);
      const seated = state.seats.map((s) => s.generals!.main.generalDefinitionId);
      expect(held.filter((id) => seated.includes(id))).toEqual([]);
    }
  });

  it('deals the Strategic Advantage cards when their pack is ticked, as Setup does', () => {
    const plain = defaultLineUp('guozhan', registry);
    const ticked = normalizeLineUp({ ...plain, addOnPackIds: ['strategicAdvantage'] }, registry);
    expect(ticked.addOnPackIds).toEqual(['strategicAdvantage']);
    const cards = (lineUp: LineUp) => startLineUp(lineUp, registry, 1, nameOf).zones.reduce((n, z) => n + z.cards.length, 0);
    expect(cards(ticked)).toBeGreaterThan(cards(plain));
  });

  it('fills blanks at random and repeats for the same seed', () => {
    const lineUp = defaultLineUp('guozhan', registry);
    const generals = (seed: number) => startLineUp(lineUp, registry, seed, nameOf).seats.map((s) => s.generals!.main.generalDefinitionId);
    expect(generals(1)).toEqual(generals(1));
    expect(generals(1)).not.toEqual(generals(2));
  });
});
