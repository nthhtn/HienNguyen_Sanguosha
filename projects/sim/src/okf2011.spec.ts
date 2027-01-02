import { createGame } from 'engine';
import type { GameState } from 'engine';
import { OKF_GENERAL_IDS, buildContentRegistry, identityMode, identityPool } from 'content';
import { runGame } from './runGame';
import { checkInvariants } from './invariants';
import { firedSkills } from './forcedPairing';
import { describeSkillPass, logged } from './identitySkillPass';
import type { WantedGeneral } from './identitySkillPass';

const registry = buildContentRegistry();
const ctx = { registry, mode: identityMode };
const rules = { addOnPackIds: ['okf'], deck: 'identity', judgmentNotice: true, logPasses: true };
const seatIds = (n: number) => Array.from({ length: n }, (_, i) => `seat-${i}`);

const playedWineAsSha = (state: GameState, seat: { id: string }): boolean =>
  state.log.some((e) => e.kind === 'CardPlayedEvent' && e.seatId === seat.id && e.card.as === 'sha' && e.card.physical.some((c) => c.definitionId === 'wine'));

const GENERALS: WantedGeneral[] = [
  { name: 'Cao Zhi', id: 'cao-zhi', does: 'fires Fallen Bloom', wanted: ['fallen-bloom'] },
  { name: 'Zhang Chunhua', id: 'zhang-chunhua', does: 'turns her damage into HP loss and draws with Mourning', wanted: [{ name: 'unfeeling', seen: (state) => logged(state, 'HpLostEvent', 'unfeeling') }, 'mourning'] },
  { name: 'Fa Zheng', id: 'fa-zheng', does: 'collects on Grudge and uses Dazzle', wanted: ['grudge', 'dazzle'] },
  { name: 'Ma Su', id: 'ma-su', does: 'takes hearts with Winning Hearts and makes his killer discard with Bottomless Tears', wanted: ['winning-hearts', 'bottomless-tears'] },
  { name: 'Xu Shu', id: 'xu-shu', does: 'has Tools cancelled with Speechless and recommends a seat', wanted: ['speechless', 'recommendation'] },
  { name: 'Ling Tong', id: 'ling-tong', does: 'fires Whirlwind when he loses equipment', wanted: ['whirlwind'] },
  { name: 'Xu Sheng', id: 'xu-sheng', does: 'fires Broken Arms', wanted: ['broken-arms'] },
  { name: 'Wu Guotai', id: 'wu-guotai', does: 'uses Exposure and Amend', wanted: ['exposure', 'amend'] },
  { name: 'Chen Gong', id: 'chen-gong', does: 'uses Brilliant Scheme and fires Delayed Wisdom', wanted: ['brilliant-scheme', { name: 'delayed-wisdom', seen: (state) => logged(state, 'AbilityUsedEvent', 'delayed-wisdom') }] },
  { name: 'Gao Shun', id: 'gao-shun', does: 'competes with Ambush and plays Wine as a Sha', wanted: ['ambush', { name: 'wine-as-sha', seen: playedWineAsSha }] },
];

// Where this file's rare skills fire close together; the other OKF specs start at other seeds.
const FIRST_SEED = 84;

describe('simulated Identity games with the OKF 2011 Generals', () => {
  it('the pool grows by the OKF Generals only when the pack is on', () => {
    expect(identityPool(registry)).toHaveLength(57);
    expect(identityPool(registry, ['okf'])).toHaveLength(57 + OKF_GENERAL_IDS.length);
    for (const id of OKF_GENERAL_IDS) expect(identityPool(registry, ['okf'])).toContain(id);
  });

  describeSkillPass(ctx, 'okf', GENERALS, { firstSeed: FIRST_SEED });

  it('random bots: Yu Jin, once chosen, has black Sha stopped by Heavy Resolve, with no invariant broken', () => {
    const failures: string[] = [];
    let heavy = false;
    for (let seed = 1; seed <= 150 && !heavy; seed++) {
      const initial = createGame(identityMode, registry, seatIds(8), seed, rules);
      const { finalState } = runGame(initial, ctx, seed * 17 + 5, 6000, 'random');
      const violations = checkInvariants(finalState, registry);
      if (violations.length > 0) failures.push(`seed ${seed}: ${violations.join('; ')}`);
      for (const seat of finalState.seats) {
        if (seat.generals?.main.generalDefinitionId === 'yu-jin' && firedSkills(finalState, seat.id).has('heavy-resolve')) heavy = true;
      }
    }
    expect(failures).toEqual([]);
    expect(heavy).toBe(true);
  }, 600000);

  it('without the pack no game ever deals an OKF General', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const state = createGame(identityMode, registry, seatIds(8), seed);
      for (const id of OKF_GENERAL_IDS) expect(Object.values(state.generalSelection!.candidates).flat()).not.toContain(id);
    }
  });
});
