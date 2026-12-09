import { Pipe, PipeTransform, inject } from '@angular/core';
import { I18n } from './i18n.service';
import type { MessageKey, MessageParams } from './messages';

// {{ 'some.key' | t }} or {{ 'some.key' | t: { n: 2 } }}. Impure on purpose: a pure pipe would not run again when only the language changes.
@Pipe({ name: 't', pure: false })
export class TPipe implements PipeTransform {
  private readonly i18n = inject(I18n);

  transform(key: MessageKey, params?: MessageParams): string {
    return this.i18n.t(key, params);
  }
}

// A message a screen holds: a catalog key to translate when shown (so a language switch re-renders it), or text that has no key.
export type Msg = { key: MessageKey; params?: MessageParams } | { text: string };

export const msg = (key: MessageKey, params?: MessageParams): Msg => (params ? { key, params } : { key });

// {{ error() | tm }}. Impure for the same reason.
@Pipe({ name: 'tm', pure: false })
export class TMsgPipe implements PipeTransform {
  private readonly i18n = inject(I18n);

  transform(message: Msg | null | undefined): string {
    if (!message) return '';
    return 'key' in message ? this.i18n.t(message.key, message.params) : message.text;
  }
}
