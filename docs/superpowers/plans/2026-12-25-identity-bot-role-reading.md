# Identity Bot Role Reading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Identity bots work out who is on their side by weighing every possible role deal, and spend their Wuxie to protect the Lord.

**Architecture:** Two new pure files in `projects/bots` turn the public log into evidence and the evidence into role chances per seat. A policy feature, `roleReading: 'deals'`, marks the view a bot decides on; the existing readers (`identityAlly`, the ranker) use the chances for a marked view and the old score for any other, so frozen policies do not change. A new simulator command judges the result one side at a time.

**Tech Stack:** TypeScript, Jest, the `tsx` simulator CLI.

**Spec:** `docs/superpowers/specs/2026-12-25-identity-bot-role-reading-design.md`

## Global Constraints

- No reading may use a hidden role, a hidden hand or the seed: Only the bot's own `botViewOf` view.
- The reading is a pure function of the view. A cache is fine; memory between decisions is not.
- Role counts come from `roleSet` in `content`, never a copy in `bots`.
- `projects/bots` stays free of Angular and browser APIs.
- Policies `rule-based-v1` to `rule-based-v7` and every other existing policy except `rule-based` decide exactly as before.
- Guozhan, Landlord and Hulao Gate do not change.
- An Identity sweep takes at most 25% longer than today.
- Tuning seeds and judging seeds never overlap.
- Markdown follows the documentation style in `CLAUDE.md`.
- Never push to or merge into `main`.

## Review Focus

- **An impossible table** (two seats a rigged fixture makes contradict the counts, or fewer than 4 seats): The bot treats hidden seats as unknown and still makes a legal move. Never a crash or `NaN`. (Task 2)
- **Fire Attack, Lightning Attack and converted Sha** (no physical card, or `as` other than `sha`): They count as a Sha. (Task 1)
- **The same log array growing between two decisions:** The chances are read afresh. (Task 2)
- **A Wuxie on a Tool with no physical card, or on another Wuxie:** It is no evidence, and nothing throws. (Task 1)
- **A 4-seat game, which has no Loyalist:** The Lord attacks at once and has no ally. (Task 3)

## File Structure

| File | Responsibility |
|---|---|
| `projects/content/src/lib/modes/identity.ts` | Adds `isGodGeneral` beside the rule it mirrors |
| `projects/bots/src/lib/role-weights.ts` (new) | Every number: Factor tables, cap, thresholds |
| `projects/bots/src/lib/role-evidence.ts` (new) | Public log to acts (`who`, `at whom`, `hostile` or `help`) |
| `projects/bots/src/lib/role-deals.ts` (new) | Deals and role chances |
| `projects/bots/src/lib/identity.ts` | Marks a view; `identityAlly` uses the marked reading |
| `projects/bots/src/lib/identity-rank.ts` | Targets by chance on a marked view |
| `projects/bots/src/lib/guard-lord.ts` (new) | When to protect the Lord |
| `projects/bots/src/lib/rule-based.ts`, `rules/registry.ts`, `policies.ts` | The feature, `rule-based-v7`, wiring |
| `projects/sim/src/identityVersus.ts` (new), `cli.ts` | Side-by-side runs |

---

### Task 1: Evidence From the Public Log

**Files:**
- Create: `projects/bots/src/lib/role-evidence.ts`
- Test: `projects/bots/src/lib/role-evidence.spec.ts`

**Interfaces:**
- Produces:
  - `type ActKind = 'hostile' | 'help'`
  - `interface RoleAct { actorId: string; targetId: string; kind: ActKind }`
  - `roleActs(log: NonNullable<GameState['log']>): RoleAct[]`, in log order, uncapped, with every seat's acts.

This file imports only from `engine`: `helpers.ts` imports `identity.ts`, so importing helpers back would be a cycle.

- [ ] **Step 1: Write the failing tests**

Build events as `identity.spec.ts` does. `play(from, as, to[], extra?)` makes a `CardPlayedEvent` with `physical: []` unless `extra` gives cards.

