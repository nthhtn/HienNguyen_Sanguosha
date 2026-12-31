import type { RoomListItem } from 'protocol';
import { vi } from '../i18n/vi';
import { makeTranslator } from '../i18n/translator';
import { canJoin, roomModeLabel, roomPackLabel, roomSetupLabel, roomStatusLabel, roomTitle } from './room-labels';

const room = (overrides: Partial<RoomListItem>): RoomListItem => ({
  id: 'r1',
  visibility: 'open',
  hostName: 'Ann',
  memberCount: 2,
  capacity: 4,
  status: 'lobby',
  youAreMember: false,
  modeId: 'guozhan',
  contentPackIds: ['kingdomWars'],
  ...overrides,
});

describe('room labels', () => {
  it('names the status the way the Rooms list shows it', () => {
    expect(roomStatusLabel(room({}))).toBe('Waiting for Players');
    expect(roomStatusLabel(room({ memberCount: 4 }))).toBe('Full');
    expect(roomStatusLabel(room({ status: 'playing', memberCount: 4 }))).toBe('In Progress');
  });

  it('offers Join only for a lobby with space', () => {
    expect(canJoin(room({}))).toBe(true);
    expect(canJoin(room({ memberCount: 4 }))).toBe(false);
    expect(canJoin(room({ status: 'playing' }))).toBe(false);
  });

  it('names a room by its host, and a solo room as Play vs Bots', () => {
    const r: RoomListItem = { id: 'r', visibility: 'open', hostName: 'Ann', memberCount: 1, capacity: 4, status: 'lobby', youAreMember: false, modeId: 'guozhan', contentPackIds: ['kingdomWars'] };
    expect(roomTitle(r)).toBe('Ann');
    expect(roomTitle({ ...r, hostName: null })).toBe('Room');
    expect(roomTitle({ ...r, visibility: 'solo', hostName: null })).toBe('Play vs Bots');
  });

  it('names modes and packs in English and Vietnamese, and never shows a raw id for an unknown one', () => {
    const viTr = makeTranslator(vi, 'vi');
    expect(roomModeLabel('guozhan')).toBe('Guozhan');
    expect(roomModeLabel('identity')).toBe('Identity');
    expect(roomPackLabel('kingdomWars')).toBe('Kingdom Wars');
    expect(roomPackLabel('identity')).toBe('Identity');
    expect(roomModeLabel('guozhan', viTr)).toBe('Quốc chiến');
    expect(roomPackLabel('kingdomWars', viTr)).toBe('Quốc chiến');
    expect(roomPackLabel('okf')).toBe('OKF');
    expect(roomPackLabel('okf', viTr)).toBe('Nhất Tướng Thành Danh');
    expect(roomPackLabel('god')).toBe('God Generals');
    expect(roomPackLabel('god', viTr)).toBe('Thần tướng');
    expect(roomModeLabel('hulao-gate')).toBe('Hulao Gate');
    expect(roomModeLabel('hulao-gate', viTr)).toBe('Hổ Lao Quan');
    expect(roomModeLabel('last-stand')).toBe('Last Stand');
    expect(roomPackLabel('extra_pack-1')).toBe('Extra Pack 1');
    expect(roomModeLabel('last-stand')).not.toContain('-');
  });

  it('names a room\'s setup as the mode and the pack, with the mode alone when the pack carries its name', () => {
    const viTr = makeTranslator(vi, 'vi');
    expect(roomSetupLabel({ modeId: 'guozhan', contentPackIds: ['kingdomWars'] })).toBe('Guozhan · Kingdom Wars');
    expect(roomSetupLabel({ modeId: 'guozhan', contentPackIds: ['identity'] })).toBe('Guozhan · Identity');
    expect(roomSetupLabel({ modeId: 'identity', contentPackIds: ['identity'] })).toBe('Identity');
    expect(roomSetupLabel({ modeId: 'guozhan', contentPackIds: ['kingdomWars'] }, viTr)).toBe('Quốc chiến');
    expect(roomSetupLabel({ modeId: 'identity', contentPackIds: [] })).toBe('Identity');
  });

  it('lists the add-on packs after the base pack', () => {
    const viTr = makeTranslator(vi, 'vi');
    expect(roomSetupLabel({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'strategicAdvantage'] })).toBe('Guozhan · Kingdom Wars + Strategic Advantage');
    expect(roomSetupLabel({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'formation'] })).toBe('Guozhan · Kingdom Wars + Formation');
    expect(roomSetupLabel({ modeId: 'guozhan', contentPackIds: ['kingdomWars', 'momentum'] })).toBe('Guozhan · Kingdom Wars + Momentum');
    expect(roomSetupLabel({ modeId: 'identity', contentPackIds: ['identity', 'okf'] })).toBe('Identity + OKF');
    expect(roomSetupLabel({ modeId: 'identity', contentPackIds: ['identity', 'okf', 'god'] })).toBe('Identity + OKF + God Generals');
    expect(roomPackLabel('strategicAdvantage', viTr)).toBe('Thế Bị Thiên');
    expect(roomPackLabel('formation', viTr)).toBe('Trận');
    expect(roomPackLabel('momentum', viTr)).toBe('Thế');
  });
});
