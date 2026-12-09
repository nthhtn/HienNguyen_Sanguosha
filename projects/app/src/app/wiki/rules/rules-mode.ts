import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { en } from '../../i18n/en';
import type { MessageKey } from '../../i18n/messages';

const IDENTITY_PREFIX = '/wiki/rules/identity';

// The Rules pages that exist in both modes, by their last address segment. Identity adds `winning` on its own.
export const SHARED_RULES_PAGES = ['overview', 'setup', 'turn', 'attack', 'judgment', 'glossary'] as const;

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

  readonly identity = computed(() => this.url().startsWith(IDENTITY_PREFIX));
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
