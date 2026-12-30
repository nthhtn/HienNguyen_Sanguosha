import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { en } from '../../i18n/en';
import type { MessageKey } from '../../i18n/messages';
import { OTHER_RULES_ROOT } from './rules-pages';

const IDENTITY_PREFIX = '/wiki/rules/identity';

// The Rules pages that exist in Guozhan and Identity, by their last address segment. Identity adds `winning` on its own.
export const SHARED_RULES_PAGES = ['overview', 'setup', 'turn', 'attack', 'judgment', 'glossary'] as const;

// The pages Identity has beyond the shared ones.
const IDENTITY_OWN_PAGES = ['winning', 'lord-skills'];
// The pages only Guozhan has.
const GUOZHAN_OWN_PAGES = ['strategic-advantage', 'formation'];
const RULES_ROOT = '/wiki/rules';

// The address of `page` in the mode `target` ('guozhan', 'identity' or 'other'), or that mode's Overview when it has no such page:
// the target of a mode switch, which keeps the reader on the same topic where it can. The Other Modes tab has no pages in common with
// the others: its address opens its first mode.
export function rulesModeLink(target: string, page: string): string {
  if (target === 'other') return OTHER_RULES_ROOT;
  const root = target === 'identity' ? `${RULES_ROOT}/identity` : RULES_ROOT;
  const own = target === 'identity' ? IDENTITY_OWN_PAGES : GUOZHAN_OWN_PAGES;
  const has = (SHARED_RULES_PAGES as readonly string[]).includes(page) || own.includes(page);
  return `${root}/${has ? page : 'overview'}`;
}

const path = (url: string): string => url.split(/[?#]/)[0];

// Which mode's Rules pages are showing, read from the address: Guozhan's are /wiki/rules/<page>, Identity's are
// /wiki/rules/identity/<page>, and the Other Modes tab's are /wiki/rules/other/<mode>. The pages stay one set of components; a sentence that reads differently in Identity has
// a catalog key of its own, `<key>.identity`, which `keyFor` swaps in.
@Injectable({ providedIn: 'root' })
export class RulesMode {
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => path(event.urlAfterRedirects)),
    ),
    { initialValue: path(this.router.url) },
  );

  readonly identity = computed(() => this.url().startsWith(IDENTITY_PREFIX));
  // 'identity', 'other' (the Other Modes tab) or 'guozhan'.
  readonly modeId = computed(() => (this.url().startsWith(OTHER_RULES_ROOT) ? 'other' : this.identity() ? 'identity' : 'guozhan'));
  // The last segment of the address: 'turn' for /wiki/rules/turn and /wiki/rules/identity/turn.
  readonly page = computed(() => this.url().split('/').filter(Boolean).pop() ?? '');

  // The catalog key to show: the Identity sibling of `key` on an Identity page when the catalog has one.
  keyFor(key: MessageKey): MessageKey {
    const sibling = `${key}.identity`;
    return this.identity() && sibling in en ? (sibling as MessageKey) : key;
  }

  // A link to a Rules page, kept inside the current mode: On an Identity page, a link to a page both modes have goes to its
  // Identity copy. Every other address is left as it is.
  pathFor(link: string): string {
    if (!this.identity()) return link;
    const match = /^\/wiki\/rules\/([a-z-]+)$/.exec(link);
    return match && (SHARED_RULES_PAGES as readonly string[]).includes(match[1]) ? `${IDENTITY_PREFIX}/${match[1]}` : link;
  }
}
