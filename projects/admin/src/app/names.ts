import type { LocaleCode } from './i18n/locales';

export type GeneralNames = Record<string, { en: string; vi: string }>;

// "kingdomWars:huang-zhong" and "huang-zhong" both read "Huang Zhong".
export function titleCaseId(id: string): string {
  return id
    .replace(/^kingdomWars:/, '')
    .split(/[-_]/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

// A General's name in the language, from the server's names; the id in Title Case when it has none.
export function generalName(names: GeneralNames, id: string, locale: LocaleCode): string {
  return names[id]?.[locale] ?? titleCaseId(id);
}
