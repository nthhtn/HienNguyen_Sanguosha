import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ART_SET_CATALOG_TOKEN, ArtSets } from './art-sets.service';
import { fakeCatalog, soloCatalog } from './art-sets.testing';
import { BattlefieldBackgrounds } from './battlefield-background.service';
import { FEATURE_FLAGS, featureFlagsFor } from './feature-flags';
import { I18n } from './i18n/i18n.service';
import { MUSIC_PLAYER_FACTORY, MusicService, SoundEffects } from './music.service';
import { SettingsMenu } from './settings-menu';

describe('SettingsMenu', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    (document.querySelector('.cdk-overlay-container') as HTMLElement | null)?.replaceChildren();
    localStorage.clear();
  });

  async function render(dev = true, battlefield = true, catalog = fakeCatalog()): Promise<ComponentFixture<SettingsMenu>> {
    TestBed.configureTestingModule({
      imports: [SettingsMenu],
      providers: [
        { provide: ART_SET_CATALOG_TOKEN, useValue: catalog },
        { provide: FEATURE_FLAGS, useValue: featureFlagsFor(dev) },
        { provide: MUSIC_PLAYER_FACTORY, useValue: () => ({ loop: false, volume: 1, play: () => Promise.resolve(), pause: () => undefined }) },
      ],
    });
    TestBed.inject(BattlefieldBackgrounds).available.set(battlefield);
    const fixture = TestBed.createComponent(SettingsMenu);
    fixture.detectChanges();
    // The art sets load after start-up (a dynamic import); let them settle.
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    return fixture;
  }

  async function open(fixture: ComponentFixture<SettingsMenu>): Promise<HTMLElement[]> {
    (fixture.nativeElement.querySelector('button.settings-menu') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    return [...document.querySelectorAll('.settings-panel [mat-menu-item]')] as HTMLElement[];
  }

  // Opens a submenu from its item and returns the submenu's items.
  async function openSub(fixture: ComponentFixture<SettingsMenu>, trigger: string): Promise<HTMLButtonElement[]> {
    (document.querySelector(`.settings-panel .${trigger}`) as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    return [...document.querySelectorAll(`.${trigger}-panel button[mat-menu-item]`)] as HTMLButtonElement[];
  }

  const label = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

  it('is an icon button named Settings', async () => {
    const button = (await render()).nativeElement.querySelector('button.settings-menu') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Settings');
    expect(button.querySelector('mat-icon')!.textContent!.trim()).toBe('settings');
  });

  it('lists Battlefield, art set, music, sound effects, speed and language in that order when all are on', async () => {
    const items = await open(await render());
    expect(items.map((i) => [...i.classList].find((c) => c.startsWith('settings-')))).toEqual(['settings-battlefield', 'settings-art-set', 'settings-music', 'settings-effects', 'settings-speed', 'settings-language']);
    expect(items.map(label)).toEqual([
      expect.stringContaining('Battlefield'),
      expect.stringContaining('Art Set'),
      expect.stringContaining('Background Music'),
      expect.stringContaining('Sound Effect'),
      expect.stringContaining('Playback Speed'),
      expect.stringContaining('Language'),
    ]);
  });

  it('hides Battlefield when no battlefield is on screen, the art set while one set ships, and speed when playback settings are off', async () => {
    const items = await open(await render(false, false, soloCatalog()));
    expect(items.map((i) => [...i.classList].find((c) => c.startsWith('settings-')))).toEqual(['settings-music', 'settings-effects', 'settings-language']);
  });

  it('switches the music with its item, leaving the sound effects as they were', async () => {
    const fixture = await render();
    await open(fixture);
    (document.querySelector('.settings-panel .settings-music') as HTMLButtonElement).click();
    expect(TestBed.inject(MusicService).enabled()).toBe(false);
    expect(TestBed.inject(SoundEffects).enabled()).toBe(true);
  });

  it('switches the sound effects with their own item, leaving the music as it was', async () => {
    const fixture = await render();
    await open(fixture);
    const effects = document.querySelector('.settings-panel .settings-effects') as HTMLButtonElement;
    expect(effects.getAttribute('aria-checked')).toBe('true');
    effects.click();
    expect(TestBed.inject(SoundEffects).enabled()).toBe(false);
    expect(TestBed.inject(MusicService).enabled()).toBe(true);
  });

  it('remembers a battlefield choice', async () => {
    const fixture = await render();
    await open(fixture);
    const items = await openSub(fixture, 'settings-battlefield');
    expect(items.map(label)).toEqual(['Default', 'Background 1', 'Background 2', 'Background 3']);
    expect(items[0].getAttribute('aria-checked')).toBe('true');
    items[2].click();
    expect(TestBed.inject(BattlefieldBackgrounds).choice()).toBe('2');
    expect(localStorage.getItem('battlefield-background')).toBe('2');
  });

  it('changes the playback speed', async () => {
    const fixture = await render();
    await open(fixture);
    const items = await openSub(fixture, 'settings-speed');
    expect(items.length).toBeGreaterThan(1);
    expect(items.filter((i) => i.getAttribute('aria-checked') === 'true')).toHaveLength(1);
  });

  it('changes the language', async () => {
    const fixture = await render();
    await open(fixture);
    const items = await openSub(fixture, 'settings-language');
    expect(items.map(label)).toEqual(['Tiếng Việt', 'English']);
    items[0].click();
    await fixture.whenStable();
    expect(TestBed.inject(I18n).locale()).toBe('vi');
  });

  it('offers each art set with its coverage, marks the one in use and chooses another', async () => {
    const fixture = await render();
    await open(fixture);
    const items = await openSub(fixture, 'settings-art-set');
    expect(items.map(label)).toEqual([expect.stringContaining('Classic'), expect.stringContaining('Ink Wash')]);
    expect(label(items[0])).toContain('4/4 Generals');
    expect(label(items[1])).toContain('2/4 Generals');
    expect(items.map((i) => i.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    items[1].click();
    expect(TestBed.inject(ArtSets).global()).toBe('ink');
  });
});
