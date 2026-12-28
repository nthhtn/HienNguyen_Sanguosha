import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { routes } from '../../app.routes';
import { RulesMode, rulesModeLink } from './rules-mode';

describe('RulesMode', () => {
  beforeEach(() => localStorage.clear());

  const mode = async (url: string) => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    await TestBed.inject(Router).navigateByUrl(url);
    return TestBed.inject(RulesMode);
  };

  it('is Identity only under /wiki/rules/identity', async () => {
    expect((await mode('/wiki/rules/turn')).identity()).toBe(false);
    TestBed.resetTestingModule();
    expect((await mode('/wiki/rules/identity/turn')).identity()).toBe(true);
  });

  it('follows the router as the person moves between the modes', async () => {
    const rules = await mode('/wiki/rules/turn');
    await TestBed.inject(Router).navigateByUrl('/wiki/rules/identity/turn');
    expect(rules.identity()).toBe(true);
    await TestBed.inject(Router).navigateByUrl('/wiki/rules/turn');
    expect(rules.identity()).toBe(false);
  });

  it('keeps a key that has no Identity sibling, in either mode', async () => {
    const rules = await mode('/wiki/rules/identity/turn');
    expect(rules.keyFor('rules.turn.draw')).toBe('rules.turn.draw');
    TestBed.resetTestingModule();
    expect((await mode('/wiki/rules/turn')).keyFor('rules.turn.draw')).toBe('rules.turn.draw');
  });

  it('moves a Guozhan Rules address to its Identity twin only for pages that have one', async () => {
    const rules = await mode('/wiki/rules/identity/turn');
    expect(rules.pathFor('/wiki/rules/turn')).toBe('/wiki/rules/identity/turn');
    expect(rules.pathFor('/wiki/rules/glossary')).toBe('/wiki/rules/identity/glossary');
    expect(rules.pathFor('/wiki/identity/generals')).toBe('/wiki/identity/generals');
    TestBed.resetTestingModule();
    const guozhan = await mode('/wiki/rules/turn');
    expect(guozhan.pathFor('/wiki/rules/turn')).toBe('/wiki/rules/turn');
  });
  describe('the Other Modes tab', () => {
    it('is its own mode, and not Identity', async () => {
      const other = await mode('/wiki/rules/other/landlord');
      expect(other.modeId()).toBe('other');
      expect(other.identity()).toBe(false);
      expect(other.pathFor('/wiki/rules/turn')).toBe('/wiki/rules/turn');
      TestBed.resetTestingModule();
      expect((await mode('/wiki/rules/identity/turn')).modeId()).toBe('identity');
      TestBed.resetTestingModule();
      expect((await mode('/wiki/rules/turn')).modeId()).toBe('guozhan');
    });

    it('links to a page in another mode, or to that mode\'s Overview when it has none', () => {
      expect(rulesModeLink('other', 'turn')).toBe('/wiki/rules/other');
      expect(rulesModeLink('identity', 'winning')).toBe('/wiki/rules/identity/winning');
      expect(rulesModeLink('identity', 'landlord')).toBe('/wiki/rules/identity/overview');
      expect(rulesModeLink('guozhan', 'winning')).toBe('/wiki/rules/overview');
      expect(rulesModeLink('guozhan', 'landlord')).toBe('/wiki/rules/overview');
      expect(rulesModeLink('guozhan', 'turn')).toBe('/wiki/rules/turn');
    });
  });
});

describe('the mode switch on a Guozhan-only page', () => {
  it('keeps the Guozhan link on the page, and sends Identity to its Overview', () => {
    expect(rulesModeLink('guozhan', 'strategic-advantage')).toBe('/wiki/rules/strategic-advantage');
    expect(rulesModeLink('identity', 'strategic-advantage')).toBe('/wiki/rules/identity/overview');
  });
});
