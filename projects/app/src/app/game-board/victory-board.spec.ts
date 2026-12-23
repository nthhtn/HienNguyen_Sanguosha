import { TestBed } from '@angular/core/testing';
import { LUBU_FLIPPED_MARK } from 'content';
import { GameResult, Kingdom } from 'engine';
import { FinalSeatView } from 'protocol';
import { I18n } from '../i18n/i18n.service';
import { VictoryBoard } from './victory-board';

const seat = (n: number, kingdom: Kingdom, allegiance: FinalSeatView['allegiance'], main: string | null, deputy: string | null, eliminated = false): FinalSeatView => ({
  seatId: `seat-${n}`, kingdom, allegiance, mainGeneralId: main, deputyGeneralId: deputy, eliminated, role: null,
});
const result = (over: Partial<GameResult> = {}): GameResult => ({ endedAt: 1, winningSeatIds: [], losingSeatIds: [], ...over });
const NAMES: Record<string, string> = { 'seat-0': 'Hing', 'seat-1': 'Bot An', 'seat-2': 'Bot Binh', 'seat-3': 'Bot Chi' };
const nameOf = (id: string) => NAMES[id] ?? id;

// Wei wins: Hing and a fallen Bot An for Wei, a fallen Bot Binh for Shu.
const weiSeats = [
  seat(0, 'Wei', 'kingdom', 'cao-cao', 'xiahou-dun'),
  seat(1, 'Wei', 'kingdom', 'xiahou-dun', 'cao-cao', true),
  seat(2, 'Shu', 'kingdom', 'liu-bei', null, true),
];
const weiResult = result({ winningKingdom: 'Wei', winningSeatIds: ['seat-0'], losingSeatIds: ['seat-2'] });

function render(seats: FinalSeatView[], res: GameResult, youSeatId: string | null = null) {
  const fixture = TestBed.createComponent(VictoryBoard);
  fixture.componentRef.setInput('seats', seats);
  fixture.componentRef.setInput('result', res);
  fixture.componentRef.setInput('youSeatId', youSeatId);
  fixture.componentRef.setInput('nameOf', nameOf);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function setReducedMotion(matches: boolean | undefined): void {
  if (matches === undefined) {
    delete (window as { matchMedia?: unknown }).matchMedia;
    return;
  }
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: jest.fn().mockImplementation((query: string) => ({ matches: matches && query.includes('reduce'), media: query })),
  });
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  localStorage.clear();
  setReducedMotion(undefined);
  jest.useRealTimers();
});

