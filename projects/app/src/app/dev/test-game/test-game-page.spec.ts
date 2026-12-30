import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GameService } from '../../game.service';
import { I18n } from '../../i18n/i18n.service';
import { PlaybackSpeed } from '../../playback-speed.service';
import { DevIndex } from '../dev-index';
import { DEV_ROUTES } from '../dev-routes';
import { TestGamePage } from './test-game-page';

const KEY = 'dev.testLineUp';
const IDENTITY = {
  modeId: 'identity',
  addOnPackIds: [],
  seats: [
    { role: 'rebel', main: 'zhang-fei', deputy: null },
    { role: 'lord', main: 'cao-cao', deputy: null },
    { role: 'rebel', main: 'zhao-yun', deputy: null },
    { role: 'traitor', main: 'lu-bu', deputy: null },
  ],
};

function open() {
  const fixture = TestBed.createComponent(TestGamePage);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const click = (selector: string) => {
    el.querySelector<HTMLElement>(selector)!.click();
    fixture.detectChanges();
  };
  const boxes = () => [...el.querySelectorAll<HTMLInputElement>('app-general-picker input')].map((i) => i.value);
  return { fixture, el, click, boxes };
}

describe('test game page', () => {
  let game: GameService;
  beforeEach(async () => {
    localStorage.clear();
    jest.useFakeTimers();
    await TestBed.configureTestingModule({ imports: [TestGamePage, DevIndex], providers: [provideRouter([])] }).compileComponents();
    TestBed.inject(PlaybackSpeed).speed.set('instant');
    game = TestBed.inject(GameService);
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    localStorage.clear();
  });

  const seated = () => game.state()!.seats.map((s) => s.generals!.main.generalDefinitionId);

  it('is linked from the index and routed before the scenarios', () => {
    const index = TestBed.createComponent(DevIndex);
    index.detectChanges();
    expect((index.nativeElement as HTMLElement).querySelector('a[href="/preview/test-game"]')).not.toBeNull();
    const paths = DEV_ROUTES.map((r) => r.path);
    expect(paths.indexOf('preview/test-game')).toBeGreaterThanOrEqual(0);
    expect(paths.indexOf('preview/test-game')).toBeLessThan(paths.indexOf('preview/:scenarioId'));
  });

  it('starts with four Random Guozhan pairs, and offers every mode', () => {
    const { el, boxes } = open();
    expect(el.querySelectorAll('.row')).toHaveLength(4);
    expect(boxes()).toEqual(Array(8).fill('Random'));
    expect([...el.querySelectorAll('.modes mat-button-toggle')].map((t) => t.textContent!.trim())).toEqual(['Guozhan', 'Identity', 'Landlord', 'Hulao Gate']);
  });

  it('a mode change shows its roles and seats, and is remembered', () => {
    const { el, click } = open();
    click('.modes mat-button-toggle:nth-child(4) button');
    expect(el.querySelectorAll('.row')).toHaveLength(4);
    expect(el.querySelectorAll('mat-select')).toHaveLength(4);
    expect(el.querySelectorAll('app-general-picker')).toHaveLength(3);
    expect(JSON.parse(localStorage.getItem(KEY)!).modeId).toBe('hulao-gate');
  });

  it('picks a General from the searchable list', () => {
    localStorage.setItem(KEY, JSON.stringify({ ...IDENTITY, seats: IDENTITY.seats.map((s) => ({ ...s, main: null })) }));
    const { fixture, el, boxes } = open();
    const input = el.querySelector<HTMLInputElement>('app-general-picker input')!;
    input.dispatchEvent(new Event('focusin'));
    input.value = 'lu bu';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    jest.advanceTimersByTime(100);
    fixture.detectChanges();
    const options = [...document.querySelectorAll<HTMLElement>('mat-option')];
    expect(options.map((o) => o.textContent!.trim().split(/\s{2,}/)[0])).toHaveLength(2);
    options[1].click();
    fixture.detectChanges();
    expect(JSON.parse(localStorage.getItem(KEY)!).seats[0].main).toBe('lu-bu');
    expect(boxes()[0]).toMatch(/^L[uü] Bu$/);
  });

  it('lists name matches before the Generals of a Force that matches', () => {
    localStorage.setItem(KEY, JSON.stringify({ ...IDENTITY, addOnPackIds: ['okf'] }));
    const { fixture, el } = open();
    const input = el.querySelector<HTMLInputElement>('app-general-picker input')!;
    input.dispatchEvent(new Event('focusin'));
    input.value = 'wu';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const names = [...document.querySelectorAll<HTMLElement>('mat-option')].slice(1).map((o) => o.firstChild!.textContent!.trim().toLowerCase());
    const matches = names.map((n) => n.includes('wu'));
    expect(matches).toContain(false);
    expect(matches.lastIndexOf(true)).toBeLessThan(matches.indexOf(false));
  });

  it('plays the saved line-up on the real board; Restart deals again and Change Line-Up returns to it', () => {
    localStorage.setItem(KEY, JSON.stringify(IDENTITY));
    const { el, click, boxes } = open();
    const named = boxes();
    click('.start');
    expect(el.querySelector('app-game-board')).not.toBeNull();
    expect(seated()).toEqual(['zhang-fei', 'cao-cao', 'zhao-yun', 'lu-bu']);
    expect(game.state()!.seats.map((s) => s.role)).toEqual(['rebel', 'lord', 'rebel', 'traitor']);
    const first = game.gameNumber();
    expect(game.botThinkingSeatId()).toBe('seat-1');
    click('.restart');
    expect(game.gameNumber()).toBe(first + 1);
    expect(seated()).toEqual(['zhang-fei', 'cao-cao', 'zhao-yun', 'lu-bu']);
    click('.change');
    expect(el.querySelector('app-game-board')).toBeNull();
    expect(game.state()).toBeNull();
    expect(boxes()).toEqual(named);
    jest.runOnlyPendingTimers();
    expect(game.lastError()).toBeNull();
  });

  it('leaving the page takes its game with it, and leaves another game alone', () => {
    const other = open();
    game.startGame(4, 1, [''], undefined, 'guozhan');
    other.fixture.destroy();
    expect(game.state()).not.toBeNull();
    const { fixture, click } = open();
    click('.start');
    fixture.destroy();
    expect(game.state()).toBeNull();
  });

  it.each(['{', '7', '{"modeId":"identity"}', '{"modeId":"nope","seats":[null,{"main":3}]}'])('falls back when the stored line-up is junk: %s', (junk) => {
    localStorage.setItem(KEY, junk);
    const { el, click } = open();
    expect(el.querySelectorAll('.row').length).toBeGreaterThan(0);
    click('.start');
    expect(game.state()).not.toBeNull();
  });

  it('reads in Vietnamese', async () => {
    await TestBed.inject(I18n).setLocale('vi');
    const { el, boxes } = open();
    expect(el.querySelector('h1')!.textContent).toBe('Ván thử nghiệm');
    expect(boxes()[0]).toBe('Ngẫu nhiên');
    expect(el.querySelector('.seat')!.textContent).toBe('Bạn');
  });
});
