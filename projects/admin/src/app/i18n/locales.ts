export type LocaleCode = 'vi' | 'en';

// Vietnamese is the default, also when nothing is stored.
export const DEFAULT_LOCALE: LocaleCode = 'vi';
export const LOCALE_KEY = 'admin.locale';

export const LOCALES: readonly { code: LocaleCode; name: string }[] = [
  { code: 'vi', name: 'Tiếng Việt' },
  { code: 'en', name: 'English' },
];

export function isLocaleCode(value: unknown): value is LocaleCode {
  return value === 'vi' || value === 'en';
}
