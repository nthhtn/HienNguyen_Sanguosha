import { createGame, isInPlay, resolve } from 'engine';
import type { ContentRegistry, GameState } from 'engine';
import { attackRange, buildContentRegistry, generalPool, guozhanMode, isStrengthened, kingdomHasRoom, livingLordOf, lordFallen, seatDistance, wouldStop } from 'content';
import { runGame } from './runGame';
import { findStepLeaks } from './leaks';
import { firedSkills, withChosenPair, withForcedPairing } from './forcedPairing';
import { checkCardPlacement, checkInvariants, checkLords, checkRestingState } from './invariants';

const KINGDOMS = ['Wei', 'Shu', 'Wu', 'Qun'] as const;

// The real content, whose Lord is Shu's (Liu Bei), plus a stand-in Lord version, 1 HP higher, of one General of each other Kingdom.
function registryWithLords(): ContentRegistry {
  const registry = buildContentRegistry();
  for (const kingdom of KINGDOMS) {
    if ([...registry.generals.values()].some((g) => g.lordOf !== undefined && g.kingdom === kingdom)) continue;
    const general = [...registry.generals.values()].find((g) => g.id.startsWith('kingdomWars:') && g.kingdom === kingdom)!;
    const id = general.id.replace('kingdomWars:', 'kingdomWars:zz-lord-');
    registry.generals.set(id, { ...general, id, maxHp: general.maxHp + 1, pack: 'formation', lordOf: general.id });
  }
  return registry;
}

