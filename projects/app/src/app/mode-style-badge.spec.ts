import { TestBed } from '@angular/core/testing';
import { ModeStyleBadge } from './mode-style-badge';
import { ModeStyleLegend } from './mode-style-legend';

describe('ModeStyleBadge', () => {
  const create = async (style: 'single' | 'dual') => {
    await TestBed.configureTestingModule({ imports: [ModeStyleBadge] }).compileComponents();
    const fixture = TestBed.createComponent(ModeStyleBadge);
    fixture.componentRef.setInput('modeStyle', style);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('names Single General with a person icon', async () => {
    const el = await create('single');
    expect(el.textContent).toContain('Single General');
    expect(el.querySelector('mat-icon')!.textContent!.trim()).toBe('person');
    expect(el.querySelector('mat-icon')!.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelector('.badge')!.getAttribute('data-style')).toBe('single');
  });

  it('names Dual General with a group icon', async () => {
    const el = await create('dual');
    expect(el.textContent).toContain('Dual General');
    expect(el.querySelector('mat-icon')!.textContent!.trim()).toBe('group');
  });
});

describe('ModeStyleLegend', () => {
  it('always explains both badges', async () => {
    await TestBed.configureTestingModule({ imports: [ModeStyleLegend] }).compileComponents();
    const fixture = TestBed.createComponent(ModeStyleLegend);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Single General');
    expect(text).toContain('One General per player');
    expect(text).toContain('Dual General');
    expect(text).toContain('Two Generals per player, a Main and a Deputy');
  });
});
