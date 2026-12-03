import type { FastifyReply, FastifyRequest } from 'fastify';
import type { RoomCreated } from 'protocol';
import { CreateRoomBodySchema, JoinRoomBodySchema, RoomParamsSchema, RoomRulesSchema, SoloRoomBodySchema } from 'protocol/schemas';
import { RoomService } from '../rooms/roomService';
import { errorBody } from './errors';
import { signedIn } from './guard';
import { TypedApp } from './types';

const RULE_KEYS = new Set(Object.keys(RoomRulesSchema.properties));

// Fastify strips unknown keys only where a schema forbids them: inside
// `rules` (additionalProperties: false). That would hide a stale client's
// choice (an old `deck` key), so a rules key the server does not take is
// refused, as the socket refuses it. Unknown top-level keys are not stripped:
// the schema allows them, and the room service ignores them.
async function refuseUnknownRules(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const body: unknown = request.body;
  if (typeof body !== 'object' || body === null || !('rules' in body)) return;
  const { rules } = body;
  if (typeof rules !== 'object' || rules === null || Array.isArray(rules)) return; // the schema refuses it
  if (Object.keys(rules).some((key) => !RULE_KEYS.has(key))) await reply.code(400).send(errorBody('invalid_body'));
}

export function registerRoomRoutes(app: TypedApp, deps: { rooms: RoomService }): void {
  const { rooms } = deps;

  app.get('/api/rooms', { onRequest: signedIn }, async (request) => rooms.list(request.auth!.user));

  app.post('/api/rooms', { onRequest: signedIn, preValidation: refuseUnknownRules, schema: { body: CreateRoomBodySchema } }, async (request, reply) => {
    const created: RoomCreated = { id: await rooms.create(request.auth!.user, request.body) };
    return reply.code(201).send(created);
  });

  app.post('/api/rooms/solo', { onRequest: signedIn, preValidation: refuseUnknownRules, schema: { body: SoloRoomBodySchema } }, async (request, reply) => {
    const created: RoomCreated = { id: await rooms.createSolo(request.auth!.user, request.body) };
    return reply.code(201).send(created);
  });

  app.post('/api/rooms/:id/join', { onRequest: signedIn, schema: { params: RoomParamsSchema, body: JoinRoomBodySchema } }, async (request) => {
    await rooms.join(request.auth!.user, request.params.id, request.body.displayName);
    const joined: RoomCreated = { id: request.params.id };
    return joined;
  });

  app.get('/api/rooms/:id', { onRequest: signedIn, schema: { params: RoomParamsSchema } }, async (request) => rooms.snapshot(request.auth!.user, request.params.id));
}
