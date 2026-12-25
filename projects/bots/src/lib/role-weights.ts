import type { IdentityRole } from 'content';
import type { ActKind } from './role-evidence';

// Every number of the Identity role reading (docs/superpowers/specs/2026-12-25-identity-bot-role-reading-design.md).

type FactorTable = Record<IdentityRole, Partial<Record<IdentityRole, number>>>;

// How well an act fits a pair of roles: actor's role, then target's role. Above 1 fits, below 1 does not. Never 0, so
// no act makes a role certain. A pair that cannot exist is left out and counts 1.
export const ROLE_FACTORS: Record<ActKind, FactorTable> = {
  hostile: {
    lord: { loyalist: 0.6, rebel: 1.5, traitor: 1.2 }, // the Lord guesses too, so his attacks say little
    loyalist: { lord: 0.1, loyalist: 0.4, rebel: 2, traitor: 1.5 },
    rebel: { lord: 3, loyalist: 1.5, rebel: 0.4, traitor: 1 },
    traitor: { lord: 0.4, loyalist: 1, rebel: 1.5 }, // he guards the Lord until the final duel
  },
  help: {
    lord: { loyalist: 2, rebel: 0.4, traitor: 0.8 },
    loyalist: { lord: 3, loyalist: 2, rebel: 0.3, traitor: 0.8 },
    rebel: { lord: 0.1, loyalist: 0.3, rebel: 3, traitor: 0.8 },
    traitor: { lord: 2, loyalist: 0.8, rebel: 0.5 },
  },
};

export const ROLE_READING = {
  actCap: 3, // the same actor, target and kind of act counts at most this often
  ally: 0.7, // a seat is an ally from this chance of being on the bot's side
  holdLoyal: 0.18, // the Lord's side holds fire on a seat from this chance of being a Loyalist...
  provokedHoldLoyal: 0.5, // ...or from this one, once the seat attacked the Lord or the bot
  rebelTargetsLoyal: 0.5, // a Rebel attacks a seat other than the Lord from this chance of being a Loyalist
  rebelTerm: 300, // score per chance of Rebel, for the Lord's side and the Traitor
  traitorTerm: 150, // score per chance of Traitor, for the Lord's side: Rebels first
  loyalTerm: 300, // score per chance of Loyalist, for a Rebel
} as const;
