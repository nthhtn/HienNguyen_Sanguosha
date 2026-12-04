// Rule 6: whom to attack, reading the table. Higher is better; HOLD_FIRE = never attack.
export const TABLE_WEIGHTS = {
  leader: 1000, // a seat of the leading force
  kill: 500, // the hit would take the target to 0 HP
  perDanger: 20, // per point of the seat's danger (rule 4)
  threat: 30, // per hostile act aimed at the bot or an ally...
  threatCap: 3, // ...counting up to this many
  perHp: -10,
  seatOrder: -0.01, // the tiebreak
} as const;
