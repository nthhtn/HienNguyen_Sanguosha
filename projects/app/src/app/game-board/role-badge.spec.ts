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
