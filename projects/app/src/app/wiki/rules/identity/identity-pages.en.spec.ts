import { BANNED_ON_IDENTITY, readIdentityPage } from './testing';

// The English text and links of the Identity pages, pinned, like rules.en.spec.ts does for Guozhan's.
describe('the Identity rules pages in English', () => {
  beforeEach(() => localStorage.clear());

  describe.each(['overview', 'setup', 'winning'])('%s', (page) => {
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

  it('the Overview names the four roles, runs four beats and links to Setup and Winning', async () => {
    const { text, links, el } = await readIdentityPage('overview');
    const whole = text.join(' ');
    for (const role of ['Lord', 'Loyalist', 'Rebel', 'Traitor']) expect(whole).toContain(role);
    expect(el.querySelectorAll('ol.steps > li')).toHaveLength(4);
    expect(links.map((l) => l.split(' ')[0])).toEqual(expect.arrayContaining(['/wiki/rules/identity/setup', '/wiki/rules/identity/winning']));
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
