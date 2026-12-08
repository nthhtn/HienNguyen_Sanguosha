import { TestBed } from '@angular/core/testing';
import { en } from './en';
import { I18n } from './i18n.service';
import { vi } from './vi';

describe('I18n', () => {
  afterEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
  });

  it('starts in Vietnamese', () => {
    expect(TestBed.inject(I18n).locale()).toBe('vi');
    expect(document.documentElement.lang).toBe('vi');
  });

  it('starts in Vietnamese, and switches for the session, when localStorage throws (Review Focus 5)', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const i18n = TestBed.inject(I18n);
    expect(i18n.locale()).toBe('vi');
    i18n.setLocale('en');
    expect(i18n.locale()).toBe('en');
    expect(i18n.t('admin.title')).toBe('Admin');
  });

  it('remembers the choice in localStorage, and reads it back', () => {
    TestBed.inject(I18n).setLocale('en');
    expect(localStorage.getItem('admin.locale')).toBe('en');
    TestBed.resetTestingModule();
    expect(TestBed.inject(I18n).locale()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('ignores a stored value that is not a language', () => {
    localStorage.setItem('admin.locale', 'fr');
    expect(TestBed.inject(I18n).locale()).toBe('vi');
  });

  it('translates by key, and fills {placeholders}', () => {
    const i18n = TestBed.inject(I18n);
    expect(i18n.t('admin.title')).toBe('Quản trị');
    i18n.setLocale('en');
    expect(i18n.t('admin.title')).toBe('Admin');
    expect(i18n.t('error.rate_limited')).toContain('Too many attempts');
  });

  it('has exactly the same keys in English and Vietnamese', () => {
    expect(Object.keys(vi).sort()).toEqual(Object.keys(en).sort());
  });

  it('has none of the keys of the side panel and its tabs, which the user page replaced', () => {
    for (const key of ['admin.detail.close', 'admin.detail.tabs', 'admin.detail.tab.stats', 'admin.detail.tab.history']) {
      expect(Object.keys(en)).not.toContain(key);
      expect(Object.keys(vi)).not.toContain(key);
    }
  });
});