```ts
const act = (actorId: string, targetId: string, kind: ActKind) => ({ actorId, targetId, kind });

it.each(['sha', 'fire-attack', 'lightning-attack', 'duel', 'blaze', 'steal', 'break', 'capture', 'starvation'])('%s at a chosen seat is hostile', (as) =>
  expect(roleActs([play('c', as, ['a'])])).toEqual([act('c', 'a', 'hostile')]));
it('a Sha at two seats is two acts', () =>
  expect(roleActs([play('c', 'sha', ['a', 'b'])])).toEqual([act('c', 'a', 'hostile'), act('c', 'b', 'hostile')]));
it('Coerce counts against the victim, the second target', () =>
  expect(roleActs([play('c', 'coerce', ['b', 'a'])])).toEqual([act('c', 'a', 'hostile')]));
it.each(['barbarians', 'hail-of-arrows', 'lightning'])('%s is no evidence', (as) =>
  expect(roleActs([play('c', as, ['a'])])).toEqual([]));
it('a card played in a response is not an attack', () =>
  expect(roleActs([play('c', 'sha', ['a'], { inResponseTo: { seatId: 'b' } })])).toEqual([]));
it('damage from a skill is hostile; damage from a card or to oneself is not', () => {
  expect(roleActs([damage('c', 'a')])).toEqual([act('c', 'a', 'hostile')]);
  expect(roleActs([damage('c', 'a', { card: { as: 'duel', colour: 'red', physical: [] } })])).toEqual([]);
  expect(roleActs([damage('c', 'c')])).toEqual([]);
});
it('a Peach on another seat, or for a dying one, is help; on oneself it is nothing', () => {
  expect(roleActs([play('c', 'peach', ['a'])])).toEqual([act('c', 'a', 'help')]);
  expect(roleActs([play('c', 'peach', [], { inResponseTo: { dyingSeatId: 'a' } })])).toEqual([act('c', 'a', 'help')]);
  expect(roleActs([play('c', 'peach', [], { inResponseTo: { dyingSeatId: 'c' } })])).toEqual([]);
});
it('a dying Peach that also names its target counts once', () =>
  expect(roleActs([play('c', 'peach', ['a'], { inResponseTo: { dyingSeatId: 'a' } })])).toHaveLength(1));
it('Wuxie on a harmful Tool helps its target; on a helpful Tool it is hostile', () => {
  const tool = (as: string) => play('d', as, ['a'], { physical: [card('t1', as)] });
  const wuxie = play('c', 'wuxie', [], { inResponseTo: { seatId: 'd', cardInstanceId: 't1', targetSeatId: 'a' } });
  expect(roleActs([tool('barbarians'), wuxie])).toEqual([act('c', 'a', 'help')]);
  expect(roleActs([tool('draw-two'), wuxie])).toEqual([act('c', 'a', 'hostile')]);
});
it('a Wuxie is no evidence when its Tool is unknown, has no card, or is another Wuxie', () => {
  expect(roleActs([play('c', 'wuxie', [], { inResponseTo: { cardInstanceId: 'gone', targetSeatId: 'a' } })])).toEqual([]);
  expect(roleActs([play('c', 'wuxie', [], { inResponseTo: { targetSeatId: 'a' } })])).toEqual([]);
  expect(roleActs([play('c', 'wuxie', [], { inResponseTo: { seatId: 'd', counters: true } })])).toEqual([]);
});
it('a reused card is read from its latest play', () => {
  const log = [play('d', 'duel', ['a'], { physical: [card('t1', 'duel')] }), play('d', 'draw-two', ['a'], { physical: [card('t1', 'draw-two')] }), play('c', 'wuxie', [], { inResponseTo: { cardInstanceId: 't1', targetSeatId: 'a' } })];
  expect(roleActs(log).at(-1)).toEqual(act('c', 'a', 'hostile'));
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `npx jest projects/bots/src/lib/role-evidence.spec.ts`
Expected: FAIL, cannot find module `./role-evidence`.

- [ ] **Step 3: Implement `roleActs`**

- Harmful Tools for the Wuxie rule: `barbarians`, `hail-of-arrows`, `duel`, `blaze`, `steal`, `break`, `capture`, `lightning`, `starvation`, `coerce`. Helpful: `draw-two`, `peach-garden`, `harvest`. Any other Tool is no evidence.
- Counter cards: `wuxie`, `wuxie-guo`. Damage of 0 or less is skipped.

- [ ] **Step 4: Run it and see it pass**

Run: `npx jest projects/bots/src/lib/role-evidence.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add projects/bots/src/lib/role-evidence.ts projects/bots/src/lib/role-evidence.spec.ts
git commit -m "feat(bots): read role evidence from the public log"
```

---

### Task 2: Role Chances From Deals

**Files:**
- Create: `projects/bots/src/lib/role-weights.ts`, `projects/bots/src/lib/role-deals.ts`
- Modify: `projects/content/src/lib/modes/identity.ts`, `projects/content/src/public-api.ts`, `projects/bots/src/lib/testing.ts` (`table` takes up to 8 seats: `seat-g`, `seat-h`, Kingdoms Wu and Qun)
- Test: `projects/bots/src/lib/role-deals.spec.ts`, `projects/content/src/lib/modes/identity.spec.ts`

**Interfaces:**
- Consumes: `roleActs`, `RoleAct`, `ActKind` (Task 1); `roleSet`, `IdentityRole` from `content`.
- Produces:
  - `isGodGeneral(generalId: string): boolean`, exported from `content`, true for the `god` pack in the General data.
  - `ROLE_FACTORS: Record<ActKind, Record<IdentityRole, Partial<Record<IdentityRole, number>>>>` (kind, actor's role, target's role).
  - `ROLE_READING = { actCap: 3, ally: 0.7, holdLoyal: 0.18, provokedHoldLoyal: 0.5, rebelTargetsLoyal: 0.5, rebelTerm: 300, traitorTerm: 150, loyalTerm: 300 }`.
  - `interface RoleChances { loyalist: number; rebel: number; traitor: number }`
  - `fixedRoleOf(me: Seat, other: Seat): string | undefined`
  - `dealsFor(view: GameState, me: Seat): Array<Record<string, IdentityRole>>`
  - `roleChances(view: GameState, me: Seat, other: Seat): RoleChances`
  - `isCertain(c: RoleChances): boolean`, true when one chance is 1 to within 1e-9.
  - `hasActedAgainst(view: GameState, actor: Seat, targetIds: readonly string[]): boolean`, any hostile act.

- [ ] **Step 1: Write the failing tests**

`game(n, roles, log?, dead?)` builds an `n`-seat table as `identity.spec.ts` does; `chances(s, meId, otherId)` wraps `roleChances`. `a` is the Lord throughout.

```ts
it.each([[4, 'lord', 3], [5, 'lord', 12], [6, 'lord', 20], [7, 'lord', 60], [8, 'lord', 105], [5, 'loyalist', 3], [8, 'loyalist', 30]])(
  '%i seats seen by the %s: %i deals', (n, role, count) => {
    const s = role === 'lord' ? game(n, { a: 'lord' }) : game(n, { a: 'lord', b: role });
    expect(dealsFor(s, seat(s, role === 'lord' ? 'a' : 'b'))).toHaveLength(count);
  });
