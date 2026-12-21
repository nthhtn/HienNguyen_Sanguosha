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
  describe('custom modes', () => {
    it('knows its mode from the address and counts a custom mode as showing Identity\'s copy', async () => {
      const landlord = await mode('/wiki/rules/landlord/turn');
      expect(landlord.modeId()).toBe('landlord');
      expect(landlord.custom()?.id).toBe('landlord');
      expect(landlord.identity()).toBe(true);
      TestBed.resetTestingModule();
      const identity = await mode('/wiki/rules/identity/turn');
      expect(identity.modeId()).toBe('identity');
      expect(identity.custom()).toBeUndefined();
      TestBed.resetTestingModule();
      expect((await mode('/wiki/rules/turn')).modeId()).toBe('guozhan');
    });

    it('keeps links inside the custom mode', async () => {
      const rules = await mode('/wiki/rules/landlord/turn');
      expect(rules.pathFor('/wiki/rules/turn')).toBe('/wiki/rules/landlord/turn');
      expect(rules.pathFor('/wiki/rules/identity/glossary')).toBe('/wiki/rules/landlord/glossary');
      for (const link of ['/wiki/rules/identity/setup', '/wiki/rules/identity/winning', '/wiki/rules/setup']) expect(rules.pathFor(link)).toBe('/wiki/rules/landlord/rules');
      for (const link of ['/wiki/rules/overview', '/wiki/rules/identity/overview']) expect(rules.pathFor(link)).toBe('/wiki/rules/landlord/overview');
      expect(rules.pathFor('/wiki/identity/generals')).toBe('/wiki/identity/generals');
    });

    it('uses a custom mode\'s own text for a key that has one, and Identity\'s elsewhere', async () => {
      expect((await mode('/wiki/rules/landlord/attack')).keyFor('rules.damage.outText')).toBe('rules.damage.outText.landlord');
      TestBed.resetTestingModule();
      expect((await mode('/wiki/rules/identity/attack')).keyFor('rules.damage.outText')).toBe('rules.damage.outText.identity');
      TestBed.resetTestingModule();
      expect((await mode('/wiki/rules/landlord/attack')).keyFor('rules.damage.hpText')).toBe('rules.damage.hpText.identity');
    });

    it('leaves a key with no sibling alone in a custom mode', async () => {
      expect((await mode('/wiki/rules/landlord/turn')).keyFor('rules.turn.draw')).toBe('rules.turn.draw');
    });

    it('links to a page in another mode, or to that mode\'s Overview when it has none', () => {
      expect(rulesModeLink('landlord', 'turn')).toBe('/wiki/rules/landlord/turn');
      expect(rulesModeLink('landlord', 'setup')).toBe('/wiki/rules/landlord/overview');
      expect(rulesModeLink('identity', 'winning')).toBe('/wiki/rules/identity/winning');
      expect(rulesModeLink('guozhan', 'winning')).toBe('/wiki/rules/overview');
      expect(rulesModeLink('guozhan', 'rules')).toBe('/wiki/rules/overview');
      expect(rulesModeLink('guozhan', 'turn')).toBe('/wiki/rules/turn');
    });
  });
});
