import type { CardDefinition, ContentRegistry, GameState } from 'engine';
import { activeAbilities } from '../shared/abilities';

// The turn flag Wine sets: the next proactive Sha this turn deals 1 extra damage.
export const WINE_FLAG = 'wine';

// Wine: once a turn, with no target, boosts the next Sha you play this turn.
// As a rescue (only on yourself, in your own dying round) it does nothing
// itself: the dying window heals you, and no turn flag is set.
// Whether `seatId` can't use Wine as Wine (Forbid Drink: its Wine counts as a Sha).
const wineForbidden = (state: GameState, seatId: string, registry: ContentRegistry) =>
  activeAbilities(state, seatId, registry).some((a) => a.modifiers?.cannotUseAsSelf?.includes('wine'));

export const wineCard: CardDefinition = {
  id: 'wine',
  name: 'Wine',
  category: 'basic',
  legalPlayTargets: (state, ctx, registry) => ((state.turn.cardPlays?.['wine'] ?? 0) < 1 && !(registry && wineForbidden(state, ctx.seatId, registry)) ? [[]] : []),
  // Saving yourself in your own dying round is a use of Wine as Wine too.
  answerCondition: (state, _pending, seatId, registry) => !wineForbidden(state, seatId, registry),
  play: (_state, ctx) => (ctx.respondingTo ? [] : [{ kind: 'SetTurnFlagEffect', flag: WINE_FLAG }]),
};
