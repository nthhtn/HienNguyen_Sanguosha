import { createGame } from 'engine';
import type { CardMovedEvent, ContentRegistry, GameState, GeneralOwner, SkillDefinition } from 'engine';
import { buildContentRegistry, guozhanMode } from 'content';
import { runGame } from './runGame';
import { findStepLeaks } from './leaks';
import { checkCardPlacement, checkInvariants, checkRestingState } from './invariants';

// Cards every kind of effect meets: played, answered with, worn, given, judged with and discarded.
const KEPT = ['sha', 'shan', 'capture', 'dragon-phoenix', 'crossbow', 'black-shield'];

// A stand-in skill: a lost `definitionId` goes to the bottom of the draw pile, and its keeper draws 1.
const keep = (definitionId: string): SkillDefinition => ({
  id: `zz-keep-${definitionId}`, compulsory: true,
  lostCard: { definitionId, to: 'drawPileBottom' },
  triggers: [{
    point: 'after:CardMovedEvent',
    condition: (_s, subject, owner) => {
      const event = subject as CardMovedEvent;
      return !!event.insteadOf && event.card?.definitionId === definitionId && event.fromZoneId.startsWith(`${(owner as GeneralOwner).seatId}:`);
    },
    effect: (_s, _e, owner) => [{ kind: 'DrawCardsEffect', seatId: owner!.seatId, count: 1 }],
  }],
});

// The real content, every General of two Kingdoms keeping those cards.
function registryWithKeepers(kingdoms: readonly string[]): ContentRegistry {
  const registry = buildContentRegistry();
  for (const [id, general] of registry.generals) if (kingdoms.includes(general.kingdom)) registry.generals.set(id, { ...general, skills: [...general.skills, ...KEPT.map(keep)] });
  return registry;
}

describe('simulation: Guozhan games with cards their keepers never lose', () => {
  it('plays seeded games with no engine error, no leak, no misplaced card and no broken invariant', () => {
    const failures: string[] = [];
    // Where the kept cards were heading, over all the games.
    const headings: Record<string, number> = { discardPile: 0, hand: 0, judgment: 0, processing: 0 };
    for (let seed = 1; seed <= 12; seed++) {
      const registry = registryWithKeepers(seed % 2 ? ['Shu', 'Wei'] : ['Wu', 'Qun']);
      const numSeats = [4, 6, 8][seed % 3];
      const kind = seed % 4 < 2 ? 'random' : 'rule-based';
      const where = `seed ${seed} (${numSeats} seats, ${kind})`;
      const initial = createGame(guozhanMode, registry, Array.from({ length: numSeats }, (_, i) => `seat-${i}`), seed * 13 + 1, { deck: 'kingdomWars', addOnPackIds: ['formation', 'strategicAdvantage'] });
      let prev: GameState = initial;
      const broken = new Set<string>();
      try {
        // Not every game ends in so few actions: the cards these skills draw make them long. Whether a seat below 1 HP is
        // being saved is only clear in a finished one (checkInvariants).
        const { finalState } = runGame(initial, { registry, mode: guozhanMode }, seed, 300, kind, (next) => {
          [...checkRestingState(next, registry), ...checkCardPlacement(next, registry), ...findStepLeaks(prev, next, registry)].forEach((v) => broken.add(v));
          for (const e of next.log.slice(prev.log.length)) {
            if (e.kind !== 'CardMovedEvent' || !e.insteadOf) continue;
            const zone = next.zones.find((z) => z.id === e.insteadOf)!.kind;
            headings[zone] = (headings[zone] ?? 0) + 1;
          }
          prev = next;
        });
        for (const problem of [...broken, ...(finalState.result ? checkInvariants(finalState, registry) : [])]) failures.push(`${where}: ${problem}`);
      } catch (e) {
        failures.push(`${where}: engine error ${(e as Error).message}`);
      }
    }
    if (process.env['SIM_VERBOSE']) process.stdout.write(`\n${JSON.stringify(headings)}\n`);
    expect(failures).toEqual([]);
    expect(Object.entries(headings).filter(([, count]) => count === 0)).toEqual([]);
  }, 300_000);
});
