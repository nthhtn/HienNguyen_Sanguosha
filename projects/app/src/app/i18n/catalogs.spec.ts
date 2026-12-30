import { DEFAULT_CATALOG_LOADERS } from './catalogs';
import { en } from './en';
import { LOCALES } from './locales';
import type { MessageKey } from './messages';
import review from '../../../../content/data/locales/vi/review.json';

// Each placeholder once: a language may repeat a name another uses only once.
const placeholders = (message: string) => [...new Set([...message.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
const keys = Object.keys(en) as MessageKey[];

describe.each(LOCALES.map((l) => l.code))('catalog %s', (code) => {
  it('has exactly the English keys', async () => {
    const messages = await DEFAULT_CATALOG_LOADERS[code]();
    expect(Object.keys(messages).sort()).toEqual([...keys].sort());
  });

  it('keeps every placeholder of the English message', async () => {
    const messages = await DEFAULT_CATALOG_LOADERS[code]();
    for (const key of keys) {
      expect({ key, placeholders: placeholders(messages[key]) }).toEqual({ key, placeholders: placeholders(en[key]) });
    }
  });

  it('has no empty messages', async () => {
    const messages = await DEFAULT_CATALOG_LOADERS[code]();
    for (const key of keys) expect({ key, empty: messages[key].trim() === '' }).toEqual({ key, empty: false });
  });
});

// Every new Hulao Gate message, in both languages and as draft until a native speaker reviews the Vietnamese.
describe('Hulao Gate messages', () => {
  const hulaoKeys = keys.filter((key) => /hulaoGate|\.lubu|^role\.(lubu|vanguard|center|marshal)$|deathPenalty|history\.(retreated|regrouped)|seat\.(retreat|lubuForm)|notice\.lubuEnraged|over\.(sideWins|sub\.side)\.(lubu|ally)|over\.group\.(LubuSide|Allies)/.test(key));

  it('finds the messages it checks', () => {
    expect(hulaoKeys.length).toBeGreaterThan(40);
  });

  it.each(LOCALES.map((l) => l.code))('%s holds every one, and no English title is a raw id', async (code) => {
    const messages = await DEFAULT_CATALOG_LOADERS[code]();
    for (const key of hulaoKeys) {
      expect({ key, present: typeof messages[key] === 'string' && messages[key].trim() !== '' }).toEqual({ key, present: true });
      expect({ key, raw: /hulao-gate|[a-z]+-[a-z]+-seat/.test(messages[key]) }).toEqual({ key, raw: false });
    }
  });

  it('the Vietnamese ones are reported as draft until reviewed', () => {
    for (const key of hulaoKeys) expect(review.ui).not.toContain(key);
  });

  it('the terms are the spec\'s', async () => {
    const vi = await DEFAULT_CATALOG_LOADERS['vi']();
    expect([vi['setup.mode.hulaoGate'], vi['role.lubu'], vi['role.vanguard'], vi['role.center'], vi['role.marshal'], vi['seat.retreat'], vi['over.group.Allies']]).toEqual(['Hổ Lao Quan', 'Lã Bố', 'Tiên phong', 'Trung quân', 'Đại tướng', 'Hưu chỉnh', 'Liên quân']);
    expect(vi['history.regrouped']).toContain('trùng chỉnh');
  });
});

describe('role messages', () => {
  const roleKeys = ['role.lord', 'role.loyalist', 'role.rebel', 'role.traitor', 'role.yourRole'] as MessageKey[];

  it.each(LOCALES.map((l) => l.code))('%s holds every role key', async (code) => {
    const messages = await DEFAULT_CATALOG_LOADERS[code]();
    for (const key of roleKeys) expect({ key, present: typeof messages[key] === 'string' }).toEqual({ key, present: true });
  });

  it('the Vietnamese role messages are reported as draft until reviewed', () => {
    for (const key of roleKeys) expect(review.ui).not.toContain(key);
  });
});
