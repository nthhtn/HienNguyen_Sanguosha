import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ART_SET_CATALOG_TOKEN } from './art-sets.service';
import { fakeCatalog, soloCatalog } from './art-sets.testing';
import { ArtSetButton } from './art-set-button';

describe('ArtSetButton', () => {
  afterEach(() => (document.querySelector('.cdk-overlay-container') as HTMLElement | null)?.replaceChildren());

  // The button and the popup load after start-up (dynamic imports); let them settle.
  const settle = async (fixture: ComponentFixture<ArtSetButton>) => {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };

  async function render(catalog = fakeCatalog()): Promise<ComponentFixture<ArtSetButton>> {
    TestBed.configureTestingModule({ imports: [ArtSetButton], providers: [{ provide: ART_SET_CATALOG_TOKEN, useValue: catalog }, provideRouter([])] });
    const fixture = TestBed.createComponent(ArtSetButton);
    fixture.detectChanges();
    await settle(fixture);
    return fixture;
  }

  it('is an icon-only button named Choose Art Set', async () => {
    const button = (await render()).nativeElement.querySelector('button.nav-art-sets') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Choose Art Set');
    expect(button.getAttribute('title')).toBe('Choose Art Set');
    expect(button.textContent!.trim()).toBe('palette');
  });

  it('shows no button while one set ships', async () => {
    expect((await render(soloCatalog())).nativeElement.querySelector('button.nav-art-sets')).toBeNull();
  });

  it('opens the art set popup', async () => {
    const fixture = await render();
    (fixture.nativeElement.querySelector('button.nav-art-sets') as HTMLButtonElement).click();
    await settle(fixture);
    expect(document.querySelector('app-art-sets-dialog')).not.toBeNull();
  });
});
