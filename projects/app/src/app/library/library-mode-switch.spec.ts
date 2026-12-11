import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MODE_REGISTRATIONS } from 'content';
import { FEATURE_FLAGS, featureFlagsFor } from '../feature-flags';
import { LibraryMode } from './library-mode';
import { LibraryModeSwitch } from './library-mode-switch';

@Component({
  imports: [LibraryModeSwitch],
  template: `<app-library-mode-switch [links]="{ guozhan: '/wiki/rules/turn', identity: '/wiki/rules/identity/turn' }" current="identity" />`,
})
class Host {}

describe('LibraryModeSwitch', () => {
  beforeEach(() => localStorage.clear());

  const render = (dev = true): HTMLElement => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [Host], providers: [provideRouter([{ path: '**', children: [] }]), { provide: FEATURE_FLAGS, useValue: featureFlagsFor(dev) }] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const links = (el: HTMLElement) => [...el.querySelectorAll('app-library-mode-switch a')] as HTMLAnchorElement[];

  it('lists the offered modes and marks the current one', () => {
    const el = render();
    expect(links(el).map((a) => a.textContent!.trim())).toEqual(['Guozhan', 'Identity']);
    expect(links(el).map((a) => a.getAttribute('href'))).toEqual(['/wiki/rules/turn', '/wiki/rules/identity/turn']);
    expect(links(el).filter((a) => a.getAttribute('aria-current') === 'page').map((a) => a.textContent!.trim())).toEqual(['Identity']);
    expect(el.querySelector('app-library-mode-switch nav')!.getAttribute('aria-label')).toBe('Mode');
  });

  it('remembers the mode a person clicks', () => {
    const el = render();
    links(el)[1].click();
    expect(TestBed.inject(LibraryMode).mode()).toBe('identity');
  });

  it('shows nothing with one mode', () => {
    if (MODE_REGISTRATIONS['identity'].production) return; // Both modes are offered in production: no one-mode build to check.
    expect(links(render(false))).toHaveLength(0);
  });
});