describe('simulation: Guozhan games with Lords', () => {
  it('plays seeded games to a result with no engine error, no leak, no misplaced card and no broken invariant', () => {
    const registry = registryWithLords();
    const failures: string[] = [];
    // What the rules of a Lord did, over all the games. No Ambitionist rejoins here and hardly any Kingdom passes the cap: a
    // Kingdom is rarely full before the first turn of every seat is over (the prepared games below cover both).
    const counts = { 'Lords revealed': 0, 'left without a Lord': 0, 'Lords who died': 0, 'wins with a Lord': 0 };
    for (let seed = 1; seed <= 40; seed++) {
      const numSeats = [4, 6, 8, 10][seed % 4];
      const kind = seed % 8 < 4 ? 'rule-based' : 'random';
      const where = `seed ${seed} (${numSeats} seats, ${kind})`;
      const seatIds = Array.from({ length: numSeats }, (_, i) => `seat-${i}`);
      const initial = createGame(guozhanMode, registry, seatIds, seed * 17 + 3, { deck: 'kingdomWars', addOnPackIds: ['formation'] });
      let prev: GameState = initial;
      const broken = new Set<string>();
      const record = (next: GameState) => {
        [...checkRestingState(next, registry), ...checkCardPlacement(next, registry), ...checkLords(next)].forEach((v) => broken.add(v));
        for (const event of next.log.slice(prev.log.length)) {
          if (event.kind === 'GeneralRevealedEvent' && event.lord) counts['Lords revealed']++;
          if (event.kind === 'AllegianceChangedEvent' && event.allegiance === 'ambitionist') counts['left without a Lord']++;
          if (event.kind === 'SeatEliminatedEvent' && next.seats.find((s) => s.id === event.seatId)?.generals?.main.lord) counts['Lords who died']++;
        }
        for (const kingdom of KINGDOMS) {
          if (livingLordOf(next, kingdom) && !kingdomHasRoom(next, kingdom)) broken.add(`${kingdom} has no room under its Lord`);
          if (lordFallen(next, kingdom) && kingdomHasRoom(next, kingdom)) broken.add(`${kingdom} has room without its Lord`);
        }
        // The leak check is the slow part: the first 16 games have every size with both bots.
        if (seed <= 16 && failures.length < 30) for (const leak of findStepLeaks(prev, next, registry)) failures.push(`${where}: ${leak}`);
        prev = next;
      };
      try {
        const { finalState } = runGame(initial, { registry, mode: guozhanMode }, seed, 20000, kind, record);
        for (const violation of checkInvariants(finalState, registry)) broken.add(violation);
        for (const problem of broken) failures.push(`${where}: ${problem}`);
        if (!finalState.result) failures.push(`${where}: no result in 20000 actions`);
        if (finalState.seats.some((s) => s.generals?.main.lord && isInPlay(s) && finalState.result?.winningSeatIds.includes(s.id))) counts['wins with a Lord']++;
      } catch (e) {
        failures.push(`${where}: engine error ${(e as Error).message}`);
      }
    }
    if (process.env['SIM_VERBOSE']) process.stdout.write(`\n${JSON.stringify(counts)}\n`);
    expect(failures).toEqual([]);
    // The run only means something if every rule was met.
    expect(Object.entries(counts).filter(([, count]) => count === 0)).toEqual([]);
  }, 300_000);

  // Six seats, so a Kingdom holds 3. The first seat to play may become the Lord of Shu; three others show Shu and fill it, a
  // fourth is a Shu Ambitionist, and the last is Wei and hidden. The rest of the game is the bots' own.
  function fullKingdom(registry: ContentRegistry, seed: number): GameState {
    const dealt = createGame(guozhanMode, registry, Array.from({ length: 6 }, (_, i) => `seat-${i}`), seed, { deck: 'kingdomWars', addOnPackIds: ['formation'] });
    const liege = [...registry.generals.values()].find((g) => g.lordOf !== undefined && g.kingdom === 'Shu')!.lordOf!;
    const ofKingdom = (kingdom: string) => generalPool(registry, 'kingdomWars').filter((id) => registry.generals.get(id)!.kingdom === kingdom && id !== liege);
    const shu = [liege, ...ofKingdom('Shu')];
    const first = dealt.seats.findIndex((s) => s.id === dealt.turn.ownerSeatId);
    const order = dealt.seats.map((_, i) => dealt.seats[(first + i) % 6].id);
    const pairs = order.map((id, i): [string, string[]] => [id, i < 5 ? shu.slice(i * 2, i * 2 + 2) : ofKingdom('Wei').slice(0, 2)]);
    const taken = new Set(pairs.flatMap(([, ids]) => ids));
    const start: GameState = { ...dealt, generalSelection: { candidates: Object.fromEntries(pairs) }, spareGenerals: dealt.spareGenerals?.filter((id) => !taken.has(id)) };
    const chosen = pairs.reduce((s, [seatId, [mainId, deputyId]]) => resolve(s, { kind: 'ChooseGeneralsAction', seatId, mainId, deputyId }, { registry, mode: guozhanMode }).state, start);
    return {
      ...chosen,
      seats: chosen.seats.map((s) => {
        const at = order.indexOf(s.id);
        if (at < 1 || at > 4) return s;
        return { ...s, allegiance: at === 4 ? 'ambitionist' as const : 'kingdom' as const, generals: { ...s.generals!, main: { ...s.generals!.main, revealed: true } } };
      }),
    };
  }

  it.each(['rule-based', 'random'])('a full Kingdom takes its Ambitionist back when its Lord shows himself (%s bots)', (kind) => {
    const registry = registryWithLords();
    const initial = fullKingdom(registry, 11);
    expect(initial.turn.startWindow).toBe(true);
    let prev = initial;
    const problems = new Set<string>();
    let rejoined = 0;
    const { finalState } = runGame(initial, { registry, mode: guozhanMode }, 11, 20000, kind, (next) => {
      [...checkRestingState(next, registry), ...checkCardPlacement(next, registry), ...checkLords(next), ...findStepLeaks(prev, next, registry)].forEach((v) => problems.add(v));
      rejoined += next.log.slice(prev.log.length).filter((e) => e.kind === 'AllegianceChangedEvent' && e.allegiance === 'kingdom').length;
      // The first action shows the Lord: Shu is then over the cap of 3, which the checks accept.
      if (prev === initial) {
        expect(next.seats.filter((s) => s.kingdom === 'Shu' && s.allegiance === 'kingdom')).toHaveLength(5);
        expect(checkInvariants(next, registry)).toEqual([]);
      }
      prev = next;
    });
    expect([...problems, ...checkInvariants(finalState, registry)]).toEqual([]);
    expect(rejoined).toBe(1);
    expect(finalState.result).not.toBeNull();
  }, 120_000);

  // The real content, seat-0 holding Liu Bei as its Main General: games go on until the Lord's skills have shown themselves.
  it.each(['rule-based', 'random'])('Liu Bei as Main General becomes Lord Liu Bei, and the games reach a result (%s bots)', (kind) => {
    const wanted = ['kingdomWars:reign-of-zhangwu', 'kingdomWars:stirring-edict'];
    const registry = buildContentRegistry();
    const ctx = { registry, mode: guozhanMode };
    const pair: [string, string] = ['kingdomWars:liu-bei', 'kingdomWars:huang-zhong'];
    const LORD = 'kingdomWars:lord-liu-bei';
    const failures: string[] = [];
    const fired = new Set<string>();
    let lords = 0;
    for (let seed = 1; seed <= 60 && (seed <= 3 || wanted.some((id) => !fired.has(id))); seed++) {
      const seatIds = Array.from({ length: [6, 4, 8][seed % 3] }, (_, i) => `seat-${i}`);
      const dealt = createGame(guozhanMode, registry, seatIds, seed * 17 + 3, { deck: 'kingdomWars', addOnPackIds: ['formation'] });
      const initial = withChosenPair(withForcedPairing(dealt, 'seat-0', pair), 'seat-0', pair, ctx);
      const broken = new Set<string>();
      let prev = initial;
      try {
        const { finalState } = runGame(initial, ctx, seed * 13 + 5, 20000, kind, (next) => {
          [...checkRestingState(next, registry), ...checkCardPlacement(next, registry), ...checkLords(next), ...findStepLeaks(prev, next, registry)].forEach((v) => broken.add(v));
          prev = next;
        });
        if (!finalState.result) broken.add('no result');
        checkInvariants(finalState, registry).forEach((v) => broken.add(v));
        const main = finalState.seats[0].generals!.main;
        if (main.lord) {
          lords++;
          if (main.generalDefinitionId !== LORD) broken.add(`the Lord is ${main.generalDefinitionId}`);
          firedSkills(finalState, 'seat-0').forEach((id) => fired.add(id));
        }
      } catch (e) {
        broken.add(`engine error ${(e as Error).message}`);
      }
      for (const problem of broken) failures.push(`seed ${seed}: ${problem}`);
    }
    if (process.env['SIM_VERBOSE']) process.stdout.write(`\n${kind}: ${lords} Lords, ${[...fired].join(', ')}\n`);
    expect(failures).toEqual([]);
    expect(lords).toBeGreaterThan(0);
    expect(wanted.filter((id) => !fired.has(id))).toEqual([]);
  }, 300_000);

  // The table sizes the games above leave out. No leak check, which is slow at a full table and does not depend on the size.
  it.each([2, 3, 5, 7, 9, 11, 12])('Liu Bei as Main General plays whole games at a table of %i', (size) => {
    const registry = buildContentRegistry();
    const ctx = { registry, mode: guozhanMode };
    const pair: [string, string] = ['kingdomWars:liu-bei', 'kingdomWars:zhao-yun'];
    const problems = new Set<string>();
    let lords = 0;
    for (const kind of ['rule-based', 'random']) {
      const seatIds = Array.from({ length: size }, (_, i) => `seat-${i}`);
      const dealt = createGame(guozhanMode, registry, seatIds, size * 17 + 3, { deck: 'kingdomWars', addOnPackIds: ['formation'] });
      const { finalState } = runGame(withChosenPair(withForcedPairing(dealt, 'seat-0', pair), 'seat-0', pair, ctx), ctx, size, 20000, kind, (next) =>
        [...checkRestingState(next, registry), ...checkCardPlacement(next, registry), ...checkLords(next)].forEach((v) => problems.add(`${kind}: ${v}`)));
      checkInvariants(finalState, registry).forEach((v) => problems.add(`${kind}: ${v}`));
      if (!finalState.result) problems.add(`${kind}: no result`);
      if (finalState.seats[0].generals!.main.lord) lords++;
    }
    expect([...problems]).toEqual([]);
    expect(lords).toBeGreaterThan(0);
  }, 60_000);

  // The Lord and the five skills his Banner strengthens, at one table: seats 0 to 2 are Shu, the others whatever they choose.
  const TIGERS: [string, string][] = [['liu-bei', 'huang-zhong'], ['guan-yu', 'zhang-fei'], ['zhao-yun', 'ma-chao']].map(([main, deputy]) => [`kingdomWars:${main}`, `kingdomWars:${deputy}`]);

  function tigersTable(registry: ContentRegistry, seed: number, addOnPackIds: string[]): GameState {
    const seatIds = Array.from({ length: [4, 6, 8, 10][seed % 4] }, (_, i) => `seat-${i}`);
    const dealt = createGame(guozhanMode, registry, seatIds, seed * 17 + 3, { deck: 'kingdomWars', addOnPackIds });
    const taken = new Set(TIGERS.flat());
    const pool = [...Object.values(dealt.generalSelection!.candidates).flat(), ...(dealt.spareGenerals ?? [])].filter((id) => !taken.has(id));
    const candidates = Object.fromEntries(seatIds.map((id, i) => [id, TIGERS[i] ?? pool.splice(0, 5)]));
    const start: GameState = { ...dealt, generalSelection: { candidates }, spareGenerals: pool };
    return TIGERS.reduce((s, [mainId, deputyId], i) => resolve(s, { kind: 'ChooseGeneralsAction', seatId: `seat-${i}`, mainId, deputyId }, { registry, mode: guozhanMode }).state, start);
  }

  // The stronger skills this step shows at work: each did what it could not have done in the same game without the Banner.
  function strongerUses(prev: GameState, next: GameState, registry: ContentRegistry): string[] {
    const plain: GameState = { ...prev, seats: prev.seats.map((s) => ({ ...s, lostSkills: [...(s.lostSkills ?? []), { slot: 'main' as const, skillId: 'kingdomWars:bestowed-command' }] })) };
    return next.log.slice(prev.log.length).flatMap((e): string[] => {
      if (e.kind === 'AbilityUsedEvent' && e.abilityId === 'dragon-courage') return ['dragon-courage']; // it only logs its draw
      if (e.kind === 'JudgmentEvent' && e.reader.kind === 'skill' && e.reader.owner.skillId === 'iron-cavalry' && e.card.suit === 'club' && isStrengthened(next, e.seatId, registry)) return ['iron-cavalry'];
      if (e.kind !== 'CardPlayedEvent' || e.card.as !== 'sha' || !isStrengthened(prev, e.seatId, registry)) return [];
      const uses: string[] = [];
      if (e.card.via?.abilityId === 'fighting-saint' && e.card.colour === 'black') uses.push('fighting-saint');
      for (const target of e.inResponseTo ? [] : e.targets) {
        if (target.kind !== 'seat') continue;
        const use = { card: e.card, userSeatId: e.seatId, targetSeatId: target.seatId };
        if (wouldStop(plain, use, registry) && !wouldStop(prev, use, registry)) uses.push('roar');
        const distance = seatDistance(prev, e.seatId, target.seatId, registry);
        if (distance > attackRange(plain, e.seatId, registry) && distance <= attackRange(prev, e.seatId, registry)) uses.push('strong-bow');
      }
      return uses;
    });
  }

  it.each(['rule-based', 'random'])('the Lord’s own skills and all five strengthened ones work in whole games (%s bots)', (kind) => {
    const registry = buildContentRegistry();
    const ctx = { registry, mode: guozhanMode };
    const wanted = ['kingdomWars:reign-of-zhangwu', 'kingdomWars:stirring-edict', 'kingdomWars:benevolence', 'fighting-saint', 'roar', 'dragon-courage', 'strong-bow', 'iron-cavalry'];
    const counts = new Map(wanted.map((id) => [id, 0]));
    const failures: string[] = [];
    const missing = () => wanted.filter((id) => counts.get(id) === 0);
    let seed = 0;
    // At least 8 games: every size, with Strategic Advantage and without.
    while (seed < 8 || (seed < 150 && missing().length > 0)) {
      seed++;
      const packs = seed % 8 < 4 ? ['formation'] : ['formation', 'strategicAdvantage'];
      const initial = tigersTable(registry, seed, packs);
      const broken = new Set<string>();
      const add = (id: string) => counts.set(id, (counts.get(id) ?? 0) + 1);
      let prev = initial;
      try {
        const { finalState } = runGame(initial, ctx, seed * 13 + 5, 20000, kind, (next) => {
          [...checkRestingState(next, registry), ...checkCardPlacement(next, registry), ...checkLords(next), ...(seed <= 8 ? findStepLeaks(prev, next, registry) : [])].forEach((v) => broken.add(v));
          strongerUses(prev, next, registry).forEach(add);
          prev = next;
        });
        if (!finalState.result) broken.add('no result');
        checkInvariants(finalState, registry).forEach((v) => broken.add(v));
        firedSkills(finalState, 'seat-0').forEach((id) => { if (id.startsWith('kingdomWars:') && counts.has(id)) add(id); });
      } catch (e) {
        broken.add(`engine error ${(e as Error).message}`);
      }
      for (const problem of broken) failures.push(`seed ${seed}: ${problem}`);
    }
    if (process.env['SIM_VERBOSE']) process.stdout.write(`\n${kind}: ${seed} games, ${JSON.stringify([...counts])}\n`);
    expect(failures).toEqual([]);
    expect(missing()).toEqual([]);
  }, 300_000);
});
