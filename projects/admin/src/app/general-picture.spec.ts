import { TestBed } from '@angular/core/testing';
import { GeneralPicture } from './general-picture';

describe('GeneralPicture', () => {
  function create(src: string | null, alt = 'Cao Cao') {
    const fixture = TestBed.createComponent(GeneralPicture);
    fixture.componentRef.setInput('src', src);
    fixture.componentRef.setInput('alt', alt);
    fixture.detectChanges();
    return { fixture, img: () => (fixture.nativeElement as HTMLElement).querySelector('img') };
  }

  it('shows an image with the alt text, loaded lazily', () => {
    const { img } = create('/images/cao-cao.jpg');
    expect(img()?.getAttribute('src')).toBe('/images/cao-cao.jpg');
    expect(img()?.getAttribute('alt')).toBe('Cao Cao');
    expect(img()?.getAttribute('loading')).toBe('lazy');
  });

  it('shows nothing for a null src (Review Focus 1)', () => {
    expect(create(null).img()).toBeNull();
  });

  it('hides itself when the image fails to load, leaving no broken image (Review Focus 1)', () => {
    const { fixture, img } = create('/images/missing.jpg');
    img()!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(img()).toBeNull();
  });

  it('tries again when it is given a different src after a failure', () => {
    const { fixture, img } = create('/images/missing.jpg');
    img()!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    fixture.componentRef.setInput('src', '/images/other.jpg');
    fixture.detectChanges();
    expect(img()?.getAttribute('src')).toBe('/images/other.jpg');
  });
});
