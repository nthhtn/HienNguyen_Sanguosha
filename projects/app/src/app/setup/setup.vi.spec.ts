import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { I18n } from '../i18n/i18n.service';
import { Setup } from './setup';

const text = (el: Element | null) => el!.textContent!.replace(/\s+/g, ' ').trim();

describe('Setup in Vietnamese', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({ imports: [Setup], providers: [provideRouter([])] }).compileComponents();
    await TestBed.inject(I18n).setLocale('vi');
  });
  afterEach(() => localStorage.clear());

  function render() {
    const fixture = TestBed.createComponent(Setup);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('the title, the explanation, the toggles and the start button', () => {
    const { el } = render();
    expect(text(el.querySelector('mat-card-title'))).toBe('Tam quốc sát');
    expect(el.querySelector('mat-card-subtitle')).toBeNull();
    expect(el.querySelector('.how')).toBeNull();
    expect(text(el.querySelector('#seat-label'))).toBe('Số người chơi');
    expect(text(el.querySelector('mat-form-field mat-label'))).toBe('Tên của bạn');
    expect((el.querySelector('input.name') as HTMLInputElement).placeholder).toBe('Người chơi 0');
    expect(text(el.querySelector('button.start'))).toContain('Bắt đầu ván chơi');
  });

  it('the First Reveal Bonus at a big table', () => {
    const { fixture, el } = render();
    fixture.componentInstance.seatCount.set(6);
    fixture.detectChanges();
    expect(text(el.querySelector('.first-reveal'))).toBe('Thưởng lật đầu tiên');
    expect(el.querySelector('.rule-hint')).toBeNull();
  });

  it('re-renders in Vietnamese when the language is switched on the open page', async () => {
    await TestBed.inject(I18n).setLocale('en');
    const { fixture, el } = render();
    expect(text(el.querySelector('button.start'))).toContain('Start Game');
    await TestBed.inject(I18n).setLocale('vi');
    fixture.detectChanges();
    expect(text(el.querySelector('button.start'))).toContain('Bắt đầu ván chơi');
    expect(text(el.querySelector('mat-card-title'))).toBe('Tam quốc sát');
  });

  it('the Expansion group in Vietnamese', () => {
    const { fixture, el } = render();
    fixture.componentInstance.modeId.set('identity');
    fixture.detectChanges();
    expect(text(el.querySelector('.expansion .label'))).toBe('Mở rộng');
    expect(text(el)).not.toContain('Chỉ vai của Chủ công được công khai');
  });
});
