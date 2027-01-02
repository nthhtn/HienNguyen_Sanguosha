// Turn flags the engine itself reads about the cards the turn owner uses.

// Set for the turn owner's next card with chosen targets: it is not resolved when played but by a PlayCardEffectsEffect
// queued after its triggers, so a trigger may rewrite its targets first (SetCardTargetsEffect). Cleared by the skill that set it.
export const REWRITE_TARGETS_FLAG = 'rewrite-card-targets';

// Set for the rest of the turn: the turn owner may not use a Tool (played, answered or converted).
export const NO_TOOLS_FLAG = 'no-tools';

// The turn counter (Turn.abilityUses) of how much a seat's hand limit is lowered until the turn ends, whoever lowered it.
// Raised by an IncrementEffect with scope 'turn'; read by handLimit.
export const handLimitLoweredKey = (seatId: string): string => `hand-limit-lowered:${seatId}`;

// Set for the rest of the turn: `seatId` may not use or play hand cards of `colour`, whoever barred them (handCardBarred).
export const colourBarredFlag = (seatId: string, colour: 'red' | 'black'): string => `colour-barred:${colour}:${seatId}`;
