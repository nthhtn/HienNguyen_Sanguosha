import type { Injector } from '@angular/core';
import { artSetName, DEFAULT_ART_SET } from 'content';
import { ArtSets } from './art-sets.service';
import type { LocaleCode } from './i18n/locales';

export interface ArtSetOption {
  id: string;
  name: string;
  // How many Generals the set has art for, out of `total` (the Classic set's count).
  count: number;
  total: number;
}

// The art sets the Settings menu offers, and the service that holds the choice. Loaded after start-up by `SettingsMenu`:
// both need the content package, which would otherwise weigh on every first load.
export function loadArtSets(injector: Injector): { service: ArtSets; options(locale: LocaleCode): ArtSetOption[] } {
  const service = injector.get(ArtSets);
  const catalog = service.catalog;
  const total = catalog.sets[DEFAULT_ART_SET].portraits.length;
  return {
    service,
    options: (locale) => catalog.order.map((id) => ({ id, name: artSetName(catalog.sets[id], locale), count: catalog.sets[id].portraits.length, total })),
  };
}
