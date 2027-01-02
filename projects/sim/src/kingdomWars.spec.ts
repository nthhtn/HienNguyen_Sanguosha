import { createHash } from 'crypto';
import { createGame, createRng, getActiveSeatId, getLegalActions, printedGeneralId, redactEventsForSeat, redactStateForSeat, resolve } from 'engine';
import type { Action } from 'engine';
import { pickRandomAction } from 'bots';
import type { ContentRegistry, GameState } from 'engine';
import { answersNeededAgainst, buildContentRegistry, guozhanMode, seatDistance } from 'content';
import { runGame } from './runGame';
import { findStepLeaks, secretGeneralIds, secretSkillIds } from './leaks';
import { checkCardPlacement, checkInvariants, checkRestingState } from './invariants';
import { firedSkills, partnerOf, withChosenPair, withForcedPairing, withShownGeneral } from './forcedPairing';

const NEW_CARDS = ['wuxie-guo', 'amass', 'ascertain', 'ally-far-attack-near', 'wu-six-swords', 'trident-glaive'];

describe('simulation: Kingdom Wars deck games with bots', () => {
  it('plays seeded games to a result with no engine error and no leak', () => {
    const registry = buildContentRegistry();
    const failures: string[] = [];
    const seen = new Set<string>();
    let vanillaGames = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const numSeats = [2, 4, 5, 6][seed % 4];
      const seatIds = Array.from({ length: numSeats }, (_, i) => `seat-${i}`);
      const initial = createGame(guozhanMode, registry, seatIds, seed * 31 + 7, { deck: 'kingdomWars' });
      const seated = (state: GameState) => [
        ...Object.values(state.generalSelection?.candidates ?? {}).flat(),
        ...state.seats.flatMap((seat) => (seat.generals ? [seat.generals.main.generalDefinitionId, seat.generals.deputy!.generalDefinitionId] : [])),
      ];
      const seatedIds = seated(initial);
      for (const id of seatedIds) if (!id.startsWith('kingdomWars:')) failures.push(`seed ${seed}: seated ${id} is not a kingdomWars: General`);
      if (seatedIds.some((id) => registry.generals.get(id)?.skills.length === 0)) vanillaGames++;
      let prev: GameState = initial;
      const record = (next: GameState) => {
        for (const e of next.log.slice(prev.log.length)) seen.add(JSON.stringify(e));
        for (const id of seated(next)) if (!id.startsWith('kingdomWars:') && failures.length < 30) failures.push(`seed ${seed}: seated ${id} is not a kingdomWars: General`);
        if (failures.length < 30) for (const leak of findStepLeaks(prev, next, registry)) failures.push(`seed ${seed}: ${leak}`);
        prev = next;
      };
      try {
        const kind = seed % 2 ? 'rule-based' : 'random';
        const result = runGame(initial, { registry, mode: guozhanMode }, seed, 20000, kind, record);
        if (!result.finalState.result) failures.push(`seed ${seed}: no result in 20000 actions`);
      } catch (e) {
        failures.push(`seed ${seed}: engine error ${(e as Error).message}`);
      }
    }
    expect(failures).toEqual([]);
    // The run only means something if the new cards actually came up.
    const text = [...seen].join('\n');
    expect(NEW_CARDS.filter((id) => !text.includes(id))).toEqual([]);
    // Since slice 4 every Kingdom Wars General has a ready skill, so none plays vanilla (the engine's fallback for a General with none).
    expect(vanillaGames).toBe(0);
  }, 300_000);

  it('seats no kingdomWars: General in a seeded Identity game', () => {
    const registry = buildContentRegistry();
    for (const seed of [1, 2, 3]) {
      const state = createGame(guozhanMode, registry, ['seat-0', 'seat-1', 'seat-2', 'seat-3'], seed, { deck: 'identity' });
      const ids = Object.values(state.generalSelection?.candidates ?? {}).flat();
      expect(ids.length).toBeGreaterThan(0);
      expect(ids.filter((id) => id.startsWith('kingdomWars:'))).toEqual([]);
    }
  });

  // The 14 Generals whose skills slice 2 turned into variants, each seated as Main with a same-kingdom partner.
  const VARIANT_GENERALS = ['liu-bei', 'sun-quan', 'xun-yu', 'zhu-rong', 'huang-yueying', 'sun-shangxiang', 'diao-chan', 'zhuge-liang', 'lu-xun', 'jia-xu', 'guo-jia', 'zhang-zhao-and-zhang-hong', 'zhen-ji', 'cai-wenji'];

  it('plays each variant General as Main to a result, with no engine error, no leak and no broken invariant', () => {
    const registry = buildContentRegistry();
    const ctx = { registry, mode: guozhanMode };
    const pool = [...registry.generals.keys()].filter((id) => id.startsWith('kingdomWars:') && !registry.generals.get(id)?.soldier);
    const failures: string[] = [];
    const rows: string[] = [];
    for (const name of VARIANT_GENERALS) {
      const generalId = `kingdomWars:${name}`;
      const skillIds = (registry.generals.get(generalId)?.skills ?? []).map((s) => s.id);
      const games: Record<string, number> = Object.fromEntries(skillIds.map((id) => [id, 0]));
      // Identity run keeps the suite fast; SIM_VERBOSE=1 prints the usage table and raises the seeds so every variant is seen firing.
      const SEEDS = process.env['SIM_VERBOSE'] ? 12 : 4;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const base = createGame(guozhanMode, registry, ['seat-0', 'seat-1', 'seat-2', 'seat-3', 'seat-4'], seed * 17 + 3, { deck: 'kingdomWars' });
        const initial = withForcedPairing(base, 'seat-0', [generalId, partnerOf(generalId, registry, pool)]);
        let prev: GameState = initial;
        const record = (next: GameState) => {
          if (failures.length < 30) for (const leak of findStepLeaks(prev, next, registry)) failures.push(`${name} seed ${seed}: ${leak}`);
          prev = next;
        };
        try {
          const { finalState } = runGame(initial, ctx, seed * 13 + 5, 20000, seed % 2 ? 'rule-based' : 'random', record);
          if (!finalState.result) failures.push(`${name} seed ${seed}: no result`);
          const violations = checkInvariants(finalState, registry);
          if (violations.length > 0) failures.push(`${name} seed ${seed}: ${violations.join('; ')}`);
          const fired = firedSkills(finalState, 'seat-0');
          for (const id of skillIds) if (fired.has(id)) games[id]++;
        } catch (e) {
          failures.push(`${name} seed ${seed}: engine error ${(e as Error).message}`);
        }
      }
      rows.push(`${name} (${SEEDS} games): ${skillIds.map((id) => `${id}=${games[id]}`).join(', ')}`);
    }
    if (process.env['SIM_VERBOSE']) process.stdout.write(`\nvariant skill usage:\n${rows.join('\n')}\n`);
    expect(failures).toEqual([]);
  }, 900_000);

  // The 9 Generals slice 3 adds, each seated as Main with a same-kingdom partner.
  const NEW_GENERALS = ['gan-fu-ren', 'yue-jin', 'ding-feng', 'pan-feng', 'tian-feng', 'kong-rong', 'ma-teng', 'ji-ling', 'zou-shi'];

  // Skills the bots never reach (or cannot reach within MAX_SEEDS games). Exact: if the bots start using one, the spec says to drop it here.
  // Impetus for Conflicts hides a General, which no bot policy is built to choose; the scripted spec below covers it.
  // Close Combat and Horsemanship are passive modifiers: they leave no log trace, so firedSkills cannot see them; their own specs cover them.
  const EXEMPT: Record<string, string[]> = {
    'ding-feng': ['kingdomWars:close-combat'],
    'ma-teng': ['kingdomWars:horsemanship'],
  };
  const MAX_SEEDS = 30;

  it('plays each new General as Main to a result, with no engine error, no leak and no broken invariant, and its skills fire', () => {
    const registry = buildContentRegistry();
    const ctx = { registry, mode: guozhanMode };
    const pool = [...registry.generals.keys()].filter((id) => id.startsWith('kingdomWars:') && !registry.generals.get(id)?.soldier);
    const failures: string[] = [];
    const neverFired: Record<string, string[]> = {};
    const rows: string[] = [];
    for (const name of NEW_GENERALS) {
      const generalId = `kingdomWars:${name}`;
      expect(registry.generals.get(generalId)).toBeDefined();
      const skillIds = registry.generals.get(generalId)!.skills.map((x) => x.id);
      const fired = new Set<string>();
      let games = 0;
      // At least 4 games; more (up to MAX_SEEDS) until every reachable skill has fired.
      for (let seed = 1; seed <= MAX_SEEDS && (seed <= 4 || skillIds.some((id) => !fired.has(id) && !(EXEMPT[name] ?? []).includes(id))); seed++) {
        games++;
        const base = createGame(guozhanMode, registry, ['seat-0', 'seat-1', 'seat-2', 'seat-3', 'seat-4'], seed * 17 + 3, { deck: 'kingdomWars' });
        const initial = withForcedPairing(base, 'seat-0', [generalId, partnerOf(generalId, registry, pool)]);
        let prev: GameState = initial;
        const record = (next: GameState) => {
          for (const leak of findStepLeaks(prev, next, registry)) failures.push(`${name} seed ${seed}: ${leak}`);
          prev = next;
        };
        try {
          const { finalState } = runGame(initial, ctx, seed * 13 + 5, 20000, seed % 2 ? 'rule-based' : 'random', record);
          if (!finalState.result) failures.push(`${name} seed ${seed}: no result`);
          const violations = checkInvariants(finalState, registry);
          if (violations.length > 0) failures.push(`${name} seed ${seed}: ${violations.join('; ')}`);
          firedSkills(finalState, 'seat-0').forEach((id) => fired.add(id));
        } catch (e) {
          failures.push(`${name} seed ${seed}: engine error ${(e as Error).message}`);
        }
      }
      neverFired[name] = skillIds.filter((id) => !fired.has(id));
      rows.push(`${name} (${games} games): fired ${skillIds.filter((id) => fired.has(id)).join(', ') || '-'}; never ${neverFired[name].join(', ') || '-'}`);
    }
    if (process.env['SIM_VERBOSE']) process.stdout.write(`\nnew General skill usage:\n${rows.join('\n')}\n`);
    expect(failures).toEqual([]);
    // Exact: the skills that never fired are exactly the exempt ones.
    expect(Object.fromEntries(Object.entries(neverFired).filter(([, ids]) => ids.length > 0))).toEqual(EXEMPT);
  }, 1_800_000);

  // A formation skill's call alone does not count as the skill at work: these three have their own proof below.
  const SOARING_BIRDS = 'kingdomWars:soaring-birds';
  const CRANE_WING = 'kingdomWars:crane-wing';
  const HEAVENS_COVER = 'kingdomWars:heavens-cover';

  // The Formation pack's Generals, each in every slot its skills need, until each skill of that slot has fired.
  // `shown`: face up from the start in the rule-based games. Crane Wing never asks to reveal him, and few players are still
  // hidden to be called by the time bots show him themselves.
  // `firstSeed`: where the seeds start, near the first game in which a rare skill fires, which only saves time.
  // `outcomes`: what else one of its abilities must have logged, for a skill that does more than one thing.
  // `ally`: two Generals of the same Kingdom for seat-2, shown with him, so that the two can besiege the player between them.
  interface PackSeat { name: string; slot: 'main' | 'deputy'; partner: string; skills: string[]; outcomes?: string[]; shown?: true; firstSeed?: number; ally?: [string, string] }
  const FORMATION_SEATS: PackSeat[] = [
    { name: 'deng-ai', slot: 'main', partner: 'yue-jin', skills: ['military-farm', 'kingdomWars:swift-raid'] },
    { name: 'deng-ai', slot: 'deputy', partner: 'yue-jin', skills: ['military-farm', 'kingdomWars:grain-supply'] },
    { name: 'deng-ai', slot: 'deputy', partner: 'zhen-ji', skills: ['kingdomWars:grain-supply', 'kingdomWars:goddess-luo'] },
    { name: 'cao-hong', slot: 'main', partner: 'cao-ren', skills: ['kingdomWars:guardian-aid', CRANE_WING], shown: true },
    { name: 'cao-hong', slot: 'deputy', partner: 'yue-jin', skills: ['kingdomWars:guardian-aid', CRANE_WING], shown: true },
    { name: 'jiang-wei', slot: 'main', partner: 'zhao-yun', skills: ['instigate', HEAVENS_COVER], firstSeed: 9 },
    { name: 'jiang-wei', slot: 'deputy', partner: 'zhao-yun', skills: ['instigate', 'kingdomWars:inherited-will'] },
    { name: 'jiang-wei', slot: 'deputy', partner: 'zhuge-liang', skills: ['instigate', 'astrology', 'kingdomWars:inherited-will'], firstSeed: 19 },
    { name: 'jiang-wan-and-fei-yi', slot: 'main', partner: 'zhao-yun', skills: ['kingdomWars:quiet-growth', 'kingdomWars:keep-the-realm'] },
    { name: 'jiang-wan-and-fei-yi', slot: 'deputy', partner: 'liu-shan', skills: ['kingdomWars:quiet-growth', 'kingdomWars:keep-the-realm', 'decentralization'] },
    { name: 'jiang-qin', slot: 'main', partner: 'zhou-tai', skills: ['kingdomWars:noble-candour', SOARING_BIRDS] },
    { name: 'jiang-qin', slot: 'deputy', partner: 'lu-meng', skills: ['kingdomWars:noble-candour', SOARING_BIRDS] },
    { name: 'xu-sheng', slot: 'main', partner: 'ding-feng', skills: ['kingdomWars:decoy-walls', 'kingdomWars:swift-and-deadly'] },
    { name: 'xu-sheng', slot: 'deputy', partner: 'da-qiao', skills: ['kingdomWars:decoy-walls', 'displace'] },
    { name: 'yu-ji', slot: 'main', partner: 'zhang-jiao', skills: ['kingdomWars:thousand-illusions'], outcomes: ['stored-illusion', 'cancelled'] },
    { name: 'yu-ji', slot: 'deputy', partner: 'jia-xu', skills: ['kingdomWars:thousand-illusions', 'kingdomWars:behind-the-curtain'], outcomes: ['stored-illusion', 'cancelled'] },
    { name: 'empress-he', slot: 'main', partner: 'lu-bu', skills: ['kingdomWars:poisoned-wine', 'kingdomWars:palace-revolt'] },
    { name: 'empress-he', slot: 'deputy', partner: 'yu-ji', skills: ['kingdomWars:poisoned-wine', 'kingdomWars:palace-revolt', 'kingdomWars:thousand-illusions'] },
  ];

  // An outcome of these games' own, not an ability's: seat-0 took cards from the top of the draw pile.
  const TOOK_FROM_PILE = 'took-from-pile';
  // The Momentum pack's Generals, in the same way.
  const MOMENTUM_SEATS: PackSeat[] = [
    { name: 'li-dian', slot: 'main', partner: 'yue-jin', skills: ['kingdomWars:quiet-respect', 'kingdomWars:forget-grudges'], outcomes: [TOOK_FROM_PILE] },
    { name: 'li-dian', slot: 'deputy', partner: 'zhang-liao', skills: ['kingdomWars:quiet-respect', 'kingdomWars:forget-grudges', 'raid'], outcomes: [TOOK_FROM_PILE] },
    { name: 'zang-ba', slot: 'main', partner: 'zhang-liao', skills: ['kingdomWars:bar-the-river', 'raid'], outcomes: ['hand-limit-lowered', 'drew'] },
    { name: 'zang-ba', slot: 'deputy', partner: 'yue-jin', skills: ['kingdomWars:bar-the-river', 'kingdomWars:dauntless'], outcomes: ['hand-limit-lowered', 'drew'] },
    { name: 'chen-wu-and-dong-xi', slot: 'main', partner: 'ding-feng', skills: ['kingdomWars:shared-shackles', 'kingdomWars:fight-to-the-death', 'kingdomWars:swift-and-deadly'] },
    { name: 'chen-wu-and-dong-xi', slot: 'deputy', partner: 'zhou-tai', skills: ['kingdomWars:shared-shackles', 'kingdomWars:fight-to-the-death'] },
    { name: 'dong-zhuo', slot: 'main', partner: 'zhang-jiao', skills: ['kingdomWars:extortion', 'kingdomWars:brutality', 'kingdomWars:collapse'], outcomes: ['collapsed', 'collapsed-max'] },
    { name: 'dong-zhuo', slot: 'deputy', partner: 'lu-bu', skills: ['kingdomWars:extortion'] },
    { name: 'zhang-ren', slot: 'main', partner: 'yu-ji', skills: ['kingdomWars:pierce-the-heart', 'kingdomWars:arrowhead'], outcomes: ['must-discard-equipment'], ally: ['ma-teng', 'tian-feng'], shown: true },
    { name: 'zhang-ren', slot: 'deputy', partner: 'lu-bu', skills: ['kingdomWars:pierce-the-heart', 'kingdomWars:arrowhead'], outcomes: ['must-discard-equipment'], ally: ['ma-teng', 'tian-feng'], shown: true },
    { name: 'sun-ce', slot: 'main', partner: 'taishi-ci', skills: ['kingdomWars:passion', 'kingdomWars:eagles-flight', 'heavens-justice'] },
    { name: 'sun-ce', slot: 'deputy', partner: 'taishi-ci', skills: ['kingdomWars:passion', 'kingdomWars:eagles-flight', 'kingdomWars:fallen-soul', 'brave-gesture', 'brave-spirit'] },
    // Beside Ma Chao others are 2 closer, so someone is always near enough.
    { name: 'ma-dai', slot: 'main', partner: 'ma-chao', skills: ['kingdomWars:sneak-attack', 'iron-cavalry'], outcomes: ['red-barred', 'black-barred'] },
    { name: 'ma-dai', slot: 'deputy', partner: 'zhao-yun', skills: ['kingdomWars:sneak-attack'], outcomes: ['red-barred', 'black-barred'] },
    { name: 'mi-fu-ren', slot: 'main', partner: 'gan-fu-ren', skills: ['kingdomWars:gentlewoman', 'kingdomWars:save-the-heir', 'kingdomWars:bold-resolve'], outcomes: ['took-back'] },
    { name: 'mi-fu-ren', slot: 'deputy', partner: 'zhao-yun', skills: ['kingdomWars:gentlewoman', 'kingdomWars:save-the-heir', 'kingdomWars:bold-resolve'], outcomes: ['took-back'] },
  ];
  const PACK_SEATS = [...FORMATION_SEATS.map((seat) => ({ ...seat, pack: 'formation' })), ...MOMENTUM_SEATS.map((seat) => ({ ...seat, pack: 'momentum' }))];

  // The registry with the skill `id` taken off every General.
  const withoutSkill = (registry: ContentRegistry, id: string): ContentRegistry => ({
    ...registry, generals: new Map([...registry.generals].map(([key, g]) => [key, { ...g, skills: g.skills.filter((s) => s.id !== id) }])),
  });
  // Whether a Sha is asking for 2 Shan that would ask for 1 without Soaring Birds. (Only one seat of these games has it.)
  const askedByBirds = (state: GameState, registry: ContentRegistry, plain: ContentRegistry): boolean => {
    const window = state.pendingResponse;
    const step = window?.onAnswer?.[0];
    if (!window || step?.kind !== 'CardStepEffect' || step.step !== 'sha-shan' || step.data?.['needed'] !== 2) return false;
    const needed = (r: ContentRegistry) => answersNeededAgainst(state, step.userSeatId, r, window.respondingSeatId);
    return needed(registry) === 2 && needed(plain) === 1;
  };
  // Whether a player is farther from another one than without Crane Wing. (Only one seat of these games has it.)
  const fartherByWing = (state: GameState, registry: ContentRegistry, plain: ContentRegistry): boolean => {
    const living = state.seats.filter((s) => !s.eliminated).map((s) => s.id);
    return living.some((from) => living.some((to) => from !== to && seatDistance(state, from, to, registry) > seatDistance(state, from, to, plain)));
  };
  // Whether seat-0 has used a card as Wuxie by Heaven's Cover.
  const coveredByHeaven = (state: GameState): boolean => state.log.some((e) => e.kind === 'CardPlayedEvent' && e.seatId === 'seat-0' && e.card.as === 'wuxie' && e.card.via?.abilityId === HEAVENS_COVER);

  it.each(PACK_SEATS)('plays $name as $slot General beside $partner, with the $pack pack, until its skills have fired', ({ pack, name, slot, partner, skills, outcomes = [], shown, firstSeed = 1, ally }) => {
    const wanted = [...skills, ...outcomes];
    const registry = buildContentRegistry();
    const [noBirds, noWing] = [withoutSkill(registry, SOARING_BIRDS), withoutSkill(registry, CRANE_WING)];
    const ctx = { registry, mode: guozhanMode };
    const own = `kingdomWars:${name}`;
    const other = `kingdomWars:${partner}`;
    const pair: [string, string] = slot === 'main' ? [own, other] : [other, own];
    const failures: string[] = [];
    const fired = new Set<string>();
    for (let seed = firstSeed; seed < firstSeed + MAX_SEEDS && (seed < firstSeed + 2 || wanted.some((id) => !fired.has(id))); seed++) {
      const base = createGame(guozhanMode, registry, ['seat-0', 'seat-1', 'seat-2', 'seat-3', 'seat-4'], seed * 17 + 3, { deck: 'kingdomWars', addOnPackIds: [pack] });
      // Who takes which pair, and the slot a shown game turns face up: seat-0, and its ally.
      const dealt: { seatId: string; generals: [string, string]; up: 'main' | 'deputy' }[] = [
        { seatId: 'seat-0', generals: pair, up: slot },
        ...(ally ? [{ seatId: 'seat-2', generals: ally.map((id) => `kingdomWars:${id}`) as [string, string], up: 'main' as const }] : []),
      ];
      const forced = withForcedPairing(base, 'seat-0', pair, Object.fromEntries(dealt.slice(1).map((d) => [d.seatId, d.generals])));
      const chosen = dealt.reduce((state, d) => withChosenPair(state, d.seatId, d.generals, ctx), forced);
      const initial = shown && seed % 2 ? dealt.reduce((state, d) => withShownGeneral(state, d.seatId, d.up, seed, ctx), chosen) : chosen;
      const broken = new Set<string>();
      let prev: GameState = initial;
      const record = (next: GameState) => {
        findStepLeaks(prev, next, registry).forEach((leak) => broken.add(leak));
        checkRestingState(next, registry).forEach((v) => broken.add(v));
        if (skills.includes(SOARING_BIRDS) && askedByBirds(next, registry, noBirds)) fired.add(SOARING_BIRDS);
        if (skills.includes(CRANE_WING) && !fired.has(CRANE_WING) && fartherByWing(next, registry, noWing)) fired.add(CRANE_WING);
        prev = next;
      };
      try {
        const { finalState } = runGame(initial, ctx, seed * 13 + 5, 20000, seed % 2 ? 'rule-based' : 'random', record);
        if (!finalState.result) broken.add('no result');
        checkInvariants(finalState, registry).forEach((v) => broken.add(v));
        firedSkills(finalState, 'seat-0').forEach((id) => ![SOARING_BIRDS, CRANE_WING, HEAVENS_COVER].includes(id) && fired.add(id));
        if (coveredByHeaven(finalState)) fired.add(HEAVENS_COVER);
        for (const e of finalState.log) {
          if (e.kind === 'AbilityUsedEvent' && e.owner.seatId === 'seat-0') fired.add(e.outcome);
          if (e.kind === 'ArrangementMadeEvent' && e.taken && e.seatId === 'seat-0') fired.add(TOOK_FROM_PILE);
        }
      } catch (e) {
        broken.add(`engine error ${(e as Error).message}`);
      }
      for (const problem of broken) failures.push(`seed ${seed}: ${problem}`);
    }
    expect(failures).toEqual([]);
    expect(wanted.filter((id) => !fired.has(id))).toEqual([]);
  }, 600_000);

  // Zhang Liao's skill id (raid) stands inside Deng Ai's (kingdomWars:swift-raid): hiding the first must not cut the second.
  it('names Deng Ai’s Swift Raid whole, and Raid nowhere, to seats that do not see the Zhang Liao who was asked about it', () => {
    const registry = buildContentRegistry();
    const ctx = { registry, mode: guozhanMode };
    const pairs: Record<string, [string, string]> = {
      'seat-0': ['kingdomWars:deng-ai', 'kingdomWars:yue-jin'],
      'seat-1': ['kingdomWars:zhang-liao', 'kingdomWars:cao-ren'],
    };
    const problems = new Set<string>();
    let seen = 0;
    for (let seed = 1; seed <= 40 && seen < 5; seed++) {
      const dealt = createGame(guozhanMode, registry, ['seat-0', 'seat-1', 'seat-2', 'seat-3'], seed * 17 + 3, { deck: 'kingdomWars', addOnPackIds: ['formation'] });
      const taken = Object.values(pairs).flat();
      const candidates = Object.fromEntries(Object.entries(dealt.generalSelection!.candidates).map(([id, ids]) => [id, pairs[id] ?? ids.filter((g) => !taken.includes(g))]));
      let initial: GameState = {
        ...dealt,
        generalSelection: { ...dealt.generalSelection!, candidates },
        ...(dealt.spareGenerals ? { spareGenerals: dealt.spareGenerals.filter((id) => !taken.includes(id)) } : {}),
      };
      for (const [seatId, pair] of Object.entries(pairs)) initial = withChosenPair(initial, seatId, pair, ctx);
      let prev = initial;
      runGame(initial, ctx, seed * 13 + 5, 20000, 'random', (next) => {
        findStepLeaks(prev, next, registry).forEach((leak) => problems.add(leak));
        prev = next;
        const shown = (seatId: string) => next.seats.find((x) => x.id === seatId)!.generals!.main.revealed;
        if (next.result || !shown('seat-0') || shown('seat-1')) return;
        const log = JSON.stringify(next.log);
        if (!log.includes('"raid"') || !log.includes('"kingdomWars:swift-raid"')) return;
        seen++;
        const view = JSON.stringify(redactStateForSeat(next, 'seat-2'));
        if (!view.includes('"kingdomWars:swift-raid"') || view.includes('swift-hidden')) problems.add(`seed ${seed}: Swift Raid is not whole`);
        if (view.includes('"raid"')) problems.add(`seed ${seed}: Raid is named`);
      });
    }
    expect([...problems]).toEqual([]);
    expect(seen).toBeGreaterThan(0);
  }, 120_000);

  // All 8 of a pack at one table, two per Kingdom, with both bots, as Main and as Deputy, without and with the other packs.
  it.each([
    { kind: 'rule-based', slot: 'main', addOnPackIds: ['formation'], seed: 1 },
    { kind: 'random', slot: 'deputy', addOnPackIds: ['formation'], seed: 2 },
    { kind: 'random', slot: 'main', addOnPackIds: ['formation', 'strategicAdvantage'], seed: 3 },
    { kind: 'rule-based', slot: 'deputy', addOnPackIds: ['formation', 'strategicAdvantage'], seed: 4 },
    { kind: 'rule-based', slot: 'main', addOnPackIds: ['momentum'], seed: 1 },
    { kind: 'random', slot: 'deputy', addOnPackIds: ['momentum'], seed: 2 },
    { kind: 'random', slot: 'main', addOnPackIds: ['momentum', 'formation'], seed: 3 },
    { kind: 'rule-based', slot: 'deputy', addOnPackIds: ['momentum', 'formation'], seed: 4 },
    { kind: 'rule-based', slot: 'main', addOnPackIds: ['momentum', 'strategicAdvantage'], seed: 5 },
    { kind: 'random', slot: 'deputy', addOnPackIds: ['momentum', 'strategicAdvantage'], seed: 6 },
    { kind: 'random', slot: 'main', addOnPackIds: ['momentum', 'formation', 'strategicAdvantage'], seed: 7 },
    { kind: 'rule-based', slot: 'deputy', addOnPackIds: ['momentum', 'formation', 'strategicAdvantage'], seed: 8 },
  ] as const)('plays all 8 Generals of the first of packs $addOnPackIds at one table to a result: $kind bots, as $slot General', ({ kind, slot, addOnPackIds, seed }) => {
    const registry = buildContentRegistry();
    const ctx = { registry, mode: guozhanMode };
    const pack = [...registry.generals.values()].filter((g) => g.pack === addOnPackIds[0] && !g.lordOf).map((g) => g.id);
    expect(pack).toHaveLength(8);
    const taken = new Set(pack);
    const pairs = pack.map((id): [string, string] => {
      const partner = [...registry.generals.values()].find((g) => g.id.startsWith('kingdomWars:') && !g.pack && !taken.has(g.id) && g.kingdom === registry.generals.get(id)!.kingdom)!.id;
      taken.add(partner);
      return slot === 'main' ? [id, partner] : [partner, id];
    });
    const seatIds = pack.map((_, i) => `seat-${i}`);
    const dealt = createGame(guozhanMode, registry, seatIds, seed * 31 + 7, { deck: 'kingdomWars', addOnPackIds: [...addOnPackIds] });
    let initial: GameState = {
      ...dealt,
      generalSelection: { ...dealt.generalSelection!, candidates: Object.fromEntries(seatIds.map((id, i) => [id, pairs[i]])) },
      ...(dealt.spareGenerals ? { spareGenerals: dealt.spareGenerals.filter((id) => !taken.has(id)) } : {}),
    };
    seatIds.forEach((id, i) => (initial = withChosenPair(initial, id, pairs[i], ctx)));
    const broken = new Set<string>();
    let prev = initial;
    const { finalState } = runGame(initial, ctx, seed * 13 + 5, 20000, kind, (next) => {
      findStepLeaks(prev, next, registry).forEach((leak) => broken.add(leak));
      checkRestingState(next, registry).forEach((v) => broken.add(v));
      checkCardPlacement(next, registry).forEach((v) => broken.add(v));
      prev = next;
    });
    checkInvariants(finalState, registry).forEach((v) => broken.add(v));
    expect([...broken]).toEqual([]);
    expect(finalState.result).toBeTruthy();
    // A removed General is still named by the Soldier in his place.
    expect(finalState.seats.map((s) => printedGeneralId(s.generals![slot]!))).toEqual(pack);
  }, 120_000);

  // Games without an add-on pack, with the final states they had before the Formation pack's Jiang Wan and Fei Yi (commit
  // c81ecf07). A pack or a new engine moment must not change them. A deliberate change to a base rule or to the bots does: pin anew then.
  const PINNED_GAMES = [
    { deck: 'kingdomWars', seats: 4, seed: 38, botSeed: 1, actions: 127, hash: 'fdaee1e0e455' },
    { deck: 'kingdomWars', seats: 6, seed: 100, botSeed: 3, actions: 545, hash: '3f91886473af' },
    { deck: 'identity', seats: 4, seed: 38, botSeed: 1, actions: 125, hash: '238dfb3d8063' },
  ] as const;

  it.each(PINNED_GAMES)('plays and replays the $deck game of seed $seed to its pinned final state', ({ deck, seats, seed, botSeed, actions: count, hash }) => {
    const registry = buildContentRegistry();
    const ctx = { registry, mode: guozhanMode };
    const hashOf = (s: GameState) => createHash('sha1').update(JSON.stringify(s)).digest('hex').slice(0, 12);
    const initial = createGame(guozhanMode, registry, Array.from({ length: seats }, (_, i) => `seat-${i}`), seed, { deck });
    const actions: Action[] = [];
    const { finalState } = runGame(initial, ctx, botSeed, 20000, 'rule-based', undefined, undefined, ({ action }) => actions.push(action));
    expect([actions.length, hashOf(finalState)]).toEqual([count, hash]);
    // As a stored game does: the first state and the actions, through JSON.
    const stored = JSON.parse(JSON.stringify({ initial, actions })) as { initial: GameState; actions: Action[] };
    expect(hashOf(stored.actions.reduce((s, action) => resolve(s, action, ctx).state, stored.initial))).toBe(hash);
  });

  // The bots never use Zou Shi's skills, so GeneralHiddenEvent never shows in a bot-driven game: script it.
  it('scripted: Femme Fatale then Impetus for Conflicts hide a General with no leak to any viewer', () => {
    const registry = buildContentRegistry();
    const ctx = { registry, mode: guozhanMode };
    const pool = [...registry.generals.keys()].filter((id) => id.startsWith('kingdomWars:') && !registry.generals.get(id)?.soldier);
    const base = createGame(guozhanMode, registry, ['seat-0', 'seat-1', 'seat-2', 'seat-3'], 77, { deck: 'kingdomWars' });
    let state = withForcedPairing(base, 'seat-0', ['kingdomWars:zou-shi', partnerOf('kingdomWars:zou-shi', registry, pool)]);
    // Bots play on until Zou Shi's own Play Phase waits for her.
    let rng = createRng(5);
    let steps = 0;
    const ready = (s: GameState) =>
      !s.generalSelection && s.phase === 'Play' && s.turn.ownerSeatId === 'seat-0' && getActiveSeatId(s) === 'seat-0' && !s.pendingChoice && !s.pendingSelection && !s.pendingResponse;
    while (!ready(state) && !state.result && steps++ < 5000) {
      const picked = pickRandomAction(state, rng, registry);
      rng = picked.rng;
      state = resolve(state, picked.action, ctx).state;
    }
    expect(ready(state)).toBe(true);

    // A fully exposed target holding two Generals with skills, a face-down Zou Shi, and an Equipment card to discard.
    const target = 'seat-1';
    const targetGenerals = { main: 'kingdomWars:zhang-fei', deputy: 'kingdomWars:ma-chao' };
    expect(registry.generals.get(targetGenerals.main)!.skills.length).toBeGreaterThan(0);
    const equipment = { instanceId: 'impetus-c1', definitionId: 'axe', suit: 'spade' as const, rank: 7 };
    state = {
      ...state,
      // The two Generals are now on the table, so they are no longer spares.
      ...(state.spareGenerals ? { spareGenerals: state.spareGenerals.filter((id) => !Object.values(targetGenerals).includes(id)) } : {}),
      seats: state.seats.map((x) => {
        if (!x.generals) return x;
        if (x.id === 'seat-0') return { ...x, generals: { main: { ...x.generals.main, revealed: false }, deputy: { ...x.generals.deputy!, revealed: false } } };
        if (x.id === target) return { ...x, kingdom: 'Shu' as const, generals: { main: { generalDefinitionId: targetGenerals.main, revealed: true }, deputy: { generalDefinitionId: targetGenerals.deputy, revealed: true } } };
        return { ...x, generals: { main: { ...x.generals.main, revealed: true }, deputy: { ...x.generals.deputy!, revealed: true } } };
      }),
      zones: state.zones.map((z) => (z.id === 'seat-0:hand' ? { ...z, cards: [...z.cards, equipment] } : z)),
    };
    expect(secretGeneralIds(state, 'seat-2').has(targetGenerals.main)).toBe(false);

    const failures: string[] = [];
    let prev = state;
    const step = (action: Action) => {
      state = resolve(state, action, ctx).state;
      failures.push(...findStepLeaks(prev, state, registry));
      prev = state;
    };
    const skillAction = (skillId: string) => {
      const a = getLegalActions(state, 'seat-0', registry).find((x) => x.kind === 'UseSkillAction' && x.owner.kind === 'general' && x.owner.skillId === skillId);
      if (!a) throw new Error(`seat-0 is not offered ${skillId}`);
      return a;
    };

    // The random selection chose which slot Zou Shi sits in: she is exposed by her skill, whichever it is.
    const zouSlot = state.seats[0].generals!.main.generalDefinitionId === 'kingdomWars:zou-shi' ? 'main' : 'deputy';
    step(skillAction('kingdomWars:femme-fatale'));
    expect(state.seats[0].generals![zouSlot]!.revealed).toBe(true);
    step(skillAction('kingdomWars:impetus-for-conflicts'));
    step({ kind: 'SelectAction', seatId: 'seat-0', selectionId: state.pendingSelection!.id, ids: ['impetus-c1'] });
    step({ kind: 'SelectAction', seatId: 'seat-0', selectionId: state.pendingSelection!.id, ids: [target] });
    step({ kind: 'ChooseOptionAction', seatId: 'seat-0', choiceId: state.pendingChoice!.id, optionId: 'main' });

    expect(state.log.filter((e) => e.kind === 'GeneralHiddenEvent')).toEqual([{ kind: 'GeneralHiddenEvent', seatId: target, slot: 'main' }]);
    expect(state.seats.find((x) => x.id === target)!.generals!.main.revealed).toBe(false);
    expect(failures).toEqual([]);

    // The hidden-again General is secret to every other viewer: no General id and no skill name in its redacted view or events.
    const hiddenSkills = registry.generals.get(targetGenerals.main)!.skills.map((x) => x.id);
    for (const viewer of ['seat-2', 'seat-3']) {
      expect(secretGeneralIds(state, viewer).has(targetGenerals.main)).toBe(true);
      for (const id of hiddenSkills) expect(secretSkillIds(state, viewer, registry).has(id)).toBe(true);
      const view = redactStateForSeat(state, viewer);
      const text = JSON.stringify([view.seats, redactEventsForSeat(state, state.log, viewer)]);
      expect(text).not.toContain(targetGenerals.main);
      for (const id of hiddenSkills) expect(text).not.toMatch(new RegExp(`(?<![a-z0-9-])${id}(?![a-z0-9-])`));
      expect(view.seats.find((x) => x.id === target)!.generals!.main).toEqual({ generalDefinitionId: 'hidden', revealed: false });
    }
    // The owner of the hidden-again General still sees it, and its own view still names the skills.
    const ownView = JSON.stringify(redactStateForSeat(state, target).seats.find((x) => x.id === target)!.generals);
    expect(ownView).toContain(targetGenerals.main);
    // The still-exposed Deputy stays visible.
    expect(JSON.stringify(redactStateForSeat(state, 'seat-2').seats)).toContain(targetGenerals.deputy);
  }, 120_000);
});
