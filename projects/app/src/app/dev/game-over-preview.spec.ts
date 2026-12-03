import { TestBed } from '@angular/core/testing';
import { GAME_OVER_CASES } from './game-over-fixtures';
import { GameOverPreview } from './game-over-preview';

const text = (el: Element | null) => el!.textContent!.replace(/\s+/g, ' ').trim();

describe('Game Over preview', () => {
  function open() {
    const fixture = TestBed.createComponent(GameOverPreview);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }
  const choose = (fixture: ReturnType<typeof open>['fixture'], el: HTMLElement, key: string) => {
    const select = el.querySelector('select') as HTMLSelectElement;
    select.value = key;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  it('lists every ending in one switcher and shows the first on the real Game Over screen', () => {
    const { el } = open();
    expect(el.querySelectorAll('select option')).toHaveLength(Object.keys(GAME_OVER_CASES).length);
    expect(el.querySelectorAll('app-game-over')).toHaveLength(1);
  });

  it('switching the ending shows that ending on the same page', () => {
    const { fixture, el } = open();
    const first = text(el.querySelector('app-game-over .headline'));
    choose(fixture, el, 'draw');
    expect(el.querySelectorAll('app-game-over')).toHaveLength(1);
    expect(text(el.querySelector('app-game-over .headline'))).not.toBe(first);
    expect(text(el.querySelector('app-game-over .headline'))).toContain('Draw');
  });

  it('Replay recreates the screen so its reveal plays again', () => {
    const { fixture, el } = open();
    const before = el.querySelector('app-game-over');
    (el.querySelector('button.replay') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('app-game-over')).not.toBe(before);
  });

  describe('Identity endings', () => {
    it.each(['identity-lord', 'identity-rebels', 'identity-traitor'])('%s renders on the real Game Over screen with side columns and role badges', (key) => {
      expect(Object.keys(GAME_OVER_CASES)).toContain(key);
      const { fixture, el } = open();
      choose(fixture, el, key);
      expect(el.querySelectorAll('app-game-over')).toHaveLength(1);
      expect(el.querySelectorAll('.cols .col').length).toBeGreaterThanOrEqual(2);
      expect(el.querySelectorAll('app-role-badge')).toHaveLength(GAME_OVER_CASES[key].seats.length);
    });

    it('the headline names the winning side', () => {
      const { fixture, el } = open();
      const headline = () => text(el.querySelector('app-game-over .headline'));
      choose(fixture, el, 'identity-lord');
      expect(headline()).toContain('Lord');
      choose(fixture, el, 'identity-rebels');
      expect(headline()).toContain('Rebels');
      choose(fixture, el, 'identity-traitor');
      expect(headline()).toContain('Traitor');
    });

    it('the You tag shows on a non-Lord side (seat-0 is a Rebel or Loyalist)', () => {
      const { fixture, el } = open();
      choose(fixture, el, 'identity-rebels');
      const you = Array.from(el.querySelectorAll('li.m')).filter((li) => li.querySelector('.you'));
      expect(you).toHaveLength(1);
      expect(text(you[0].querySelector('.role-name'))).toBe('Rebel');
    });
  });
});
