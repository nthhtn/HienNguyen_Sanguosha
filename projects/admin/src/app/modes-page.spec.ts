import { TestBed } from '@angular/core/testing';
import type { AdminModeTotal } from 'protocol';
import { AdminApi, ApiError } from './api';
import { ModesPage } from './modes-page';

const text = (el: Element | null | undefined) => el!.textContent!.replace(/\s+/g, ' ').trim();
const mode = (deck: string, games: number, players: number, wins: number, losses: number): AdminModeTotal => ({ deck, games, players, wins, losses, winRate: wins + losses === 0 ? null : wins / (wins + losses) });
const DATA = [mode('identity', 2, 1, 1, 1), mode('kingdomWars', 5, 3, 4, 2), mode('mystery', 1, 1, 0, 0)];

describe('ModesPage', () => {
  const api = { modes: jest.fn() };

  async function create(locale: 'en' | 'vi' = 'en') {
    localStorage.setItem('admin.locale', locale);
    TestBed.configureTestingModule({ providers: [{ provide: AdminApi, useValue: api }] });
    const fixture = TestBed.createComponent(ModesPage);
    fixture.detectChanges();
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    return { el: fixture.nativeElement as HTMLElement, settle };
  }
  const rows = (el: HTMLElement) => [...el.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map(text));
  const header = (el: HTMLElement, label: string) => [...el.querySelectorAll('thead th button')].find((b) => text(b) === label) as HTMLButtonElement;
  const modeButton = (el: HTMLElement, label: string) => [...el.querySelectorAll('.modes button')].find((b) => text(b) === label) as HTMLButtonElement;

  beforeEach(() => api.modes.mockReset().mockResolvedValue(DATA));
  afterEach(() => localStorage.clear());

  it('lists the modes with name, Games, Players, Wins, Losses and Win Rate, most games first', async () => {
    const { el } = await create();
    expect(text(el.querySelector('h2'))).toBe('Modes');
    expect([...el.querySelectorAll('thead th')].map(text)).toEqual(['Mode', 'Games', 'Players', 'Wins', 'Losses', 'Win Rate']);
    expect(rows(el)).toEqual([
      ['Kingdom Wars', '5', '3', '4', '2', '67%'],
      ['Identity', '2', '1', '1', '1', '50%'],
      ['mystery', '1', '1', '0', '0', '—'],
    ]);
    expect(api.modes).toHaveBeenCalledWith('all');
  });

  it('shows an unknown deck as its raw id (Review Focus 4)', async () => {
    const { el } = await create();
    expect(rows(el)[2][0]).toBe('mystery');
  });

  it('refetches with the mode when the filter changes, and the rows follow', async () => {
    const { el, settle } = await create();
    api.modes.mockResolvedValue([mode('kingdomWars', 1, 1, 1, 0)]);
    modeButton(el, 'Online').click();
    await settle();
    expect(api.modes).toHaveBeenLastCalledWith('online');
    expect(modeButton(el, 'Online').getAttribute('aria-pressed')).toBe('true');
    expect(rows(el)).toEqual([['Kingdom Wars', '1', '1', '1', '0', '100%']]);
  });

  it('sorts by each column, and a second click reverses it', async () => {
    const { el, settle } = await create();
    const names = () => rows(el).map((r) => r[0]);
    header(el, 'Mode').click();
    await settle();
    expect(names()).toEqual(['Identity', 'Kingdom Wars', 'mystery']);
    header(el, 'Mode').click();
    await settle();
    expect(names()).toEqual(['mystery', 'Kingdom Wars', 'Identity']);
    header(el, 'Players').click();
    await settle();
    expect(names()[0]).toBe('Kingdom Wars');
    header(el, 'Win Rate').click();
    await settle();
    expect(names()).toEqual(['Kingdom Wars', 'Identity', 'mystery']);
    expect(el.querySelector('thead th[aria-sort="descending"]')).not.toBeNull();
  });

  it('shows the note about how wins and losses are counted, and the empty state', async () => {
    const full = await create();
    expect(text(full.el.querySelector('.note'))).toBe("Wins and losses count every human player's result, so a game with several people adds several");
    TestBed.resetTestingModule();
    api.modes.mockResolvedValue([]);
    const empty = await create();
    expect(text(empty.el.querySelector('.empty'))).toBe('No finished games yet');
    expect(empty.el.querySelector('table')).toBeNull();
  });

  it('shows its error, and no table', async () => {
    api.modes.mockRejectedValue(new ApiError('internal', 'Boom', 500));
    const { el } = await create();
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
    expect(el.querySelector('table')).toBeNull();
  });

  it('is in Vietnamese', async () => {
    const { el } = await create('vi');
    expect(text(el.querySelector('h2'))).toBe('Chế độ chơi');
    expect([...el.querySelectorAll('thead th')].map(text)).toEqual(['Chế độ', 'Số ván', 'Người chơi', 'Thắng', 'Thua', 'Tỷ lệ thắng']);
    expect(rows(el)[0][0]).toBe('Quốc chiến');
    expect(rows(el)[1][0]).toBe('Vương triều chiến');
  });
});
