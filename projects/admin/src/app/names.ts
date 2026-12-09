import type { AdminGeneralNames } from 'protocol';
import type { LocaleCode } from './i18n/locales';

// Every General's names and classic picture URL, by the id a seat result stores, from the server.
export type GeneralNames = AdminGeneralNames['names'];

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

// A General's classic picture URL from the server; null for an id with no entry, or one with no picture.
export function generalImage(names: GeneralNames, id: string): string | null {
  return names[id]?.image ?? null;
}