it('a Loyalist at 5 seats knows no hidden seat is a Loyalist', () => {
  const c = chances(game(5, { a: 'lord', b: 'loyalist' }), 'b', 'c');
  expect(c.loyalist).toBe(0); expect(c.rebel).toBeCloseTo(2 / 3); expect(c.traitor).toBeCloseTo(1 / 3);
});
it("the design's example: a Sha at the Lord", () => {
  const s = game(5, { a: 'lord', b: 'loyalist' }, [sha('c', 'a')]);
  expect(chances(s, 'b', 'c').rebel).toBeCloseTo(0.9375);
  expect(chances(s, 'b', 'd').rebel).toBeCloseTo(0.53125);
});
it('attacking a likely Rebel makes a seat look more loyal', () =>
  expect(chances(game(5, { a: 'lord' }, [sha('c', 'a'), sha('d', 'c')]), 'a', 'd').loyalist).toBeGreaterThan(0.4));
it("a dead seat's role updates every other seat", () =>
  expect(chances(game(5, { a: 'lord', c: 'loyalist' }, [], ['c']), 'a', 'd')).toMatchObject({ loyalist: 0 }));
it('the fourth like act adds nothing', () =>
  expect(chances(game(5, { a: 'lord' }, Array(4).fill(sha('c', 'a'))), 'a', 'c')).toEqual(chances(game(5, { a: 'lord' }, Array(3).fill(sha('c', 'a'))), 'a', 'c')));
