import { TestBed } from '@angular/core/testing';
import { RoleBadge } from './role-badge';

function render(role: string | undefined, you?: boolean): HTMLElement {
  const fixture = TestBed.createComponent(RoleBadge);
  fixture.componentRef.setInput('role', role);
  if (you !== undefined) fixture.componentRef.setInput('you', you);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const text = (el: Element | null) => el!.textContent!.replace(/\s+/g, ' ').trim();

describe('RoleBadge', () => {
  it('the badge shows the role name and marks the Lord', () => {
    const lord = render('lord');
    const chip = lord.querySelector('.role-badge')!;
    expect(text(chip.querySelector('.role-name'))).toBe('Lord');
    expect(chip.getAttribute('data-role')).toBe('lord');
    expect(chip.getAttribute('aria-label')).toContain('Lord');
    expect(chip.querySelector('.lord-mark')).not.toBeNull();

    const rebel = render('rebel');
    expect(text(rebel.querySelector('.role-name'))).toBe('Rebel');
    expect(rebel.querySelector('.role-badge')!.getAttribute('aria-label')).toContain('Rebel');
    expect(rebel.querySelector('.lord-mark')).toBeNull();
    expect(text(render('loyalist').querySelector('.role-name'))).toBe('Loyalist');
    expect(text(render('traitor').querySelector('.role-name'))).toBe('Traitor');
  });

  it('the Landlord has the crown mark and the Peasant its own border, so the roles differ by more than colour', () => {
    const landlord = render('landlord');
    expect(landlord.querySelector('.role-badge')!.getAttribute('data-role')).toBe('landlord');
    expect(text(landlord.querySelector('.role-name'))).toBe('Landlord');
    expect(landlord.querySelector('.lord-mark')).not.toBeNull();
    const peasant = render('peasant');
    expect(peasant.querySelector('.role-badge')!.getAttribute('data-role')).toBe('peasant');
    expect(text(peasant.querySelector('.role-name'))).toBe('Peasant');
    expect(peasant.querySelector('.lord-mark')).toBeNull();
  });

  it('Hulao Gate: the four roles are named and each differs by its border, Lü Bu also by the crown', () => {
    const names = ['lubu', 'vanguard', 'center', 'marshal'].map((role) => [role, text(render(role).querySelector('.role-name'))]);
    expect(names).toEqual([['lubu', 'Lü Bu'], ['vanguard', 'Vanguard'], ['center', 'Center'], ['marshal', 'Marshal']]);
    expect(render('lubu').querySelector('.role-badge')!.getAttribute('data-role')).toBe('lubu');
    expect(render('lubu').querySelector('.lord-mark')).not.toBeNull();
    for (const ally of ['vanguard', 'center', 'marshal']) expect(render(ally).querySelector('.lord-mark')).toBeNull();
  });

  it('the badge renders nothing without a role', () => {
    const el = render(undefined);
    expect(el.querySelector('.role-badge')).toBeNull();
    expect(text(el)).toBe('');
  });

  it('your own role carries the longer Your Role label when asked', () => {
    const el = render('traitor', true);
    expect(text(el.querySelector('.role-name.role-you'))).toBe('Your Role: Traitor');
    expect(el.querySelector('.role-badge')!.getAttribute('aria-label')).toBe('Your Role: Traitor');
    expect(render('traitor').querySelector('.role-you')).toBeNull();
  });
});
