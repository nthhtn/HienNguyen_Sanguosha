import type { Effect, SkillDefinition } from 'engine';
import type { GeneralSkillSet } from './types';
import type { GeneralOwner } from 'engine';
import { choiceOf, on, used } from '../shared/skills';
import { abilityKey } from '../shared/steps';
import { SHA_FLAGS } from '../shared/queries';

// The OKF 2012 Generals' skills (OKF 2012 rules specs in docs/superpowers/specs/). Every skill acts for the `owner`
// the engine passes in, as the OKF 2011 ones do.

type DrawPhase = Extract<Effect, { kind: 'DrawPhaseEffect' }>;
const setFlags = (...flags: string[]) => flags.map((flag) => ({ kind: 'SetTurnFlagEffect' as const, flag }));

// Galloping General (Cao Zhang, may, once per Draw Phase): at his Draw Phase draw, pick 1 extra card and no Sha for the
// turn (playing or answering), or 1 fewer card with 1 extra Sha and no range limit; or neither. The pick is one choice
// (the decline option lets the draw go ahead), so it is not an `atDrawPhase` ask followed by a second window.
export const gallopingGeneral: SkillDefinition = {
  id: 'galloping-general',
  triggers: [
    on<DrawPhase>('before:DrawPhaseEffect', {
      condition: (_state, draw, owner) => draw.seatId === owner.seatId && draw.count > 0 && !(draw.acted ?? []).includes(abilityKey(owner)),
      effect: (state, draw, owner) => {
        const passed: DrawPhase = { ...draw, acted: [...(draw.acted ?? []), abilityKey(owner)] };
        const general = owner as GeneralOwner;
        return [
          choiceOf(state, general, {
            verb: 'pick',
            options: [
              { id: 'galloping-more', shows: { kind: 'label', text: 'Draw 1 More Card, No Sha' }, effects: [used(general, 'more'), ...setFlags(SHA_FLAGS.none, SHA_FLAGS.noAnswer), { ...passed, count: passed.count + 1 }] },
              { id: 'galloping-less', shows: { kind: 'label', text: 'Draw 1 Fewer Card, Extra Sha' }, effects: [used(general, 'less'), ...setFlags(SHA_FLAGS.extraPlay, SHA_FLAGS.anyDistance), { ...passed, count: passed.count - 1 }] },
              { id: 'decline', shows: { kind: 'decline' }, effects: [passed] },
            ],
          }),
        ];
      },
    }),
  ],
};

export const OKF_2012_GENERALS: GeneralSkillSet[] = [{ id: 'cao-zhang', skills: [gallopingGeneral] }];