it("the bot's own acts teach it nothing; acts at it do", () => {
  expect(chances(game(5, { a: 'lord' }, [sha('a', 'c')]), 'a', 'c').loyalist).toBeCloseTo(0.25);
  expect(chances(game(5, { a: 'lord' }, [sha('c', 'a')]), 'a', 'c').loyalist).toBeLessThan(0.05);
});
it('a face-up God General is the Traitor; a face-down one is not read', () => {
  // seat-c's Main General is a `god` pack General, first revealed, then not.
  expect(isCertain(chances(withGeneral('c', godId, true), 'a', 'c'))).toBe(true);
  expect(chances(withGeneral('c', godId, true), 'a', 'c').traitor).toBe(1);
  expect(chances(withGeneral('c', godId, false), 'a', 'c').traitor).toBeCloseTo(0.25);
});
it('chances always add up to 1', () => { /* every pair of seats in the games above */ });
it('a log that grows is read afresh', () => {
  const log: EngineEvent[] = []; const s = game(5, { a: 'lord' }, log);
  const before = chances(s, 'a', 'c').rebel; log.push(sha('c', 'a'));
  expect(chances(s, 'a', 'c').rebel).toBeGreaterThan(before);
});
it('an impossible table gives no certainty and no NaN', () => {
  for (const s of [game(5, { a: 'lord', b: 'traitor', c: 'traitor' }, [], ['c']), game(3, { a: 'lord', b: 'rebel' })]) {
    const c = chances(s, 'b', s.seats[2].id === 'seat-c' && s.seats.length === 5 ? 'd' : 'c');
    expect(c).toEqual({ loyalist: 1 / 3, rebel: 1 / 3, traitor: 1 / 3 });
  }
});
```

In `content`: `isGodGeneral` is true for all eight ids `godGenerals(registry, ['god'])` returns and false for every id in `identityPool(registry)`.

- [ ] **Step 2: Run them and see them fail**

Run: `npx jest projects/bots/src/lib/role-deals.spec.ts projects/content/src/lib/modes/identity.spec.ts`
Expected: FAIL, missing module and missing export.

- [ ] **Step 3: Write `role-weights.ts`**

`ROLE_FACTORS` holds the design's two starting tables verbatim, `ROLE_READING` the values above. Each line has a comment saying what it does.

- [ ] **Step 4: Implement `role-deals.ts` and `isGodGeneral`**

- `fixedRoleOf`: Self, the Lord, `roleRevealed`, and `traitor` for a revealed Main General that `isGodGeneral`.
- `dealsFor`: Take `roleSet(seats.length)`, remove the fixed roles, list every distinct way to give the rest to the other seats. Return `[]` when the seat count is outside 4 to 8 or the fixed roles do not fit the counts.
- `roleChances`: A fixed seat gives 1 for its role (all 0 for the Lord). Otherwise each deal's weight is the product of its factors over all acts except the bot's own, each (actor, target, kind) counted at most `actCap` times; a missing table entry is 1. With no deals, a third each.
- Cache by log array, and check log length, viewer, viewer's role and the fixed roles before reuse, as `readingOf` in `identity.ts` does.

- [ ] **Step 5: Run them and see them pass**

Run: `npx jest projects/bots/src/lib projects/content/src/lib/modes/identity.spec.ts`
Expected: PASS, the older bot specs included.

- [ ] **Step 6: Commit**

```bash
git add projects/bots/src/lib projects/content/src
git commit -m "feat(bots): weigh Identity role deals into chances per seat"
```

---

### Task 3: Bots Decide by the New Reading

**Files:**
- Modify: `projects/bots/src/lib/identity.ts`, `identity-rank.ts`, `rule-based.ts`, `rules/registry.ts`, `policies.ts`, `projects/bots/src/public-api.ts`
- Test: `projects/bots/src/lib/identity.spec.ts`, `identity-rank.spec.ts`, `policies.spec.ts`

**Interfaces:**
- Consumes: Task 2's exports.
- Produces:
  - `markDealsReading(view: GameState): void` and `readsDeals(view: GameState): boolean` in `identity.ts` (a `WeakSet` of views).
  - `BotFeatures.roleReading?: 'deals'`; absent means the old score.
  - `ruleBasedV7Policy`, id `rule-based-v7`: Today's `rule-based` arguments, frozen.
  - `ruleBasedPolicy` gains `roleReading: 'deals'`.
  - `role-deals` and `role-weights` exported from the package.

- [ ] **Step 1: Write the failing tests**

`marked(s)` calls `markDealsReading(s)` and returns `s`. `rankOf(s, me, target)` is `identityRankFor(registry)`.

```ts
describe('identityAlly on a marked view', () => {
  it('a Rebel sides with a seat that attacked the Lord', () => ally(marked(game(5, { a: 'lord', b: 'rebel' }, [sha('c', 'a')])), 'b', 'c', true));
  it('the Lord sides with a seat that helped him three times', () => ally(marked(game(5, { a: 'lord' }, Array(3).fill(peach('c', 'a')))), 'a', 'c', true));
  it('a Loyalist at 5 seats sides with nobody but the Lord, however helpful', () => {
    const s = marked(game(5, { a: 'lord', b: 'loyalist' }, Array(3).fill(peach('c', 'a'))));
    ally(s, 'b', 'c', false); ally(s, 'b', 'a', true);
  });
  it('a grudge still breaks a likely ally', () => ally(marked(game(5, { a: 'lord', b: 'rebel' }, [sha('c', 'a'), hit('c', 'b')])), 'b', 'c', false));
  it('a grudge does not break a certain ally', () => ally(marked(game(5, { a: 'lord', b: 'rebel', d: 'loyalist', e: 'traitor' }, [hit('c', 'b')], ['d', 'e'])), 'b', 'c', true));
  it('the Traitor sides with the Lord until the final duel', () => { /* the three Traitor cases of 'identityAlly for each role', marked */ });
  it('an unmarked view keeps the old reading', () => ally(game(5, { a: 'lord', b: 'loyalist' }, Array(3).fill(peach('c', 'a'))), 'b', 'c', true));
});
describe('identityRankFor on a marked view', () => {
  it('the Lord holds fire on unknown seats at 5 to 8 seats and not at 4', () => {
    for (const n of [5, 6, 7, 8]) expect(rankOf(marked(game(n, { a: 'lord' })), 'a', 'c')).toBe(HOLD_FIRE);
    expect(rankOf(marked(game(4, { a: 'lord' })), 'a', 'c')).toBeGreaterThan(HOLD_FIRE);
  });
  it('a Loyalist attacks at once at 5, 6 and 8 seats and waits at 7', () => {
    for (const n of [5, 6, 8]) expect(rankOf(marked(game(n, { a: 'lord', b: 'loyalist' })), 'b', 'c')).toBeGreaterThan(HOLD_FIRE);
    expect(rankOf(marked(game(7, { a: 'lord', b: 'loyalist' })), 'b', 'c')).toBe(HOLD_FIRE);
  });
  it('the Lord ranks a certain Rebel above a certain Traitor', () => {
    const s = marked(game(4, { a: 'lord', b: 'rebel' }, [], ['b'])); // c and d: one Rebel, one Traitor
    const t = marked({ ...s, log: [sha('c', 'a')] });
    expect(rankOf(t, 'a', 'c')).toBeGreaterThan(rankOf(t, 'a', 'd'));
  });
  it('a Rebel aims at the Lord first, then a likely Loyalist, and holds on the rest', () => {
    const s = marked(game(5, { a: 'lord', b: 'rebel' }, [peach('c', 'a'), sha('d', 'a')]));
    expect(rankOf(s, 'b', 'a')).toBeGreaterThan(rankOf(s, 'b', 'c'));
    expect(rankOf(s, 'b', 'c')).toBeGreaterThan(HOLD_FIRE);
    expect(rankOf(s, 'b', 'd')).toBe(HOLD_FIRE);
  });
  it('the Traitor holds on the Lord until he is the last other seat', () => { /* 5 seats: HOLD_FIRE; c, d, e dead: above it */ });
});
```

In `policies.spec.ts`:
- Add `rule-based-v7` to the id list.
- For 20 seeds of a 6-seat Identity game played by `rule-based-v7`, compare its decision at every step with an unmarked `createRuleBasedPolicy` built from today's `rule-based` arguments: Always equal. This pins the frozen policy.
- `rule-based` marks the view it is given; `rule-based-v7` does not.

- [ ] **Step 2: Run them and see them fail**

Run: `npx jest projects/bots/src/lib/identity.spec.ts projects/bots/src/lib/identity-rank.spec.ts projects/bots/src/lib/policies.spec.ts`
Expected: FAIL, `markDealsReading` is not exported.

- [ ] **Step 3: Implement**

- `decide` calls `markDealsReading(view)` first when `features.roleReading === 'deals'` and the seat is an Identity seat. No bot code copies the view, so the mark reaches every `isAlly` call.
- `stanceOf` on a marked view: `loyal` or `rebel` when that chance is at least `ROLE_READING.ally`, else `unknown`, so no reader mixes the two.
- `identityAlly` on a marked view: The bot's own side's chance is at least `ally`; a grudge breaks it unless `isCertain`.
- `identityRankFor` on a marked view follows the design's "Whom to attack" with the `ROLE_READING` values. The provoked exception uses `hasActedAgainst(view, target, [lordId, me.id])`. The final-duel rule and the usual terms do not change.
- Remove nothing: The old branch serves the frozen policies.

- [ ] **Step 4: Run the bot and simulator specs**

Run in parallel: `npx jest projects/bots` and `npx jest projects/sim/src/identity.spec.ts projects/sim/src/god.spec.ts projects/sim/src/leaks.spec.ts`
Expected: PASS. A failing older spec that pins a `rule-based` Identity decision is updated only if the design asks for the new decision; say so in the commit message.

- [ ] **Step 5: Commit**

```bash
git add projects/bots/src
git commit -m "feat(bots): Identity bots choose allies and targets by role chances; freeze rule-based-v7"
```

---

### Task 4: Protect the Lord

**Files:**
- Create: `projects/bots/src/lib/guard-lord.ts`
- Modify: `projects/bots/src/lib/rule-based.ts` (the `wuxie` line of `worthAnswering`, and the mass attack branch)
- Test: `projects/bots/src/lib/guard-lord.spec.ts`

**Interfaces:**
- Consumes: `readsDeals` (Task 3), `isAlly`, `handCards`.
- Produces:
  - `guardsLord(view: GameState, me: Seat): Seat | undefined`: The living Lord when the view is marked and `me` is a Loyalist, or the Traitor with the Lord as his ally.
  - `wuxieForLord(view: GameState, me: Seat, reason: WuxieReason): boolean`
  - `massAttackRisksLord(view: GameState, me: Seat): boolean`: The guarded Lord is at 1 HP or less.
  - `WuxieReason` becomes an export of `responses.ts`.

- [ ] **Step 1: Write the failing tests**

`ask(tool, user, target, hand)` puts a Wuxie window for `b` on a 5-seat marked table, `a` the Lord.

```ts
it.each(['duel', 'blaze', 'capture', 'starvation', 'lightning', 'barbarians', 'hail-of-arrows'])('a Loyalist cancels %s on the Lord', (tool) => cancels({ role: 'loyalist', tool, user: 'c' }, true));
it.each(['steal', 'break'])('%s only with a second Wuxie', (tool) => {
  cancels({ role: 'loyalist', tool, user: 'c', wuxies: 1 }, false);
  cancels({ role: 'loyalist', tool, user: 'c', wuxies: 2 }, true);
});
it.each(['draw-two', 'peach-garden', 'harvest'])('never a helpful %s', (tool) => cancels({ role: 'loyalist', tool, user: 'c' }, false));
it('the Traitor does while he needs the Lord, not in the final duel', () => {
  cancels({ role: 'traitor', tool: 'duel', user: 'c' }, true);
  cancels({ role: 'traitor', tool: 'duel', user: 'a', dead: ['c', 'd', 'e'] }, false);
});
it('a Rebel never does', () => cancels({ role: 'rebel', tool: 'duel', user: 'c' }, false));
it('a Tool the Lord used is left alone', () => cancels({ role: 'loyalist', tool: 'capture', user: 'a' }, false));
it("an ally's mass attack is cancelled only at 1 HP", () => {
  // 7 seats, `c` a certain Loyalist, because every other seat but the Lord is dead and revealed.
  cancels({ role: 'loyalist', tool: 'barbarians', user: 'c', cIsAlly: true, lordHp: 2 }, false);
  cancels({ role: 'loyalist', tool: 'barbarians', user: 'c', cIsAlly: true, lordHp: 1 }, true);
});
it('a Tool on any seat but the Lord is left alone', () => cancels({ role: 'loyalist', tool: 'duel', user: 'c', target: 'd' }, false));
```

Through `decideWith`:
- `rule-based` as a Loyalist answers a Duel on the Lord with its Wuxie; `rule-based-v7` passes.
- `rule-based` as a Loyalist, with only Barbarians in hand, plays it with the Lord at 2 HP and ends the phase with him at 1. The same pair for the Traitor.
- A Loyalist still uses its Wuxie on a Duel aimed at itself.

- [ ] **Step 2: Run it and see it fail**

Run: `npx jest projects/bots/src/lib/guard-lord.spec.ts`
Expected: FAIL, cannot find module `./guard-lord`.

- [ ] **Step 3: Implement and wire in**

- Wuxie: `wuxieWorthCancelling(...) || wuxieForLord(...)`.
- Mass attacks: Skip the whole branch, Random Strike's conversion included, when `massAttackRisksLord`.

- [ ] **Step 4: Run the bot specs**

Run: `npx jest projects/bots`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add projects/bots/src
git commit -m "feat(bots): Loyalists and the Traitor protect the Lord"
```

