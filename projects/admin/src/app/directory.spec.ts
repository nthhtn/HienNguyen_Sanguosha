import { TestBed } from '@angular/core/testing';
import type { AdminUserRow } from 'protocol';
import { AdminApi } from './api';
import { Directory } from './directory';

const user = (id: string): AdminUserRow => ({ id, displayName: `User ${id}`, kind: 'registered', email: null, createdAt: 0, lastSeenAt: 0, games: 0, wins: 0, losses: 0, eliminated: 0, noResult: 0, soloGames: 0, onlineGames: 0, currentStreak: 0, bestStreak: 0, winRate: null });
const NAMES = { 'cao-cao': { en: 'Cao Cao', vi: 'Tào Tháo', image: '/images/cao-cao.jpg' } };

describe('Directory', () => {
  const api = { generalNames: jest.fn() };

  function create() {
    TestBed.configureTestingModule({ providers: [{ provide: AdminApi, useValue: api }] });
    return TestBed.inject(Directory);
  }
  beforeEach(() => api.generalNames.mockReset().mockResolvedValue(NAMES));

  it('finds the user with that id, and nothing for another', () => {
    const directory = create();
    directory.users.set([user('a'), user('b')]);
    expect(directory.find('b')?.displayName).toBe('User b');
    expect(directory.find('zzz')).toBeUndefined();
  });

  it('loads the General names, and keeps what it had when the request fails', async () => {
    const directory = create();
    await directory.loadNames();
    expect(directory.names()).toEqual(NAMES);
    api.generalNames.mockRejectedValue(new Error('down'));
    await directory.loadNames();
    expect(directory.names()).toEqual(NAMES);
  });

  it('clears the users and the names', async () => {
    const directory = create();
    directory.users.set([user('a')]);
    await directory.loadNames();
    directory.clear();
    expect(directory.users()).toEqual([]);
    expect(directory.names()).toEqual({});
  });
});
