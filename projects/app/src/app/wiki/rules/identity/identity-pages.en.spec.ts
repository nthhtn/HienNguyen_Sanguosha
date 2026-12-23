import { generalSkinUrl } from 'content';
import { BANNED_ON_IDENTITY, readIdentityPage, readRulesPage } from './testing';

// The English text and links of the Identity pages, pinned, like rules.en.spec.ts does for Guozhan's.
describe('the Identity rules pages in English', () => {
  beforeEach(() => localStorage.clear());

  describe.each(['overview', 'setup', 'winning', 'lord-skills'])('%s', (page) => {
    it('keeps its text and links', async () => {
      const { text, links } = await readIdentityPage(page);
      expect({ text, links }).toMatchSnapshot();
    });

    it('names nothing that belongs to Guozhan', async () => {
      const { text } = await readIdentityPage(page);
      expect(text.filter((line) => BANNED_ON_IDENTITY.test(line))).toEqual([]);
    });
  });

  it('Setup and Roles states the first turn, the hand and the Lord\'s HP', async () => {
    const whole = (await readIdentityPage('setup')).text.join(' ');
    expect(whole).toContain('counter-clockwise');
    expect(whole).toContain('4 cards');
    expect(whole).toContain('+1 HP');
    expect(whole).toContain('3 when there are too few Generals');
    // The Lord's candidates: Lord-skill Generals whose skill is available, plus two without one.
    expect(whole).toContain('whose Lord skill is available, plus two random Generals without one');
  });

  describe('Landlord entry', () => {
    it('keeps its text and links', async () => {
      const { text, links } = await readRulesPage('other/landlord');
      expect({ text, links }).toMatchSnapshot();
    });

    it('names nothing that belongs to Guozhan', async () => {
      expect((await readRulesPage('other/landlord')).text.filter((line) => BANNED_ON_IDENTITY.test(line))).toEqual([]);
    });

    it('is built on Identity: the lead, the sections and their contents list', async () => {
      const { text, links, el } = await readRulesPage('other/landlord');
      expect(text[0]).toBe('Landlord');
      expect(text).toEqual(expect.arrayContaining(['Setup Differences', 'Rule Changes', 'Winning', 'The Landlord\'s Skills']));
      expect([...el.querySelectorAll('section')].map((section) => section.id)).toEqual(['setup', 'changes', 'winning', 'skills']);
      expect(links.map((l) => l.split(' ')[0])).toEqual(expect.arrayContaining(['/wiki/rules/identity/overview', '/wiki/identity/generals']));
    });

    it('holds the six rules once each, and the two skills with their texts', async () => {
      const { text } = await readRulesPage('other/landlord');
      const whole = text.join(' ');
      for (const part of ['Three players: 1 Landlord against 2 Peasants', '+1 maximum HP', 'draw 2 cards, or recover 1 HP', 'no reward or penalty', 'The Landlord wins when both Peasants are dead']) expect(whole.split(part)).toHaveLength(2);
      expect(text).toContain('Soar');
      expect(text).toContain('Domineer');
      expect(whole).toContain('Compulsory. At the start of your Prepare Phase, draw 1 card.');
    });
  });

  describe('Hulao Gate entry', () => {
    it('keeps its text and links', async () => {
      const { text, links } = await readRulesPage('other/hulao-gate');
      expect({ text, links }).toMatchSnapshot();
    });

    it('names nothing that belongs to Guozhan', async () => {
      expect((await readRulesPage('other/hulao-gate')).text.filter((line) => BANNED_ON_IDENTITY.test(line))).toEqual([]);
    });

    it('four sections of rules and the skills of both sides with their texts, with their contents list', async () => {
      const { el, text } = await readRulesPage('other/hulao-gate');
      expect(text[0]).toBe('Hulao Gate');
      expect([...el.querySelectorAll('section')].map((section) => section.id)).toEqual(['setup', 'flip', 'allies', 'winning', 'skills']);
      expect([...el.querySelectorAll('h3')].map((h) => h.textContent!.trim())).toEqual(['Setup', 'The Flip', 'The Allies', 'Winning', 'Skills']);
      expect(el.querySelectorAll('section ul > li')).toHaveLength(16);
      for (const skill of ['Matchless', 'Horsemanship', 'Asura', 'Divine Wrath', 'Divine Halberd', 'Reforge']) expect(text).toContain(skill);
      // Every skill shows its text, the printed two included.
      expect(el.querySelectorAll('h5 + p')).toHaveLength(6);
      expect([...el.querySelectorAll('h5 + p')].every((p) => p.textContent!.trim() !== '')).toBe(true);
      // Card names are links to nothing but text, in the language of the page.
      expect(text.join(' ')).toContain('without Lightning and Capture');
    });
  });

  it('Hulao Gate groups the skills by form, each Lü Bu form with its picture', async () => {
    const { el } = await readRulesPage('other/hulao-gate');
    const groups = [...el.querySelectorAll('#skills .group')];
    const names = (g: Element) => [...g.querySelectorAll('h5')].map((h) => h.textContent!.trim());
    expect(groups.map((g) => g.querySelector('h4')!.textContent!.trim())).toEqual(['Divine Lü Bu', 'Enraged God of War', "The Allies' Skill"]);
    expect(names(groups[0])).toEqual(['Matchless', 'Horsemanship']);
    expect(names(groups[1])).toEqual(['Asura', 'Divine Wrath', 'Divine Halberd']);
    expect(names(groups[2])).toEqual(['Reforge']);
    const imgs = groups.map((g) => g.querySelector('img'));
    expect(imgs[0]!.getAttribute('src')).toBe(generalSkinUrl('hulao-lu-bu'));
    expect(imgs[1]!.getAttribute('src')).toBe(generalSkinUrl('hulao-lu-bu-enraged'));
    expect(imgs.map((i) => i?.getAttribute('alt') ?? null)).toEqual(['Divine Lü Bu', 'Enraged God of War', null]);
    expect(imgs[0]!.getAttribute('loading')).toBe('lazy');
    expect(groups[1].querySelector('.note')!.textContent!.trim()).toBe('Lü Bu gains these skills when he flips.');
    expect(groups[0].querySelector('.note')).toBeNull();
  });

  it('the Overview names the four roles, runs four beats and links to Setup and Winning', async () => {
    const { text, links, el } = await readIdentityPage('overview');
    const whole = text.join(' ');
    for (const role of ['Lord', 'Loyalist', 'Rebel', 'Traitor']) expect(whole).toContain(role);
    expect(el.querySelectorAll('ol.steps > li')).toHaveLength(4);
    expect(links.map((l) => l.split(' ')[0])).toEqual(expect.arrayContaining(['/wiki/rules/identity/setup', '/wiki/rules/identity/winning']));
  });

  describe('the illustrations', () => {
    const scenes = (el: HTMLElement) => [...el.querySelectorAll('app-scene')] as HTMLElement[];
    const caption = (scene: HTMLElement) => scene.querySelector('.cap')!.textContent!.trim();
    const badges = (scene: HTMLElement) => [...scene.querySelectorAll('app-role-badge .role-name')].map((b) => b.textContent!.trim());
    const out = (scene: HTMLElement) => scene.querySelectorAll('app-scene-seat .seat.out').length;

    it('the Overview shows the four roles, then who wins', async () => {
      const { el } = await readIdentityPage('overview');
      const [roles, wins] = scenes(el);
      expect(scenes(el)).toHaveLength(2);
      expect(caption(roles)).toBe('The Four Roles');
      expect(badges(roles)).toEqual(['Lord', 'Loyalist', 'Rebel', 'Traitor']);
      expect(caption(wins)).toBe('Example: Who Wins');
      expect([wins.querySelectorAll('app-scene-seat').length, out(wins)]).toEqual([4, 2]);
    });

    it('Setup and Roles deals the roles with only the Lord shown, then the pick, the Lord\'s HP and the hand', async () => {
      const { el } = await readIdentityPage('setup');
      const all = scenes(el);
      expect(all.map(caption)).toEqual(['Example: Roles at a 5-Seat Table', 'Example: The Lord Chooses First', "Example: The Lord's HP at 5 Seats", 'Example: The Starting Hand']);
      expect(badges(all[0])).toEqual(['Lord']);
      expect(all[0].querySelectorAll('.role-hidden')).toHaveLength(4);
      expect(all[2].querySelectorAll('app-scene-hp')).toHaveLength(2);
      expect(all[3].querySelectorAll('app-scene-card')).toHaveLength(4);
    });

    it('Winning and Kills shows each side winning and the two kill rules, every seat with its role', async () => {
      const { el } = await readIdentityPage('winning');
      const all = scenes(el);
      expect(all.map(caption)).toEqual([
        'Example: The Lord Side Wins',
        'Example: The Rebels Win',
        'Example: The Traitor Wins',
        'Example: Killing a Rebel',
        'Example: The Lord Kills a Loyalist',
      ]);
      for (const scene of all) expect(badges(scene)).toHaveLength(scene.querySelectorAll('app-scene-seat').length);
      // The Traitor's scene leaves one seat standing, and it is the Traitor.
      const traitor = all[2];
      expect(traitor.querySelectorAll('app-scene-seat').length - out(traitor)).toBe(1);
      expect(all[3].querySelectorAll('app-scene-card')).toHaveLength(3);
    });

    it('the Glossary gives every entry, the four roles included, a thumbnail beside its text', async () => {
      const { el } = await readIdentityPage('glossary');
      const entries = [...el.querySelectorAll('.entry')];
      expect(entries.length).toBeGreaterThan(4);
      expect(entries.filter((entry) => !entry.querySelector('.thumb'))).toEqual([]);
      expect(badges(el)).toEqual(['Lord', 'Loyalist', 'Rebel', 'Traitor']);
    });
  });

  it('Lord Skills lists the nine Lord skills, a film for each that has one, and says Zuo Ci\u2019s Forms', async () => {
    const { el, text } = await readIdentityPage('lord-skills');
    const names = [...el.querySelectorAll('.lord-skill h3')].map((h) => h.textContent!.trim());
    expect(names).toEqual(['Escort', 'Fierce General', 'Rescued', 'Amber Sky', 'Takeover', 'Exaltation', 'Violent Tyrant', 'Bloodline', 'Seem Foolish']);
    // Each skill shows its General's portrait, the deck's own text, what it does in Identity, and a film button.
    for (const skill of [...el.querySelectorAll('.lord-skill')]) {
      expect(skill.querySelector('app-scene-general')).not.toBeNull();
      expect(skill.querySelector('.skill-text')!.textContent!.trim().length).toBeGreaterThan(10);
      expect(skill.querySelector('.in-identity')!.textContent!.trim().length).toBeGreaterThan(10);
      // Bloodline is a passive skill and has no film yet.
      const hasFilm = skill.querySelector('h3')!.textContent!.trim() !== 'Bloodline';
      expect(skill.querySelector('button.preview-play') !== null).toBe(hasFilm);
    }
    expect(text.join(' ')).toContain('Zuo Ci');
  });

  it('the Overview deals roles and cards before the Lord chooses, as the engine does', async () => {
    const beat = (await readIdentityPage('overview')).text.find((line) => line.startsWith('Setup.'))!;
    expect(beat.indexOf('Roles are dealt')).toBeGreaterThan(-1);
    expect(beat.indexOf('Roles are dealt')).toBeLessThan(beat.indexOf('chooses a General'));
  });

  it('Winning and Kills states each side, the Traitor as the last seat, and the kill rewards and penalty', async () => {
    const text = (await readIdentityPage('winning')).text;
    const whole = text.join(' ');
    const at = (needle: string) => text.findIndex((line) => line.includes(needle));
    // Lord and Loyalists, then Rebels, then the Traitor.
    expect(at('Loyalists win')).toBeGreaterThan(-1);
    expect(at('The Rebels win')).toBeGreaterThan(at('Loyalists win'));
    expect(at('The Traitor wins')).toBeGreaterThan(at('The Rebels win'));
    expect(whole).toContain('last living seat');
    // The engine's rule: the Lord is dead and the Traitor is the one seat left, however the Lord died.
    expect(whole).toContain('when the Lord is dead and the Traitor is the last living seat');
    expect(whole).toContain('draws 3 cards');
    expect(whole).toContain('discards every hand and equipped card');
    expect(whole).toContain('Lightning');
    expect(whole).toContain('no reward or penalty');
  });
});
