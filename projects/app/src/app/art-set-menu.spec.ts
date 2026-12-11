import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ART_SET_CATALOG_TOKEN, ArtSets } from './art-sets.service';
import { fakeCatalog, soloCatalog } from './art-sets.testing';
import { ArtSetMenu } from './art-set-menu';

describe('ArtSetMenu', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    (document.querySelector('.cdk-overlay-container') as HTMLElement | null)?.replaceChildren();
    localStorage.clear();
  });

  async function render(catalog = fakeCatalog()): Promise<ComponentFixture<ArtSetMenu>> {
    TestBed.configureTestingModule({ imports: [ArtSetMenu], providers: [{ provide: ART_SET_CATALOG_TOKEN, useValue: catalog }] });
    const fixture = TestBed.createComponent(ArtSetMenu);
    fixture.detectChanges();
    // The art sets load after start-up (a dynamic import); let them settle.
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    return fixture;
  }
  const label = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

  it('is an icon button named Art Set', async () => {
    const button = (await render()).nativeElement.querySelector('button.nav-art-sets') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Art Set');
    expect(button.getAttribute('title')).toBe('Art Set');
    expect(button.querySelector('mat-icon')!.textContent!.trim()).toBe('palette');
  });

  it('shows no button while one set ships', async () => {
    expect((await render(soloCatalog())).nativeElement.querySelector('button.nav-art-sets')).toBeNull();
  });

  it('offers each art set with its coverage, marks the one in use and chooses another', async () => {
    const fixture = await render();
    (fixture.nativeElement.querySelector('button.nav-art-sets') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const items = [...document.querySelectorAll('.art-set-panel button[mat-menu-item]')] as HTMLButtonElement[];
    expect(items.map(label)).toEqual([expect.stringContaining('Classic'), expect.stringContaining('Ink Wash')]);
    expect(label(items[0])).toContain('4/4 Generals');
    expect(label(items[1])).toContain('2/4 Generals');
    expect(items.map((i) => i.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    items[1].click();
    expect(TestBed.inject(ArtSets).global()).toBe('ink');
  });
});
