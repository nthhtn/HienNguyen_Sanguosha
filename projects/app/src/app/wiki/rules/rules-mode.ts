import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { en } from '../../i18n/en';
import type { MessageKey } from '../../i18n/messages';
import { CUSTOM_RULES_MODES, CUSTOM_SHARED_PAGES, type CustomRulesMode } from './rules-pages';

const IDENTITY_PREFIX = '/wiki/rules/identity';

// The Rules pages that exist in both modes, by their last address segment. Identity adds `winning` on its own.
export const SHARED_RULES_PAGES = ['overview', 'setup', 'turn', 'attack', 'judgment', 'glossary'] as const;

// The pages Identity has beyond the shared ones.
const IDENTITY_OWN_PAGES = ['winning', 'lord-skills'];
const RULES_ROOT = '/wiki/rules';

// The address of `page` in the mode `target` ('guozhan', 'identity' or a custom mode's id), or that mode's Overview when it has no
// such page: the target of a mode switch, which keeps the reader on the same topic where it can.
export function rulesModeLink(target: string, page: string): string {
  const custom = CUSTOM_RULES_MODES.find((mode) => mode.id === target);
  if (custom) {
    const has = page === 'overview' || (CUSTOM_SHARED_PAGES as readonly string[]).includes(page);
    return `${RULES_ROOT}/${custom.slug}/${has ? page : 'overview'}`;
  }
  const root = target === 'identity' ? `${RULES_ROOT}/identity` : RULES_ROOT;
  const has = (SHARED_RULES_PAGES as readonly string[]).includes(page) || (target === 'identity' && IDENTITY_OWN_PAGES.includes(page));
  return `${root}/${has ? page : 'overview'}`;
}

const path = (url: string): string => url.split(/[?#]/)[0];

// Which mode's Rules pages are showing, read from the address: Guozhan's are /wiki/rules/<page>, Identity's are
// /wiki/rules/identity/<page>. The pages stay one set of components; a sentence that reads differently in Identity has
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

  // The custom mode whose pages are showing, if any.
  readonly custom = computed<CustomRulesMode | undefined>(() => CUSTOM_RULES_MODES.find((mode) => this.url().startsWith(`${RULES_ROOT}/${mode.slug}/`)));
  // Whether Identity's copy of the text and pages shows: in Identity, and in every custom mode, which are Single General games.
  readonly identity = computed(() => this.url().startsWith(IDENTITY_PREFIX) || this.custom() !== undefined);
  // 'identity', a custom mode's id or 'guozhan'.
  readonly modeId = computed(() => this.custom()?.id ?? (this.url().startsWith(IDENTITY_PREFIX) ? 'identity' : 'guozhan'));
  // The last segment of the address: 'turn' for /wiki/rules/turn and /wiki/rules/identity/turn.
  readonly page = computed(() => this.url().split('/').filter(Boolean).pop() ?? '');

  // The catalog key to show: a custom mode's own sibling (`<key>.<modeId>`), else the Identity sibling on an Identity page, when the
  // catalog has one.
  keyFor(key: MessageKey): MessageKey {
    const own = this.custom() && `${key}.${this.custom()!.id}`;
    if (own && own in en) return own as MessageKey;
    const sibling = `${key}.identity`;
    return this.identity() && sibling in en ? (sibling as MessageKey) : key;
  }

  // A link to a Rules page, kept inside the current mode: On an Identity page, a link to a page both modes have goes to its
  // Identity copy; in a custom mode, a link to Identity's or Guozhan's copy goes to the mode's own page (Setup and Winning
  // are its Rules page). Every other address is left as it is.
  pathFor(link: string): string {
    const custom = this.custom();
    if (custom) {
      const match = /^\/wiki\/rules\/(?:identity\/)?([a-z-]+)$/.exec(link);
      if (!match) return link;
      const page = ['setup', 'winning'].includes(match[1]) ? 'rules' : match[1];
      const has = page === 'rules' || page === 'overview' || (CUSTOM_SHARED_PAGES as readonly string[]).includes(page);
      return has ? `${RULES_ROOT}/${custom.slug}/${page}` : link;
    }
    if (!this.identity()) return link;
    const match = /^\/wiki\/rules\/([a-z-]+)$/.exec(link);
    return match && (SHARED_RULES_PAGES as readonly string[]).includes(match[1]) ? `${IDENTITY_PREFIX}/${match[1]}` : link;
  }
}