---

### Task 5: Side-by-Side Simulator Command

**Files:**
- Create: `projects/sim/src/identityVersus.ts`
- Modify: `projects/sim/src/cli.ts`
- Test: `projects/sim/src/identityVersus.spec.ts`

**Interfaces:**
- Consumes: `runGame` (its `policyFor` and `onDecision`), `interval` from `tournament.ts`, `IdentitySide`, `identityAlly`, `markDealsReading`, `roleChances`, `isCertain`.
- Produces:
  - `runIdentityVersus(config: { games: number; seats: [number, number]; challenger: string; baseline: string; firstSeed: number; sides?: IdentitySide[] }): IdentityVersusReport`
  - Report rows per seat count and side, plus a pooled row per side: `{ seats: number | 'pooled'; side; games; unfinished; challengerWins; baselineWins; difference: Interval; lordAimAtLoyalists: { challenger: number; baseline: number }; allyReads: { right: number; total: number } }`
  - `formatIdentityVersus(report): string`
  - CLI: `identity-versus <games> <seats>|<min>-<max> [challenger] [baseline] [firstSeed] [lord|rebel|traitor]`, defaults `100 5-8 rule-based rule-based-v7 0` and all sides.

- [ ] **Step 1: Write the failing tests**

```ts
it('the same bot on both sides differs by nothing', () => {
  const r = runIdentityVersus({ games: 6, seats: [5, 5], challenger: 'rule-based-v7', baseline: 'rule-based-v7', firstSeed: 1 });
  for (const row of r.rows) expect(row.difference.mean).toBe(0);
});
it('only the challenger side plays the challenger', () => { /* spy policies registered under test ids; every decision by a Lord or Loyalist seat goes to the challenger for side 'lord', every other to the baseline */ });
it('ally reads leave out the Lord and certain seats, and count once per turn', () => { /* a 4-seat game: the 'lord' side has no reads; a 5-seat 'rebel' run: total is at most the Rebel turns times 3 */ });
it('the pooled row sums the seat rows', () => { /* games, wins, reads */ });
it('formatIdentityVersus prints one line per row', () => { /* row count plus the header lines */ });
```

