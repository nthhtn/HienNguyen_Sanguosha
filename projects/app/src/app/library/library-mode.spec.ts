import { TestBed } from '@angular/core/testing';
import { MODE_REGISTRATIONS } from 'content';
import { FEATURE_FLAGS, featureFlagsFor } from '../feature-flags';
import { LIBRARY_MODES, LIBRARY_REGISTRY, LibraryMode } from './library-mode';
import { developmentOnlyIdentityRegistry, expansionRegistry } from './library.testing';

describe('LibraryMode', () => {
  it('LIBRARY_MODES omits exactly the registrations flagged inLibrary false', () => {
    const hidden = Object.values(MODE_REGISTRATIONS).filter((m) => m.inLibrary === false).map((m) => m.id);
    expect(hidden.length).toBeGreaterThan(0);
    expect(Object.keys(LIBRARY_MODES).sort()).toEqual(Object.keys(MODE_REGISTRATIONS).filter((id) => !hidden.includes(id)).sort());
  });

  beforeEach(() => localStorage.clear());
  afterEach(() => jest.restoreAllMocks());

  const library = (dev = true): LibraryMode => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: FEATURE_FLAGS, useValue: featureFlagsFor(dev) }] });
    return TestBed.inject(LibraryMode);
  };

  it('offers both modes in a development build', () => {
    expect(library().modes).toEqual(['guozhan', 'identity']);
  });

  it('offers only production modes and packs in a production build', () => {
    const lib = library(false);
    const productionModes = Object.values(MODE_REGISTRATIONS).filter((m) => m.production && m.inLibrary !== false).map((m) => m.id);
    expect(lib.modes).toEqual(productionModes);
    expect(lib.packsFor('guozhan')).toEqual(['kingdomWars']);
    expect(lib.modes).toContain('guozhan');
    expect(lib.packsFor('guozhan')).toContain('kingdomWars');
  });

  it('defaults to guozhan', () => {
    expect(library().mode()).toBe('guozhan');
  });

  it('remembers a chosen mode across instances', () => {
    library().remember('identity');
    expect(localStorage.getItem('library-mode')).toBe('identity');
    expect(library().mode()).toBe('identity');
  });

  it('reads an unavailable stored mode as guozhan without overwriting it', () => {
    localStorage.setItem('library-mode', 'nope');
    expect(library().mode()).toBe('guozhan');
    expect(localStorage.getItem('library-mode')).toBe('nope');
  });

  it('offers Identity and its pack in a production build', () => {
    const lib = library(false);
    expect(lib.modes).toEqual(['guozhan', 'identity']);
    expect(lib.packsFor('identity')).toEqual(['identity']);
  });

  it('reads a stored mode that a production build does not offer as guozhan', () => {
    localStorage.setItem('library-mode', 'identity');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: FEATURE_FLAGS, useValue: featureFlagsFor(false) }, { provide: LIBRARY_REGISTRY, useValue: developmentOnlyIdentityRegistry() }] });
    expect(TestBed.inject(LibraryMode).mode()).toBe('guozhan');
    expect(localStorage.getItem('library-mode')).toBe('identity');
  });

  it('ignores a mode that is not offered', () => {
    const lib = library();
    lib.remember('nope');
    expect(lib.mode()).toBe('guozhan');
    expect(localStorage.getItem('library-mode')).toBeNull();
  });

  it('works when storage throws', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const lib = library();
    expect(lib.mode()).toBe('guozhan');
    lib.remember('identity');
    expect(lib.mode()).toBe('identity');
  });

  it("gives each mode its own deck's pack and no other mode's own deck", () => {
    const lib = library();
    expect(lib.packsFor('guozhan')).toEqual(['kingdomWars']);
    expect(lib.packsFor('identity')).toEqual(['identity']);
  });

  it('gives a mode a tab for each expansion pack it accepts', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: FEATURE_FLAGS, useValue: featureFlagsFor(true) }, { provide: LIBRARY_REGISTRY, useValue: expansionRegistry() }] });
    expect(TestBed.inject(LibraryMode).packsFor('guozhan')).toEqual(['kingdomWars', 'expansion']);
  });

  it('picks the mode for a pack', () => {
    const lib = library();
    expect(lib.modeForPack('identity')).toBe('identity');
    expect(lib.modeForPack('kingdomWars')).toBe('guozhan');
    lib.remember('identity');
    expect(lib.modeForPack('kingdomWars')).toBe('guozhan');
  });

  it('finds a pack by its address slug', () => {
    const lib = library();
    expect(lib.packForSlug('kingdom-wars')).toBe('kingdomWars');
    expect(lib.packForSlug('identity')).toBe('identity');
    expect(lib.packForSlug('rules')).toBeUndefined();
  });

  it('links each page in a mode', () => {
    const lib = library();
    expect(lib.link('generals', 'guozhan')).toBe('/wiki/kingdom-wars/generals');
    expect(lib.link('tools', 'identity')).toBe('/wiki/identity/tools');
    expect(lib.link('rules', 'guozhan')).toBe('/wiki/rules/overview');
    expect(lib.link('rules', 'identity')).toBe('/wiki/rules/identity/overview');
  });

  it('links to the remembered mode by default', () => {
    const lib = library();
    expect(lib.link('basic')).toBe('/wiki/kingdom-wars/basic');
    lib.remember('identity');
    expect(lib.link('basic')).toBe('/wiki/identity/basic');
  });
});

