import { TestBed } from '@angular/core/testing';
import { Action, SeatGenerals } from 'engine';
import { SeatAvatar } from './seat-avatar';
import { provideFakeArtSets } from '../art-sets.testing';
import { AvatarSkill } from './avatar-skills';

function render(generals: SeatGenerals): HTMLElement {
  const fixture = TestBed.createComponent(SeatAvatar);
  fixture.componentRef.setInput('generals', generals);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const half = (el: HTMLElement, slot: 'main' | 'deputy') => el.querySelector(`.half[data-slot="${slot}"]`) as HTMLButtonElement;
const src = (h: Element) => (h.querySelector('img') as HTMLImageElement | null)?.getAttribute('src') ?? null;

describe('SeatAvatar', () => {
  afterEach(() => document.querySelector('.cdk-overlay-container')?.replaceChildren());

  it('puts the Main General on the left and the Deputy on the right, in one frame', () => {
    const el = render({
      main: { generalDefinitionId: 'guan-yu', revealed: true },
      deputy: { generalDefinitionId: 'zhang-fei', revealed: true },
    });
    const halves = [...el.querySelectorAll('.frame > .half')];
    expect(halves.map((h) => h.getAttribute('data-slot'))).toEqual(['main', 'deputy']);
    expect(src(halves[0])).toBe('/images/generals/skins/classic/shu/guanyu.webp');
    expect(src(halves[1])).toBe('/images/generals/skins/classic/shu/zhangfei.webp');
    expect(half(el, 'main').querySelector('.caption')!.textContent!.trim()).toBe('Guan Yu');
    expect(half(el, 'deputy').querySelector('.caption')!.textContent!.trim()).toBe('Zhang Fei');
  });

  it('shows the card back and “Hidden” for another seat’s hidden General, keeping Main left (Review Focus 1)', () => {
    const el = render({
      main: { generalDefinitionId: 'hidden', revealed: false },
      deputy: { generalDefinitionId: 'zhao-yun', revealed: true },
    });
    expect(src(half(el, 'main'))).toBe('/images/generals/special/hidden.jpg');
    expect(half(el, 'main').querySelector('.caption')!.textContent!.trim()).toBe('Hidden');
    expect(src(half(el, 'deputy'))).toBe('/images/generals/skins/classic/shu/zhaoyun.webp');
    expect(el.textContent).not.toContain('hidden');
  });

  it('shows your own hidden General’s real art, dimmed, with an eye-off mark (Review Focus 2)', () => {
    const el = render({
      main: { generalDefinitionId: 'cao-cao', revealed: false },
      deputy: { generalDefinitionId: 'zhen-ji', revealed: true },
    });
    const main = half(el, 'main');
    expect(src(main)).toBe('/images/generals/skins/classic/wei/caocao.webp');
    expect(main.classList).toContain('own-hidden');
    expect(main.querySelector('mat-icon')!.textContent!.trim()).toBe('visibility_off');
    expect(main.querySelector('.caption')!.textContent!.trim()).toBe('Cao Cao (hidden)');
    expect(half(el, 'deputy').classList).not.toContain('own-hidden');
  });

  it('renders a captioned placeholder, not a broken image, for a General with no art (Review Focus 3)', () => {
    const el = render({
      main: { generalDefinitionId: 'no-such-general', revealed: true },
      deputy: { generalDefinitionId: 'zhen-ji', revealed: true },
    });
    const main = half(el, 'main');
    expect(main.querySelector('img')).toBeNull();
    expect(main.querySelector('.placeholder')).not.toBeNull();
    expect(main.querySelector('.caption')!.textContent!.trim()).toBe('No Such General');
  });

  it('falls back to the captioned placeholder when a portrait fails to load (e.g. card back not crawled)', () => {
    const fixture = TestBed.createComponent(SeatAvatar);
    fixture.componentRef.setInput('generals', {
      main: { generalDefinitionId: 'hidden', revealed: false },
      deputy: { generalDefinitionId: 'zhao-yun', revealed: true },
    });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    half(el, 'main').querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(half(el, 'main').querySelector('img')).toBeNull();
    expect(half(el, 'main').querySelector('.placeholder')).not.toBeNull();
    expect(half(el, 'main').querySelector('.caption')!.textContent!.trim()).toBe('Hidden');
    expect(src(half(el, 'deputy'))).toBe('/images/generals/skins/classic/shu/zhaoyun.webp');
  });

  it('opens the General’s info from a known half, and nothing from another seat’s hidden half (Review Focus 4)', async () => {
    const el = render({
      main: { generalDefinitionId: 'hidden', revealed: false },
      deputy: { generalDefinitionId: 'guan-yu', revealed: true },
    });
    expect(half(el, 'main').disabled).toBe(true);
    half(el, 'main').click();
    await new Promise((r) => setTimeout(r));
    expect(document.querySelector('.cdk-overlay-container app-general-info-dialog')).toBeNull();

    expect(half(el, 'deputy').getAttribute('aria-label')).toBe('Info: Guan Yu');
    half(el, 'deputy').click();
    await new Promise((r) => setTimeout(r));
    const info = document.querySelector('.cdk-overlay-container app-general-info-dialog')!;
    expect(info.textContent).toContain('Fighting Saint');
  });

  it('passes the seat’s gained skills on its General to the details window', async () => {
    const fixture = TestBed.createComponent(SeatAvatar);
    fixture.componentRef.setInput('generals', { main: { generalDefinitionId: 'cao-cao', revealed: true } });
    fixture.componentRef.setInput('gainedSkills', [{ slot: 'main', skillId: 'soar' }, { slot: 'main', skillId: 'domineer' }, { slot: 'main', skillId: 'kingdomWars:bold-resolve', ofPlayer: true }]);
    fixture.detectChanges();
    half(fixture.nativeElement, 'main').click();
    await new Promise((r) => setTimeout(r));
    const info = document.querySelector('.cdk-overlay-container app-general-info-dialog')!;
    expect(info.textContent).toContain('Soar');
    expect(info.textContent).toContain('Domineer');
    expect(info.textContent).not.toContain('Bold Resolve');
  });

  it('shows skill buttons under each half; a disabled one when not offered; clicking one emits its action', () => {
    const use: Action = { kind: 'UseSkillAction', seatId: 'seat-0', owner: { kind: 'general', seatId: 'seat-0', slot: 'main', skillId: 'reconsider' } };
    const skills: AvatarSkill[] = [
      { slot: 'main', skillId: 'reconsider', label: 'Reconsider', action: use },
      { slot: 'deputy', skillId: 'kindness', label: 'Kindness', action: null },
    ];
    const fixture = TestBed.createComponent(SeatAvatar);
    fixture.componentRef.setInput('generals', { main: { generalDefinitionId: 'sun-quan', revealed: true }, deputy: { generalDefinitionId: 'liu-bei', revealed: true } });
    fixture.componentRef.setInput('skills', skills);
    const emitted: Action[] = [];
    fixture.componentInstance.useSkill.subscribe((a) => emitted.push(a));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const main = el.querySelector('.skill-column[data-slot="main"] button.skill') as HTMLButtonElement;
    const deputy = el.querySelector('.skill-column[data-slot="deputy"] button.skill') as HTMLButtonElement;
    expect(main.textContent!.trim()).toBe('Reconsider');
    expect(deputy.disabled).toBe(true);
    main.click();
    expect(emitted).toEqual([use]);
  });

  it('shows no skill row without skills', () => {
    const el = render({ main: { generalDefinitionId: 'guan-yu', revealed: true }, deputy: { generalDefinitionId: 'zhang-fei', revealed: true } });
    expect(el.querySelector('.skills')).toBeNull();
  });

});

describe('SeatAvatar art sets', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: provideFakeArtSets() });
  });
  afterEach(() => localStorage.clear());

  it('shows the art set the viewer chose, and classic where the set lacks the General', () => {
    localStorage.setItem('art-set', 'ink');
    const el = render({ main: { generalDefinitionId: 'guan-yu', revealed: true }, deputy: { generalDefinitionId: 'zhang-fei', revealed: true } });
    expect(src(half(el, 'main'))).toBe('/images/generals/skins/ink/shu/guanyu.webp');
    expect(src(half(el, 'deputy'))).toBe('/images/generals/skins/classic/shu/zhangfei.webp');
  });

  it('keeps the shared card back for a face-down General in every set', () => {
    localStorage.setItem('art-set', 'ink');
    const el = render({ main: { generalDefinitionId: 'hidden', revealed: false }, deputy: { generalDefinitionId: 'guan-yu', revealed: true } });
    expect(src(half(el, 'main'))).toBe('/images/generals/special/hidden.jpg');
  });

  it('a one-General seat shows one portrait and no Deputy slot', () => {
    const fixture = TestBed.createComponent(SeatAvatar);
    fixture.componentRef.setInput('generals', { main: { generalDefinitionId: 'guan-yu', revealed: true } });
    fixture.componentRef.setInput('skills', [{ slot: 'main', skillId: 'wusheng', label: 'Warrior Saint', action: null }] satisfies AvatarSkill[]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.frame > .half')).toHaveLength(1);
    expect(el.querySelectorAll('.skill-column')).toHaveLength(1);
    expect(el.querySelector('[data-slot="deputy"]')).toBeNull();
  });

  it('a masked one-General seat shows the card back', () => {
    const el = render({ main: { generalDefinitionId: 'hidden', revealed: false } });
    expect(el.querySelectorAll('.frame > .half')).toHaveLength(1);
    expect(src(half(el, 'main'))).toBe('/images/generals/special/hidden.jpg');
  });
});

it('shows a Soldier by name, and tells the details window whom he stands in for', async () => {
  const el = render({
    main: { generalDefinitionId: 'guan-yu', revealed: true },
    deputy: { generalDefinitionId: 'kingdomWars:soldier-wei-male', revealed: true, removed: 'kingdomWars:zhang-liao' },
  });
  expect(half(el, 'deputy').querySelector('.caption')!.textContent!.trim()).toBe('Soldier');
  half(el, 'deputy').click();
  await new Promise((r) => setTimeout(r));
  expect(document.querySelector('.cdk-overlay-container app-general-info-dialog')!.textContent).toContain('Stands in for Zhang Liao, who was removed.');
  document.querySelector('.cdk-overlay-container')?.replaceChildren();
});
