import { Injectable, signal } from '@angular/core';
import { en } from './en';
import { DEFAULT_LOCALE, isLocaleCode, LOCALE_KEY, type LocaleCode } from './locales';
import type { MessageKey, MessageParams, Messages } from './messages';
import { vi } from './vi';

const CATALOGS: Record<LocaleCode, Messages> = { en, vi };

// Fills {name} placeholders; a missing param leaves its placeholder visible.
function format(template: string, params?: MessageParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => (Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : placeholder));
}

function readLocale(): LocaleCode {
  try {
    const saved = localStorage.getItem(LOCALE_KEY);
    return isLocaleCode(saved) ? saved : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

// The admin app's language: Vietnamese unless the owner chose English. Storage may be blocked: the choice then lasts for the session.
@Injectable({ providedIn: 'root' })
export class I18n {
  readonly locale = signal<LocaleCode>(readLocale());

  constructor() {
    this.syncDocument();
  }

  setLocale(code: LocaleCode): void {
    this.locale.set(code);
    try {
      localStorage.setItem(LOCALE_KEY, code);
    } catch {
      // Blocked storage: the choice lasts for this session only.
    }
    this.syncDocument();
  }

  // Reads the locale signal, so a template that calls it re-renders on a language change.
  t(key: MessageKey, params?: MessageParams): string {
    return format(CATALOGS[this.locale()][key], params);
  }

  has(key: string): key is MessageKey {
    return Object.prototype.hasOwnProperty.call(en, key);
  }

  private syncDocument(): void {
    document.documentElement.lang = this.locale();
  }
}