- [ ] **Step 2: Run it and see it fail**

Run: `npx jest projects/sim/src/identityVersus.spec.ts`
Expected: FAIL, cannot find module.

- [ ] **Step 3: Implement**

- Each seed is played once all-baseline (shared by the three sides) and once per side.
- `difference` is `interval` over the per-seed win differences (1, 0 or -1) for that side.
- `lordAimAtLoyalists`: The share of the Lord's chosen-seat hostile plays (Sha, Duel, Blaze, Steal, Break, Capture, Starvation, outside a response) aimed at Loyalists, from the final log and true roles. The pooled row pools plays, not shares.
- `allyReads`: At a challenger seat's first decision of its own turn, for each living seat that is not the Lord and not certain: When `identityAlly` says ally, add 1 to `total`, and to `right` when the true roles are on one side.

- [ ] **Step 4: Run it and see it pass, then try the command**

Run: `npx jest projects/sim/src/identityVersus.spec.ts`, then `npm run sim -- identity-versus 20 5-5 rule-based rule-based-v7 1`
Expected: PASS, then a table of three sides and three pooled rows with 0 unfinished.

- [ ] **Step 5: Commit**

```bash
git add projects/sim/src
git commit -m "feat(sim): identity-versus plays one side with a new bot"
```

---

### Task 6: Tune, Judge and Document

