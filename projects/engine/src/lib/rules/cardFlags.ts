// Turn flags the engine itself reads about the cards the turn owner uses.

// Set for the turn owner's next card with chosen targets: it is not resolved when played but by a PlayCardEffectsEffect
// queued after its triggers, so a trigger may rewrite its targets first (SetCardTargetsEffect). Cleared by the skill that set it.
export const REWRITE_TARGETS_FLAG = 'rewrite-card-targets';

// Set for the rest of the turn: the turn owner may not use a Tool (played, answered or converted).
export const NO_TOOLS_FLAG = 'no-tools';
