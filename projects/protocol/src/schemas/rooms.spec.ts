import { Value } from '@sinclair/typebox/value';
import { CreateRoomBodySchema, JoinRoomBodySchema, RoomParamsSchema, RoomRulesSchema } from './index';
import type { RoomStoredRules } from '../rooms';

describe('room schemas', () => {
  it('accepts a create-room body', () => {
    expect(Value.Check(CreateRoomBodySchema, { seatCount: 4, rules: { firstRevealDraw: true }, displayName: 'Ann' })).toBe(true);
    expect(Value.Check(CreateRoomBodySchema, { seatCount: 4, rules: {}, displayName: 'Ann' })).toBe(true);
  });

  it('refuses a fractional seat count or a missing field', () => {
    expect(Value.Check(CreateRoomBodySchema, { seatCount: 4.5, rules: {}, displayName: 'Ann' })).toBe(false);
    expect(Value.Check(CreateRoomBodySchema, { seatCount: 4, displayName: 'Ann' })).toBe(false);
  });

  it('refuses unknown rule keys and non-boolean rule values', () => {
    expect(Value.Check(RoomRulesSchema, { firstRevealDraw: true, extra: 1 })).toBe(false);
    expect(Value.Check(RoomRulesSchema, { firstRevealDraw: 'yes' })).toBe(false);
  });

  it('a create body with modeId and contentPackIds validates', () => {
    expect(Value.Check(CreateRoomBodySchema, { seatCount: 5, rules: {}, displayName: 'Ann', modeId: 'identity', contentPackIds: ['standard', 'extra-1'] })).toBe(true);
  });

  it('a body with no modeId validates (Guozhan default)', () => {
    expect(Value.Check(CreateRoomBodySchema, { seatCount: 4, rules: {}, displayName: 'Ann' })).toBe(true);
  });

  it('a rules object with a deck key is refused', () => {
    expect(Value.Check(RoomRulesSchema, { deck: 'kingdomWars' })).toBe(false);
  });

  it('refuses a landlord rule: the lobby sides decide the Landlord', () => {
    const body = { seatCount: 3, rules: {}, displayName: 'Ann', modeId: 'landlord' };
    expect(Value.Check(CreateRoomBodySchema, { ...body, rules: { landlord: 'host' } })).toBe(false);
    expect(Value.Check(CreateRoomBodySchema, { ...body, rules: { landlord: 'random' } })).toBe(false);
  });

  it('refuses a lubuSeatId rule like landlordSeatId: the lobby sides decide who plays Lu Bu', () => {
    const body = { seatCount: 6, rules: {}, displayName: 'Ann', modeId: 'hulao-gate' };
    expect(Value.Check(CreateRoomBodySchema, { ...body, rules: { landlordSeatId: 'seat-0' } })).toBe(false);
    expect(Value.Check(CreateRoomBodySchema, { ...body, rules: { lubuSeatId: 'seat-0' } })).toBe(false);
  });

  it('a stored room keeps lubuSeatId beside landlordSeatId', () => {
    const stored: RoomStoredRules = { landlordSeatId: 'seat-0', lubuSeatId: 'seat-1' };
    expect(stored.lubuSeatId).toBe('seat-1');
  });

  it('an empty contentPackIds or a pack id with spaces is refused', () => {
    const body = { seatCount: 4, rules: {}, displayName: 'Ann' };
    expect(Value.Check(CreateRoomBodySchema, { ...body, contentPackIds: [] })).toBe(false);
    expect(Value.Check(CreateRoomBodySchema, { ...body, contentPackIds: ['has space'] })).toBe(false);
    expect(Value.Check(CreateRoomBodySchema, { ...body, modeId: 'bad mode' })).toBe(false);
  });

  it('requires a display name to join', () => {
    expect(Value.Check(JoinRoomBodySchema, {})).toBe(false);
    expect(Value.Check(JoinRoomBodySchema, { displayName: 'Bo' })).toBe(true);
  });

  it('accepts only a uuid as a room id', () => {
    expect(Value.Check(RoomParamsSchema, { id: '5b0d6c1e-2f43-4a8e-9a57-0c7d0c4f8e21' })).toBe(true);
    expect(Value.Check(RoomParamsSchema, { id: 'room-1' })).toBe(false);
  });
});