**Files:**
- Modify: `projects/bots/src/lib/role-weights.ts`, `docs/architecture/how-bots-decide.md`, `docs/architecture/bots-and-simulation.md`, `docs/deferrals.md`, the spec (a Results section)

**Interfaces:**
- Consumes: The `identity-versus` and `identity-balance` commands.

Run the seat counts as parallel processes, at most one per seat count, and long runs in the background.

- [ ] **Step 1: Tune on seeds 1 to 300**

Run for N in 5, 6, 7, 8: `npm run sim -- identity-versus 300 N rule-based rule-based-v7 1`

- Change one value at a time, in this order: `holdLoyal`, `ally`, the hostile table, the help table.
- Keep a change only when the pooled Lord side improves and no other side turns clearly worse.
- Stop after 12 trials at most. List every trial and its pooled result for the spec.
- If a tuned value breaks a spec that pins a starting value, update that spec to the tuned value.

- [ ] **Step 2: Judge once on seeds 10001 to 10500**

Run for N in 5, 6, 7, 8: `npm run sim -- identity-versus 500 N rule-based rule-based-v7 10001`

Pool the four runs, then check the design's gates:
1. Lord side: The low end of the pooled difference is above 0.
2. Rebels and Traitor: The high end of each pooled difference is not below 0.
3. `lordAimAtLoyalists`: Lower for the challenger, pooled.
4. `allyReads`: At least 80% right, pooled over all sides.
5. 0 unfinished games, and `npx jest projects/sim/src/leaks.spec.ts projects/sim/src/identity.spec.ts` passes.

