import type { ContentRegistry, Damage, DamageDealtEvent, Effect, GameState, GeneralOwner, SeatSavedEvent, SkillTrigger } from 'engine';
import { ask, hpOf, isLiving, on, skillStep } from './skills';

type AskUse = Extract<Effect, { kind: 'AskUseEffect' }>;

interface SurvivedDamageRule {
  // The step (SkillDefinition.onStep) Use leads to; its data has the damaged player as `seatId`. The reveal of a hidden
  // General comes before it, so the step must check its own condition again.
  step: string;
  condition(state: GameState, seatId: string, owner: GeneralOwner, registry: ContentRegistry): boolean;
}

// The damage that was the seat's last drop in HP; null when that was HP loss, or there was none.
export function lastDropDamage(state: GameState, seatId: string): Damage | null {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'HpLostEvent' && entry.seatId === seatId) return null;
    if (entry.kind === 'DamageDealtEvent' && entry.damage.target.seatId === seatId && entry.damage.amount > 0) return entry.damage;
  }
  return null;
}

// "After a player takes damage and survives, you may": asks the owner once per damage, whatever its amount. Right after
// the damage while the player is above 0 HP; after the rescue when it brought them to dying, and never when they die.
// The ask is dropped if its condition fails by the time its turn comes (the player died of something before it).
export function afterSurvivedDamage({ step, condition }: SurvivedDamageRule): SkillTrigger[] {
  const applies = (state: GameState, seatId: string, owner: GeneralOwner, registry: ContentRegistry) =>
    isLiving(state, seatId) && hpOf(state, seatId) > 0 && condition(state, seatId, owner, registry);
  const offer = (owner: GeneralOwner, seatId: string) => [ask(owner, [skillStep(owner, step, { seatId })], [], seatId)];
  return [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, { damage }, owner, registry) => damage.amount > 0 && applies(state, damage.target.seatId, owner, registry),
      effect: (_state, { damage }, owner) => offer(owner, damage.target.seatId),
    }),
    on<SeatSavedEvent>('after:SeatSavedEvent', {
      condition: (state, { seatId }, owner, registry) => !!lastDropDamage(state, seatId) && applies(state, seatId, owner, registry),
      effect: (_state, { seatId }, owner) => offer(owner, seatId),
    }),
    on<AskUse>('before:AskUseEffect', {
      condition: (state, asked, owner, registry) => {
        if (asked.owner.kind !== 'general' || asked.owner.seatId !== owner.seatId || asked.owner.slot !== owner.slot || asked.abilityId !== owner.skillId) return false;
        const offered = asked.effects.find((e) => e.kind === 'SkillStepEffect' && e.step === step);
        return !!offered && !applies(state, asked.targetSeatId!, owner, registry);
      },
      effect: () => [],
    }),
  ];
}