describe('VictoryBoard', () => {
  it('sets the cards per row on the columns wrapper from the number of columns (3 is 2 + 1, 4 is 2 + 2, 5 is 3 + 2, 6 is 3 + 3)', () => {
    const kingdoms: Kingdom[] = ['Wei', 'Shu', 'Wu', 'Qun'];
    const seatsFor = (n: number) => Array.from({ length: n }, (_, i) => seat(i, kingdoms[i % 4], 'kingdom', 'cao-cao', null, true));
    // Columns present: n Kingdoms (up to four), then Losing Ambitionist for 5 and the Winning one added for 6.
    const cases: [FinalSeatView[], number, string][] = [
      [seatsFor(3), 3, '2'],
      [seatsFor(4), 4, '2'],
      [[...seatsFor(4), seat(4, 'Qun', 'ambitionist', 'lu-bu', null, true)], 5, '3'],
      [[...seatsFor(4), seat(4, 'Qun', 'ambitionist', 'lu-bu', null, true), seat(5, 'Wei', 'ambitionist', 'cao-cao', null)], 6, '3'],
    ];
    for (const [seats, columns, perRow] of cases) {
      const res = columns === 6 ? result({ winningSeatIds: ['seat-5'] }) : result();
      const { el } = render(seats, res);
      expect(el.querySelectorAll('section.col').length).toBe(columns);
      expect(el.querySelector('.cols')?.getAttribute('data-k')).toBe(perRow);
    }
  });

  it('renders one column per group present, in order, with member names, General pairs and Survived or Fallen', () => {
    const { el } = render(weiSeats, weiResult);
    const cols = Array.from(el.querySelectorAll('section.col'));
    expect(cols.map((c) => c.getAttribute('data-f'))).toEqual(['Wei', 'Shu']);
    expect(text(cols[0].querySelector('.title'))).toBe('Wei');
    expect(text(cols[0].querySelector('.count'))).toBe('2 players');
    expect(text(cols[1].querySelector('.count'))).toBe('1 player');

    const rows = Array.from(cols[0].querySelectorAll('li.m'));
    expect(rows.map((r) => text(r.querySelector('.name')))).toEqual(['Hing', 'Bot An']);
    expect(text(rows[0].querySelector('.generals'))).toBe('Cao Cao · Xiahou Dun');
    expect(rows[0].classList).toContain('alive');
    expect(text(rows[0].querySelector('.state'))).toContain('Survived');
    expect(rows[1].classList).toContain('fallen');
    expect(text(rows[1].querySelector('.state'))).toContain('Fallen');
    // A missing Deputy General leaves only the Main General.
    expect(text(cols[1].querySelector('li.m .generals'))).toBe('Liu Bei');
    expect(el.querySelector('.cols')!.getAttribute('aria-label')).toBe('Final Standings');
    expect(el.querySelector('.cols')!.getAttribute('role')).toBe('group');
    // The glyphs are decoration: hidden from assistive tech, the words stay.
    const aliveGlyph = rows[0].querySelector('.state [aria-hidden="true"]');
    const fallenGlyph = rows[1].querySelector('.state [aria-hidden="true"]');
    expect(text(aliveGlyph)).toBe('✓');
    expect(text(fallenGlyph)).toBe('✕');
    expect(text(rows[0].querySelector('.state'))).toBe('✓ Survived');
    expect(text(rows[1].querySelector('.state'))).toBe('✕ Fallen');
  });

  it('shows a Winning Ambitionist column added after the reveal was scheduled for fewer columns', () => {
    jest.useFakeTimers();
    const { fixture, el } = render(weiSeats, weiResult);
    jest.advanceTimersByTime(3000);
    fixture.detectChanges();
    const six = [
      seat(0, 'Wei', 'ambitionist', 'cao-cao', 'xiahou-dun'),
      seat(1, 'Wei', 'kingdom', 'xiahou-dun', null, true),
      seat(2, 'Shu', 'kingdom', 'liu-bei', null, true),
      seat(3, 'Wu', 'kingdom', 'sun-quan', null, true),
      seat(4, 'Qun', 'kingdom', 'lu-bu', null, true),
      seat(5, 'Qun', 'ambitionist', 'zhen-ji', null, true),
    ];
    fixture.componentRef.setInput('seats', six);
    fixture.componentRef.setInput('result', result({ winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1', 'seat-2', 'seat-3', 'seat-4', 'seat-5'] }));
    fixture.detectChanges();
    const winner = el.querySelector('section.col[data-winning]');
    expect(text(winner?.querySelector('.title') ?? null)).toBe('Winning Ambitionist');
    expect(winner?.classList.contains('shown')).toBe(true);
    fixture.destroy();
  });

  it('lights only the winning column after the reveal and dims the rest', () => {
    jest.useFakeTimers();
    const { fixture, el } = render(weiSeats, weiResult);
    expect(el.querySelectorAll('.col.win').length).toBe(0);
    jest.advanceTimersByTime(3000);
    fixture.detectChanges();
    const win = el.querySelectorAll('.col.win');
    expect(win.length).toBe(1);
    expect(win[0].getAttribute('data-f')).toBe('Wei');
    expect(text(win[0].querySelector('.tag'))).toBe('Winners');
    expect(Array.from(el.querySelectorAll('.col:not(.win)')).every((c) => c.classList.contains('lose'))).toBe(true);
    expect(el.querySelector('.headline')!.getAttribute('data-force')).toBe('Wei');
    fixture.destroy();
  });

  it('a draw lights nothing and shows the draw headline', () => {
    jest.useFakeTimers();
    const seats = [seat(0, 'Wei', 'kingdom', 'cao-cao', null, true), seat(1, 'Shu', 'kingdom', 'liu-bei', null, true)];
    const { fixture, el } = render(seats, result({ losingSeatIds: ['seat-0', 'seat-1'] }));
    jest.advanceTimersByTime(3000);
    fixture.detectChanges();
    expect(el.querySelectorAll('.col.win').length).toBe(0);
    expect(el.querySelectorAll('.col.lose').length).toBe(0);
    expect(text(el.querySelector('.headline'))).toBe('Draw — No survivors.');
    expect(el.querySelector('.headline')!.hasAttribute('data-force')).toBe(false);
    expect(text(el.querySelector('.sub'))).toBe('Everyone fell at the same time.');
    fixture.destroy();
  });

  it('each headline kind reads as the Global Constraints say', () => {
    const kingdom = render(weiSeats, weiResult).el;
    expect(text(kingdom.querySelector('.headline'))).toBe('Wei wins!');
    expect(text(kingdom.querySelector('.sub'))).toBe('Every survivor played for Wei.');
    expect(text(kingdom.querySelector('.eyebrow'))).toBe('Game Over');

    const ambitionist = render(
      [seat(0, 'Qun', 'ambitionist', 'cao-cao', null), seat(1, 'Wei', 'kingdom', 'xiahou-dun', null, true)],
      result({ winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1'] }),
    ).el;
    expect(text(ambitionist.querySelector('.headline'))).toBe('Hing wins as the Ambitionist!');
    expect(ambitionist.querySelector('.headline')!.getAttribute('data-force')).toBe('Ambitionist');
    expect(text(ambitionist.querySelector('.sub'))).toBe('The last survivor, playing alone.');

    const lone = render(
      [seat(0, 'Shu', null, 'liu-bei', null), seat(1, 'Wei', 'kingdom', 'cao-cao', null, true)],
      result({ winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1'] }),
    ).el;
    expect(text(lone.querySelector('.headline'))).toBe('Hing wins!');
    expect(text(lone.querySelector('.sub'))).toBe('The last survivor.');

    const draw = render([seat(0, 'Wei', 'kingdom', 'cao-cao', null, true)], result()).el;
    expect(text(draw.querySelector('.headline'))).toBe('Draw — No survivors.');
  });

  it("tags only the viewer's seat as You", () => {
    const { el } = render(weiSeats, weiResult, 'seat-1');
    const tagged = Array.from(el.querySelectorAll('li.m')).filter((r) => r.querySelector('.you'));
    expect(tagged.map((r) => text(r.querySelector('.name')))).toEqual(['Bot An']);
    expect(text(tagged[0].querySelector('.you'))).toBe('You');

    const none = render(weiSeats, weiResult, null).el;
    expect(none.querySelectorAll('.you').length).toBe(0);
  });

  it('uses the plural label for two or more losing Ambitionists', () => {
    const one = render(
      [seat(0, 'Wei', 'kingdom', 'cao-cao', null), seat(1, 'Qun', 'ambitionist', 'liu-bei', null, true)],
      result({ winningKingdom: 'Wei', winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1'] }),
    ).el;
    expect(text(one.querySelector('.col[data-f="Ambitionist"] .title'))).toBe('Losing Ambitionist');

    const two = render(
      [seat(0, 'Wei', 'kingdom', 'cao-cao', null), seat(1, 'Qun', 'ambitionist', 'liu-bei', null, true), seat(2, 'Shu', 'ambitionist', 'xiahou-dun', null, true)],
      result({ winningKingdom: 'Wei', winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1', 'seat-2'] }),
    ).el;
    expect(text(two.querySelector('.col[data-f="Ambitionist"] .title'))).toBe('Losing Ambitionists');
  });

  it('re-renders names and labels when the language changes', async () => {
    const { fixture, el } = render(weiSeats, weiResult);
    expect(text(el.querySelector('.headline'))).toBe('Wei wins!');
    await TestBed.inject(I18n).setLocale('vi');
    fixture.detectChanges();
    expect(text(el.querySelector('.headline'))).toBe('Ngụy thắng!');
    expect(text(el.querySelector('section.col .title'))).toBe('Ngụy');
    expect(text(el.querySelector('li.m .generals'))).toBe('Tào Tháo · Hạ Hầu Đôn');
    fixture.destroy();
  });

  it('shows the end state at once under prefers-reduced-motion and leaves no timer running after destroy', () => {
    jest.useFakeTimers();
    setReducedMotion(true);
    const reduced = render(weiSeats, weiResult);
    expect(reduced.el.querySelectorAll('.col.win').length).toBe(1);
    expect(reduced.el.querySelectorAll('.col.lose').length).toBe(1);
    expect(reduced.el.querySelectorAll('.col.shown').length).toBe(2);
    expect(reduced.el.querySelector('.head.shown')).not.toBeNull();
    reduced.fixture.destroy();
    expect(jest.getTimerCount()).toBe(0);

    // With motion, a board closed mid-reveal leaves nothing behind.
    setReducedMotion(false);
    const moving = render(weiSeats, weiResult);
    expect(moving.el.querySelectorAll('.col.win').length).toBe(0);
    expect(jest.getTimerCount()).toBeGreaterThan(0);
    jest.advanceTimersByTime(600);
    moving.fixture.destroy();
    expect(jest.getTimerCount()).toBe(0);
  });

  describe('a Landlord result', () => {
    const roleSeat = (n: number, role: string, main: string, eliminated = false): FinalSeatView => ({
      seatId: `seat-${n}`, kingdom: 'Wei', allegiance: null, mainGeneralId: main, deputyGeneralId: null, eliminated, role,
    });
    const table = (fallen: readonly number[]) => [roleSeat(0, 'peasant', 'liu-bei', fallen.includes(0)), roleSeat(1, 'landlord', 'cao-cao', fallen.includes(1)), roleSeat(2, 'peasant', 'guan-yu', fallen.includes(2))];
    const landlordWin = result({ winningSide: 'landlord', winningSeatIds: ['seat-1'], losingSeatIds: ['seat-0', 'seat-2'] });
    const peasantWin = result({ winningSide: 'peasant', winningSeatIds: ['seat-0', 'seat-2'], losingSeatIds: ['seat-1'] });

    it('headlines the winning side with a sub line and marks its column', () => {
      const landlord = render(table([0, 2]), landlordWin).el;
      expect(text(landlord.querySelector('.headline'))).toBe('The Landlord Wins');
      expect(text(landlord.querySelector('.sub'))).not.toBe('');
      expect(Array.from(landlord.querySelectorAll('section.col .title')).map(text)).toEqual(['Landlord Side', 'Peasants']);
      expect(Array.from(landlord.querySelectorAll('section.col[data-winning] .title')).map(text)).toEqual(['Landlord Side']);
      const peasants = render(table([1]), peasantWin).el;
      expect(text(peasants.querySelector('.headline'))).toBe('The Peasants Win');
      expect(text(peasants.querySelector('.sub'))).not.toBe('');
      expect(Array.from(peasants.querySelectorAll('section.col[data-winning] .title')).map(text)).toEqual(['Peasants']);
    });

    it('speaks Vietnamese', async () => {
      await TestBed.inject(I18n).setLocale('vi');
      expect(text(render(table([0, 2]), landlordWin).el.querySelector('.headline'))).toBe('Địa chủ thắng');
      const peasants = render(table([1]), peasantWin).el;
      expect(text(peasants.querySelector('.headline'))).toBe('Nông dân thắng');
      expect(Array.from(peasants.querySelectorAll('section.col .title')).map(text)).toEqual(['Phe Địa chủ', 'Nông dân']);
    });
  });

  describe('a Hulao Gate result', () => {
    const roleSeat = (n: number, role: string, main: string, eliminated = false): FinalSeatView => ({
      seatId: `seat-${n}`, kingdom: 'Wei', allegiance: null, mainGeneralId: main, deputyGeneralId: null, eliminated, role,
    });
    const table = (lubuFallen: boolean) => [roleSeat(0, 'lubu', 'lu-bu', lubuFallen), roleSeat(1, 'vanguard', 'liu-bei'), roleSeat(2, 'center', 'guan-yu'), roleSeat(3, 'marshal', 'zhang-fei')];
    const lubuWin = result({ winningSide: 'lubu', winningSeatIds: ['seat-0'], losingSeatIds: ['seat-1', 'seat-2', 'seat-3'] });
    const allyWin = result({ winningSide: 'ally', winningSeatIds: ['seat-1', 'seat-2', 'seat-3'], losingSeatIds: ['seat-0'] });

    it('names the winning side in the headline and marks its column', () => {
      const lubu = render(table(false), lubuWin).el;
      expect(text(lubu.querySelector('.headline'))).toBe('Lü Bu Wins');
      expect(text(lubu.querySelector('.sub'))).not.toBe('');
      expect(Array.from(lubu.querySelectorAll('section.col[data-winning] .title')).map(text)).toEqual(['Lü Bu']);
      const allies = render(table(true), allyWin).el;
      expect(text(allies.querySelector('.headline'))).toBe('Allies Win');
      expect(Array.from(allies.querySelectorAll('section.col .title')).map(text)).toEqual(['Lü Bu', 'Allies']);
      expect(Array.from(allies.querySelectorAll('section.col[data-winning] .title')).map(text)).toEqual(['Allies']);
    });

    it('shows the picture of the form Lü Bu ended in, and no other seat with the same General changes', () => {
      const imgs = (seats: FinalSeatView[]) => Array.from(render(seats, lubuWin).el.querySelectorAll('li.m img')).map((i) => i.getAttribute('src') ?? '');
      const base = table(false);
      expect(imgs(base)[0]).toContain('hulao-lu-bu.webp');
      expect(imgs(base.map((s) => (s.role === 'lubu' ? { ...s, marks: { [LUBU_FLIPPED_MARK]: 1 } } : s)))[0]).toContain('hulao-lu-bu-enraged.webp');
      // The same General in a seat of another role, or outside Hulao Gate, keeps the normal art.
      expect(imgs([{ ...base[1], mainGeneralId: 'lu-bu', marks: { [LUBU_FLIPPED_MARK]: 1 } }])[0]).toContain('/lubu.webp');
      expect(imgs([{ ...base[1], mainGeneralId: 'lu-bu', role: null }])[0]).toContain('/lubu.webp');
    });

    it('labels the Allies in Retreat when Lü Bu wins, not Survived', async () => {
      const seats = table(false).map((s) => (s.role === 'lubu' ? s : { ...s, retreating: true }));
      const states = Array.from(render(seats, lubuWin).el.querySelectorAll('section.col')).map((col) => Array.from(col.querySelectorAll('.state')).map(text));
      expect(states[0]).toEqual([expect.stringContaining('Survived')]);
      expect(states[1]).toHaveLength(3);
      for (const s of states[1]) {
        expect(s).toContain('Retreat');
        expect(s).not.toContain('Survived');
      }
      await TestBed.inject(I18n).setLocale('vi');
      expect(Array.from(render(seats, lubuWin).el.querySelectorAll('section.col')[1].querySelectorAll('.state')).map(text)[0]).toContain('Hưu chỉnh');
    });

    it('speaks Vietnamese', async () => {
      await TestBed.inject(I18n).setLocale('vi');
      expect(text(render(table(false), lubuWin).el.querySelector('.headline'))).toBe('Lã Bố thắng');
      expect(text(render(table(true), allyWin).el.querySelector('.headline'))).toBe('Liên quân thắng');
    });
  });

  describe('an Identity result', () => {
    const roleSeat = (n: number, role: string, main: string, eliminated = false): FinalSeatView => ({
      seatId: `seat-${n}`, kingdom: 'Wei', allegiance: null, mainGeneralId: main, deputyGeneralId: null, eliminated, role,
    });
    // Hing is the Lord, Bot An the Loyalist, Bot Binh the Rebel, Bot Chi the Traitor.
    const table = (fallen: readonly number[]) => [
      roleSeat(0, 'lord', 'cao-cao', fallen.includes(0)),
      roleSeat(1, 'loyalist', 'xiahou-dun', fallen.includes(1)),
      roleSeat(2, 'rebel', 'liu-bei', fallen.includes(2)),
      roleSeat(3, 'traitor', 'guan-yu', fallen.includes(3)),
    ];
    const lordWin = result({ winningSide: 'lord', winningSeatIds: ['seat-0', 'seat-1'], losingSeatIds: ['seat-2', 'seat-3'] });
    const rebelWin = result({ winningSide: 'rebel', winningSeatIds: ['seat-2'], losingSeatIds: ['seat-0', 'seat-1', 'seat-3'] });
    const traitorWin = result({ winningSide: 'traitor', winningSeatIds: ['seat-3'], losingSeatIds: ['seat-0', 'seat-1', 'seat-2'] });

    it('a Rebels-only win, a Traitor-only win and a Lord-side win headline and subline correctly', () => {
      const lord = render(table([1, 2, 3]), lordWin).el;
      expect(text(lord.querySelector('.headline'))).toBe('The Lord Side Wins');
      expect(text(lord.querySelector('.sub'))).toBe('The Lord survived and every Rebel and the Traitor fell.');
      expect(Array.from(lord.querySelectorAll('section.col .title')).map(text)).toEqual(['Lord Side', 'Rebels', 'Traitor']);
      expect(Array.from(lord.querySelectorAll('section.col[data-winning] .title')).map(text)).toEqual(['Lord Side']);

      const rebels = render(table([0, 1, 3]), rebelWin).el;
      expect(text(rebels.querySelector('.headline'))).toBe('The Rebels Win');
      expect(text(rebels.querySelector('.sub'))).toBe('The Lord fell.');
      expect(Array.from(rebels.querySelectorAll('section.col[data-winning] .title')).map(text)).toEqual(['Rebels']);

      const traitor = render(table([0, 1, 2]), traitorWin).el;
      expect(text(traitor.querySelector('.headline'))).toBe('The Traitor Wins');
      expect(text(traitor.querySelector('.sub'))).toBe('The Traitor stood last, after the Lord fell.');
      expect(Array.from(traitor.querySelectorAll('section.col[data-winning] .title')).map(text)).toEqual(['Traitor']);
    });

    it('a Rebels-only win, a Traitor-only win and a Lord-side win headline and subline correctly in Vietnamese', async () => {
      await TestBed.inject(I18n).setLocale('vi');
      const lord = render(table([1, 2, 3]), lordWin).el;
      expect(text(lord.querySelector('.headline'))).toBe('Phe Chủ công thắng');
      expect(text(lord.querySelector('.sub'))).toBe('Chủ công sống sót, mọi Phản tặc và Nội gián đều trận vong.');
      expect(Array.from(lord.querySelectorAll('section.col .title')).map(text)).toEqual(['Phe Chủ công', 'Phản tặc', 'Nội gián']);
      const rebels = render(table([0, 1, 3]), rebelWin).el;
      expect(text(rebels.querySelector('.headline'))).toBe('Phản tặc thắng');
      expect(text(rebels.querySelector('.sub'))).toBe('Chủ công đã trận vong.');
      const traitor = render(table([0, 1, 2]), traitorWin).el;
      expect(text(traitor.querySelector('.headline'))).toBe('Nội gián thắng');
      expect(text(traitor.querySelector('.sub'))).toBe('Nội gián đứng đến cuối cùng, sau khi Chủ công trận vong.');
      expect(Array.from(traitor.querySelectorAll('li.m .role-name')).map(text)).toEqual(['Chủ công', 'Trung thần', 'Phản tặc', 'Nội gián']);
    });

    it('every member shows its role, the Lord with its mark, and the viewer is tagged You', () => {
      const { el } = render(table([1, 2, 3]), lordWin, 'seat-2');
      const rows = Array.from(el.querySelectorAll('li.m'));
      expect(rows.map((r) => [text(r.querySelector('.name')), text(r.querySelector('.role-name'))])).toEqual([
        ['Hing', 'Lord'], ['Bot An', 'Loyalist'], ['Bot Binh', 'Rebel'], ['Bot Chi', 'Traitor'],
      ]);
      expect(rows.map((r) => r.querySelector('.lord-mark') !== null)).toEqual([true, false, false, false]);
      expect(rows.filter((r) => r.querySelector('.you')).map((r) => text(r.querySelector('.name')))).toEqual(['Bot Binh']);
      // A dead winner stays in the winning column, marked Fallen.
      const winners = el.querySelector('section.col[data-winning]')!;
      expect(Array.from(winners.querySelectorAll('li.m')).map((r) => [text(r.querySelector('.name')), text(r.querySelector('.state'))])).toEqual([
        ['Hing', '✓ Survived'], ['Bot An', '✕ Fallen'],
      ]);
    });

    it('a Guozhan result renders exactly as before, with no role on any member', () => {
      const { el } = render(weiSeats, weiResult);
      expect(el.querySelectorAll('app-role-badge').length).toBe(0);
      expect(Array.from(el.querySelectorAll('section.col .title')).map(text)).toEqual(['Wei', 'Shu']);
    });
  });
});