If a gate fails, stop and report the numbers to the developer. Do not tune again on these seeds.

- [ ] **Step 3: Measure balance and speed**

Run `npm run sim -- identity-balance 500 N rule-based 10001` for N in 4 to 8. Then time `identity-balance 100 8` for `rule-based` and for `rule-based-v7`, one after the other with nothing else running, three times each.
Expected: 0 unfinished, and the median time per action at most 25% above `rule-based-v7`.

- [ ] **Step 4: Update the documents**

- **Spec:** A Results section with the final values, the trials, the gates and the balance table.
- **`how-bots-decide.md`:** Section 10 describes deals, evidence, thresholds and protecting the Lord; the policy table gains `rule-based-v7`; the "No protecting allies with Wuxie" limit names the Identity exception.
- **`bots-and-simulation.md`:** The new files, the command and the new sweep.
- **`deferrals.md`:**
  - Resolve "Identity bots infer roles only from the public log" for counts and responses, and "read an area attack on the Lord as hostile".
  - Refresh the balance entry with the new shares. Name 5-seat Rebels if they are under 15%.
  - Add: The Traitor does not yet weaken the stronger side.

- [ ] **Step 5: Run the full checks**

Run in parallel: `npm run verify` and `npm test`
Expected: Both pass.

- [ ] **Step 6: Commit**

```bash
git add docs projects/bots/src
git commit -m "feat(bots): tuned Identity role reading, with results and docs"
```
