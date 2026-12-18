import { Type } from '@sinclair/typebox';
import { DISPLAY_NAME_MAX } from '../limits';

// Shape checks only. The server checks the seat count against its limits and
// normalizes the name, so it can answer with a specific error code.
const DisplayName = Type.String({ maxLength: DISPLAY_NAME_MAX * 4 });

export const SeatCountSchema = Type.Integer({ minimum: 0, maximum: 100 });
// The engine's GameRules. Unknown keys never reach the store: the socket
// refuses them, and Fastify strips them from HTTP bodies.
// `landlord` is the Landlord mode's choice: the host plays the Landlord, or the engine picks at random.
export const RoomRulesSchema = Type.Object(
  { firstRevealDraw: Type.Optional(Type.Boolean()), landlord: Type.Optional(Type.Union([Type.Literal('host'), Type.Literal('random')])) },
  { additionalProperties: false }
);
// A game mode or content pack id: letters, digits and hyphens. The server checks it against its registries.
const ContentId = '^[a-zA-Z][a-zA-Z0-9-]*$';
export const ModeIdSchema = Type.String({ minLength: 1, maxLength: 40, pattern: ContentId });
export const ContentPackIdsSchema = Type.Array(Type.String({ minLength: 1, maxLength: 40, pattern: ContentId }), { minItems: 1, maxItems: 8 });
export const RoomIdSchema = Type.String({ pattern: '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' });
export const RoomParamsSchema = Type.Object({ id: RoomIdSchema });

export const CreateRoomBodySchema = Type.Object({ seatCount: SeatCountSchema, rules: RoomRulesSchema, displayName: DisplayName, modeId: Type.Optional(ModeIdSchema), contentPackIds: Type.Optional(ContentPackIdsSchema) });
export const JoinRoomBodySchema = Type.Object({ displayName: DisplayName });
