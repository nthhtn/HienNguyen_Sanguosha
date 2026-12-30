import { ART_SET_CATALOG_TOKEN } from './art-sets.service';
import { fakeCatalog, soloCatalog } from './art-sets.testing';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { Me } from 'protocol';
import { App } from './app';
import { AuthService } from './auth/auth.service';
import { FEATURE_FLAGS } from './feature-flags';
import { DISPLAY_MODE_OVERRIDE } from './display-mode-override';
import { Layout } from './layout.service';
import { LibraryMode } from './library/library-mode';
import { MUSIC_PLAYER_FACTORY } from './music.service';

const me = signal<Me | null>(null);
const loaded = signal(true);
const fakeAuth = {
  me,
  loaded,
  isRegistered: computed(() => me()?.kind === 'registered'),
  load: jest.fn(async () => me()),
  signOut: jest.fn(async () => me.set(null)),
};

describe('App', () => {
  beforeEach(async () => {
    me.set(null);
    loaded.set(true);
    fakeAuth.signOut.mockClear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        { provide: AuthService, useValue: fakeAuth },
        // jsdom can't play media; a silent stand-in player.
        { provide: MUSIC_PLAYER_FACTORY, useValue: () => ({ loop: false, volume: 1, play: () => Promise.resolve(), pause: () => undefined }) },
        provideRouter([
          { path: 'setup', children: [] },
          { path: 'game', children: [] },
          { path: 'play', children: [] },
          { path: 'tutorial', children: [] },
          { path: 'rooms', children: [] },
          { path: 'my-games', children: [] },
          { path: 'preview', children: [] },
          { path: 'sign-in', children: [] },
          { path: 'sign-up', children: [] },
          { path: 'device-info', children: [] },
          { path: 'wiki/identity/:page', children: [] },
          { path: 'wiki/kingdom-wars/:page', children: [] },
          { path: 'wiki/rules', children: [] },
          { path: 'wiki/art-sets', children: [] },
          { path: 'wiki/rules/:page', children: [] },
        ]),
      ],
    }).compileComponents();
  });

  afterEach(() => (document.querySelector('.cdk-overlay-container') as HTMLElement | null)?.replaceChildren());

  async function render(url = '/setup') {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl(url);
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('marks the page with its layout so every screen follows one rule', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 852 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 393 });
    await render();
    expect(document.documentElement.dataset['layout']).toBe('phone');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 768 });
  });

  it('puts the Settings menu in the bar, with the playback speed when playback settings are on', async () => {
    const { el } = await render();
    expect(el.querySelector('mat-toolbar app-settings-menu button.settings-menu')).not.toBeNull();
    expect(el.querySelector('mat-toolbar app-language-switcher')).toBeNull();
    expect(el.querySelector('mat-toolbar button.sound-menu')).toBeNull();
    expect(el.querySelector('mat-toolbar button.nav-battlefield')).toBeNull();
    expect(el.querySelector('mat-toolbar button.playback-speed')).toBeNull();
  });

  describe('with test-only features off', () => {
    beforeEach(() => TestBed.overrideProvider(FEATURE_FLAGS, { useValue: { playOffline: false, playbackSettings: false, phoneBoard: false, tutorial: true } }));

    it('keeps the Tutorial link, which runs on this device whether or not offline play is on', async () => {
      const { el } = await render('/rooms');
      expect(el.querySelector('a.nav-tutorial')).not.toBeNull();
    });

    it('hides the Tutorial link when the Tutorial is off', async () => {
      TestBed.overrideProvider(FEATURE_FLAGS, { useValue: { playOffline: false, playbackSettings: false, phoneBoard: false, tutorial: false } });
      const { el } = await render('/rooms');
      expect(el.querySelector('a.nav-tutorial')).toBeNull();
    });

    it('hides Play Offline and labels the online link Play', async () => {
      const { el } = await render('/rooms');
      expect(el.querySelector('a.nav-play')).toBeNull();
      expect(el.querySelector('a.nav-online .label')!.textContent).toBe('Play');
    });
  });

  it('puts Preview, Art Set, Settings and the account on the right, in that order', async () => {
    const { el, fixture } = await render();
    // The art sets load after start-up (a dynamic import); let them settle.
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    const right = ['a.nav-preview', 'button.nav-art-sets', 'app-settings-menu', 'a.sign-in, button.account'].map((selector) => el.querySelector(selector)!);
    for (let i = 1; i < right.length; i++) {
      expect(right[i - 1].compareDocumentPosition(right[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(el.querySelector('span.spacer')!.compareDocumentPosition(right[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('should render title', async () => {
    const { el } = await render();
    expect(el.querySelector('mat-toolbar h1')?.textContent).toContain('Sanguosha');
  });

  it('links Play to /play, highlighted on the play screens', async () => {
    const { el, fixture } = await render('/setup');
    const play = el.querySelector('a.nav-play') as HTMLAnchorElement;
    expect(play.getAttribute('href')).toBe('/play');
    expect(play.classList).toContain('active');
    await TestBed.inject(Router).navigateByUrl('/wiki/identity/generals');
    fixture.detectChanges();
    expect(play.classList).not.toContain('active');
    expect(el.querySelector('button.nav-library')!.classList).toContain('active');
  });

  it('has five items in the bar: Play Offline, Play Online, Wiki, Art Sets and Tutorial, each with an icon', async () => {
    const { el } = await render();
    const items = [...el.querySelectorAll('nav.nav > a, nav.nav > button')];
    expect(items.map((i) => [i.querySelector('.label')!.textContent, i.querySelector('mat-icon')!.textContent])).toEqual([
      ['Play Offline', 'play_arrow'],
      ['Play Online', 'public'],
      ['Wiki', 'menu_book'],
      ['Art Sets', 'collections'],
      ['Tutorial', 'school'],
    ]);
  });

  async function openLibrary(fixture: { detectChanges(): void; whenStable(): Promise<unknown> }, el: HTMLElement): Promise<HTMLAnchorElement[]> {
    (el.querySelector('nav.nav button.nav-library') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    return [...document.querySelectorAll('.mat-mdc-menu-panel a[mat-menu-item]')] as HTMLAnchorElement[];
  }

  it('has a Wiki menu with Rules first, then Basic Cards, Equipment, Tools and Generals, linking to the remembered mode', async () => {
    localStorage.removeItem('library-mode');
    const { el, fixture } = await render();
    // The Library service loads after start-up (a dynamic import); let it settle.
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    let items = await openLibrary(fixture, el);
    expect(items.map((a) => [a.textContent!.trim(), a.getAttribute('href')])).toEqual([
      ['Rules', '/wiki/rules/overview'],
      ['Basic Cards', '/wiki/kingdom-wars/basic'],
      ['Equipment', '/wiki/kingdom-wars/equipment'],
      ['Tools', '/wiki/kingdom-wars/tools'],
      ['Generals', '/wiki/kingdom-wars/generals'],
    ]);
    TestBed.inject(LibraryMode).remember('identity');
    fixture.detectChanges();
    items = [...document.querySelectorAll('.mat-mdc-menu-panel a[mat-menu-item]')] as HTMLAnchorElement[];
    expect(items.map((a) => a.getAttribute('href'))).toEqual(['/wiki/rules/identity/overview', '/wiki/identity/basic', '/wiki/identity/equipment', '/wiki/identity/tools', '/wiki/identity/generals']);
    localStorage.removeItem('library-mode');
  });

  describe('art sets', () => {
    it('links to the Art Sets page from the toolbar beside Wiki, with one set and with two', async () => {
      for (const catalog of [soloCatalog(), fakeCatalog()]) {
        TestBed.resetTestingModule();
        await TestBed.configureTestingModule({
          imports: [App],
          providers: [
            { provide: AuthService, useValue: fakeAuth },
            { provide: MUSIC_PLAYER_FACTORY, useValue: () => ({ loop: false, volume: 1, play: () => Promise.resolve(), pause: () => undefined }) },
            { provide: ART_SET_CATALOG_TOKEN, useValue: catalog },
            provideRouter([{ path: 'setup', children: [] }, { path: 'wiki/art-sets', children: [] }, { path: 'wiki/rules', children: [] }]),
          ],
        }).compileComponents();
        const { el } = await render();
        const link = el.querySelector('a.nav-art-page') as HTMLAnchorElement;
        expect(link.getAttribute('href')).toBe('/wiki/art-sets');
        expect(link.getAttribute('aria-label')).toBe('Art Sets');
        const items = [...el.querySelectorAll('nav.nav > a, nav.nav > button')];
        expect(items[items.indexOf(el.querySelector('button.nav-library')!) + 1]).toBe(link);
      }
    });

    it('marks the Art Sets link current on the Art Sets page', async () => {
      const { el } = await render('/wiki/art-sets');
      const link = el.querySelector('a.nav-art-page') as HTMLAnchorElement;
      expect(link.getAttribute('aria-current')).toBe('page');
      expect(link.classList).toContain('active');
    });

  });

  it('links Online to /rooms, highlighted on the online screens', async () => {
    const { el, fixture } = await render('/rooms');
    const online = el.querySelector('a.nav-online') as HTMLAnchorElement;
    expect(online.getAttribute('href')).toBe('/rooms');
    expect(online.getAttribute('aria-label')).toBe('Play Online');
    expect(online.classList).toContain('active');
    expect(online.getAttribute('aria-current')).toBe('page');
    expect(el.querySelector('a.nav-play')!.classList).not.toContain('active');
    await TestBed.inject(Router).navigateByUrl('/setup');
    fixture.detectChanges();
    expect(online.classList).not.toContain('active');
  });

  it('has a Preview link as the first item on the right side of the bar, highlighted on the preview pages', async () => {
    const { el, fixture } = await render('/preview');
    const preview = el.querySelector('a.nav-preview') as HTMLAnchorElement;
    expect(preview.getAttribute('href')).toBe('/preview');
    expect(preview.getAttribute('aria-label')).toBe('Preview');
    expect(preview.getAttribute('title')).toBe('Preview');
    expect(preview.textContent!.trim()).toBe('science');
    expect(preview.querySelector('.label')).toBeNull();
    expect(preview.classList).toContain('active');
    expect(preview.previousElementSibling!.classList).toContain('spacer');
    await TestBed.inject(Router).navigateByUrl('/setup');
    fixture.detectChanges();
    expect(preview.classList).not.toContain('active');
  });

  it('keeps Online highlighted on My Games', async () => {
    const { el } = await render('/my-games');
    expect(el.querySelector('a.nav-online')!.classList).toContain('active');
  });

  it('marks Wiki active on Generals, card and Rules pages but not on Art Sets', async () => {
    const { el, fixture } = await render();
    const library = el.querySelector('nav.nav button.nav-library') as HTMLButtonElement;
    expect(library.getAttribute('aria-label')).toBe('Wiki');
    for (const [url, active] of [['/wiki/rules/turn', true], ['/wiki/kingdom-wars/tools', true], ['/wiki/identity/basic', true], ['/wiki/art-sets', false], ['/setup', false]] as const) {
      await TestBed.inject(Router).navigateByUrl(url);
      fixture.detectChanges();
      expect([url, library.classList.contains('active')]).toEqual([url, active]);
    }
  });

  it('has a Tutorial link, highlighted on the Tutorial page', async () => {
    const { el, fixture } = await render();
    const link = el.querySelector('nav.nav a.nav-tutorial') as HTMLAnchorElement;
    expect(link.querySelector('.label')!.textContent).toBe('Tutorial');
    expect(link.getAttribute('aria-label')).toBe('Tutorial');
    expect(link.getAttribute('href')).toBe('/tutorial');
    expect(link.classList).not.toContain('active');
    await TestBed.inject(Router).navigateByUrl('/tutorial');
    fixture.detectChanges();
    expect(link.classList).toContain('active');
    expect(link.getAttribute('aria-current')).toBe('page');
  });

  it('sits on the left, straight after the title, with no side panel', async () => {
    const { el } = await render();
    const title = el.querySelector('mat-toolbar h1')!;
    expect(title.nextElementSibling!.matches('nav.nav')).toBe(true);
    expect(el.querySelector('aside.side-nav')).toBeNull();
    expect(el.querySelector('button.nav-toggle')).toBeNull();
  });

  it('marks the current page for screen readers', async () => {
    const { el, fixture } = await render('/setup');
    expect(el.querySelector('a.nav-play')!.getAttribute('aria-current')).toBe('page');
    await TestBed.inject(Router).navigateByUrl('/wiki/identity/basic');
    fixture.detectChanges();
    expect(el.querySelector('a.nav-play')!.getAttribute('aria-current')).toBeNull();
    const items = await openLibrary(fixture, el);
    expect(items.filter((a) => a.getAttribute('aria-current') === 'page').map((a) => a.textContent!.trim())).toEqual(['Basic Cards']);
  });

  it('icon buttons have accessible names (Review Focus 4)', async () => {
    const { el } = await render();
    expect(el.querySelector('a.nav-play')!.getAttribute('aria-label')).toBe('Play Offline');
    expect(el.querySelector('button.nav-library')!.getAttribute('aria-label')).toBe('Wiki');
    expect(el.querySelector('a.nav-art-page')!.getAttribute('aria-label')).toBe('Art Sets');
    expect(el.querySelector('button.settings-menu')!.getAttribute('aria-label')).toBe('Settings');
  });

  it('loads who is signed in on start', async () => {
    fakeAuth.load.mockClear();
    await render();
    expect(fakeAuth.load).toHaveBeenCalledTimes(1);
  });

  it('shows Sign In when nobody is signed in', async () => {
    const { el } = await render();
    expect(el.querySelector('a.sign-in')?.textContent).toContain('Sign In');
    expect(el.querySelector('button.account')).toBeNull();
  });

  it('names the Sign In link for screen readers, since its label can be hidden on narrow screens', async () => {
    const { el } = await render();
    expect(el.querySelector('a.sign-in')!.getAttribute('aria-label')).toBe('Sign In');
  });

  it('shows nothing for the account until the first answer arrives', async () => {
    loaded.set(false);
    const { el } = await render();
    expect(el.querySelector('a.sign-in')).toBeNull();
    expect(el.querySelector('button.account')).toBeNull();
  });

  it("shows the signed-in user's name, and Sign Out signs out and goes to Setup", async () => {
    me.set({ id: 'u1', kind: 'registered', displayName: 'Ann', email: 'ann@example.com' });
    const { fixture, el } = await render('/wiki/identity/generals');
    const account = el.querySelector('button.account') as HTMLButtonElement;
    expect(account.textContent).toContain('Ann');
    account.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const signOut = document.querySelector('.cdk-overlay-container button.sign-out') as HTMLButtonElement;
    expect(signOut.textContent).toContain('Sign Out');
    signOut.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fakeAuth.signOut).toHaveBeenCalled();
    expect(TestBed.inject(Router).url).toBe('/setup');
    expect(el.querySelector('a.sign-in')).not.toBeNull();
  });

  it('offers Create Account to a guest', async () => {
    me.set({ id: 'u2', kind: 'guest', displayName: 'Guest' });
    const { fixture, el } = await render();
    (el.querySelector('button.account') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const overlay = document.querySelector('.cdk-overlay-container') as HTMLElement;
    expect(overlay.textContent).toContain('Playing as a guest');
    expect(overlay.querySelector('a.create-account')?.textContent).toContain('Create Account');
    expect(overlay.querySelector('a.profile-link')).toBeNull();
  });

  it('links the account menu to Profile for a registered player', async () => {
    me.set({ id: 'u1', kind: 'registered', displayName: 'Ann', email: 'ann@example.com' });
    const { fixture, el } = await render();
    (el.querySelector('button.account') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const link = document.querySelector('.cdk-overlay-container a.profile-link') as HTMLAnchorElement;
    expect(link.textContent).toContain('Profile');
    expect(link.getAttribute('href')).toBe('/profile');
  });

  it('has no toolbar while the phone board is open, and the drawer still opens', async () => {
    TestBed.overrideProvider(FEATURE_FLAGS, { useValue: { playOffline: true, playbackSettings: true, phoneBoard: true, tutorial: true } });
    TestBed.overrideProvider(DISPLAY_MODE_OVERRIDE, { useValue: 'fullscreen' });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 915 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 412 });
    try {
      const { fixture, el } = await render();
      const layout = TestBed.inject(Layout);
      layout.setBoardOpen(true);
      fixture.detectChanges();
      expect(el.querySelector('mat-toolbar')).toBeNull();
      layout.openNav();
      fixture.detectChanges();
      expect(el.querySelector('.nav-drawer')).not.toBeNull();
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 768 });
    }
  });

  describe('on a phone', () => {
    function resizeTo(width: number, height: number): void {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
    }
    beforeEach(() => resizeTo(852, 393));
    afterEach(() => resizeTo(1024, 768));

    async function openDrawer() {
      const rendered = await render();
      (rendered.el.querySelector('button.nav-menu') as HTMLButtonElement).click();
      rendered.fixture.detectChanges();
      return { ...rendered, drawer: rendered.el.querySelector('.nav-drawer') as HTMLElement };
    }

    it('shows the menu button, the title, Art Set and Settings in the bar, and no links', async () => {
      const { el, fixture } = await render();
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
      const artSet = el.querySelector('mat-toolbar button.nav-art-sets')!;
      expect(artSet.compareDocumentPosition(el.querySelector('mat-toolbar button.settings-menu')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(el.querySelector('button.nav-menu')!.getAttribute('aria-label')).toBe('Menu');
      expect(el.querySelector('mat-toolbar h1')?.textContent).toContain('Sanguosha');
      expect(el.querySelector('mat-toolbar button.settings-menu')).not.toBeNull();
      expect(el.querySelector('mat-toolbar app-language-switcher')).toBeNull();
      expect(el.querySelector('nav.nav')).toBeNull();
      expect(el.querySelector('mat-toolbar a.sign-in')).toBeNull();
      expect(el.querySelector('.nav-drawer')).toBeNull();
    });

    it('has no menu button on a wide screen', async () => {
      resizeTo(1366, 768);
      const { el } = await render();
      expect(el.querySelector('button.nav-menu')).toBeNull();
      expect(el.querySelector('a[href="/device-info"]')).toBeNull();
    });

    it('opens a drawer with Play, Online, the Wiki links, Art Sets and Tutorial', async () => {
      localStorage.removeItem('library-mode');
      const { drawer } = await openDrawer();
      const hrefs = [...drawer.querySelectorAll('a')].map((a) => a.getAttribute('href'));
      expect(hrefs.slice(0, 10)).toEqual([
        '/play',
        '/rooms',
        '/wiki/rules/overview',
        '/wiki/kingdom-wars/basic',
        '/wiki/kingdom-wars/equipment',
        '/wiki/kingdom-wars/tools',
        '/wiki/kingdom-wars/generals',
        '/wiki/art-sets',
        '/tutorial',
        '/preview',
      ]);
      expect(drawer.textContent).toContain('Play Online');
      expect(drawer.querySelector('.drawer-heading.drawer-library')!.textContent).toContain('Wiki');
      expect(drawer.querySelector('.drawer-playback-speed')).toBeNull();
      expect(drawer.querySelector('.drawer-battlefield')).toBeNull();
    });

    it('links to the Art Sets page from the drawer', async () => {
      const { drawer } = await openDrawer();
      const link = drawer.querySelector('a.drawer-art-page') as HTMLAnchorElement;
      expect(link.getAttribute('href')).toBe('/wiki/art-sets');
      expect(link.textContent).toContain('Art Sets');
    });

    it('marks the current page in the drawer', async () => {
      const rendered = await render('/wiki/rules/turn');
      (rendered.el.querySelector('button.nav-menu') as HTMLButtonElement).click();
      rendered.fixture.detectChanges();
      await rendered.fixture.whenStable();
      rendered.fixture.detectChanges();
      const current = [...rendered.el.querySelectorAll('.nav-drawer a[aria-current="page"]')];
      expect(current.map((a) => a.getAttribute('href'))).toEqual(['/wiki/rules/overview']);
    });

    it('lists the signed-in account in the drawer', async () => {
      me.set({ id: 'u1', kind: 'registered', displayName: 'Ann', email: 'ann@example.com' });
      const rendered = await render();
      (rendered.el.querySelector('button.nav-menu') as HTMLButtonElement).click();
      rendered.fixture.detectChanges();
      const drawer = rendered.el.querySelector('.nav-drawer') as HTMLElement;
      expect(drawer.textContent).toContain('Ann');
      expect(drawer.querySelector('button.sign-out')).not.toBeNull();
    });

    it('ends with a Device Info link, after every other link', async () => {
      const { drawer } = await openDrawer();
      const links = [...drawer.querySelectorAll('a, button')];
      const last = links[links.length - 1];
      expect(last.getAttribute('href')).toBe('/device-info');
      expect(last.textContent).toContain('Device Info');
    });

    it('closes when Device Info is chosen', async () => {
      const { fixture, el, drawer } = await openDrawer();
      (drawer.querySelector('a[href="/device-info"]') as HTMLAnchorElement).click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(TestBed.inject(Router).url).toBe('/device-info');
      expect(el.querySelector('.nav-drawer')).toBeNull();
    });

    it('closes when a link is chosen', async () => {
      const { fixture, el, drawer } = await openDrawer();
      (drawer.querySelector('a[href="/rooms"]') as HTMLAnchorElement).click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(el.querySelector('.nav-drawer')).toBeNull();
    });

    it('closes on Escape and when the backdrop is clicked', async () => {
      const { fixture, el, drawer } = await openDrawer();
      drawer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();
      expect(el.querySelector('.nav-drawer')).toBeNull();
      (el.querySelector('button.nav-menu') as HTMLButtonElement).click();
      fixture.detectChanges();
      (el.querySelector('.nav-scrim') as HTMLElement).click();
      fixture.detectChanges();
      expect(el.querySelector('.nav-drawer')).toBeNull();
    });

    it('closes when the device turns to wide', async () => {
      const { fixture, el } = await openDrawer();
      resizeTo(1366, 768);
      window.dispatchEvent(new Event('resize'));
      TestBed.tick();
      fixture.detectChanges();
      expect(el.querySelector('.nav-drawer')).toBeNull();
      expect(el.querySelector('nav.nav')).not.toBeNull();
    });
  });
});
