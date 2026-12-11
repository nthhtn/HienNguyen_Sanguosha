import { Component, Injector, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import type { loadArtSets } from './art-set-options';
import { BATTLEFIELD_BACKGROUNDS, BattlefieldBackgrounds } from './battlefield-background.service';
import { FEATURE_FLAGS } from './feature-flags';
import { I18n } from './i18n/i18n.service';
import { LOCALES, LocaleCode } from './i18n/locales';
import type { MessageKey } from './i18n/messages';
import { TPipe } from './i18n/t.pipe';
import { MusicService, SoundEffects } from './music.service';
import { PLAYBACK_SPEEDS, PlaybackSpeed } from './playback-speed.service';

// The bar's one Settings menu (⚙): Battlefield while a battlefield is on screen, the art set while more than one ships,
// the two sound switches, the playback speed while playback settings are on, and the language. Choices live in their own
// services.
@Component({
  selector: 'app-settings-menu',
  imports: [MatButtonModule, MatIconModule, MatMenuModule, TPipe],
  template: `
    <button mat-icon-button type="button" class="settings-menu" [matMenuTriggerFor]="menu" [attr.aria-label]="'nav.settings' | t" [attr.title]="'nav.settings' | t">
      <mat-icon>settings</mat-icon>
    </button>
    <mat-menu #menu="matMenu" class="settings-panel">
      @if (backgrounds.available()) {
        <button mat-menu-item type="button" class="settings-battlefield" [matMenuTriggerFor]="battlefieldMenu"><mat-icon>landscape</mat-icon>{{ 'nav.battlefield' | t }}</button>
      }
      @if (artSetOptions().length > 1) {
        <button mat-menu-item type="button" class="settings-art-set" [matMenuTriggerFor]="artSetMenu"><mat-icon>palette</mat-icon>{{ 'nav.artSet' | t }}</button>
      }
      <button mat-menu-item type="button" class="settings-music" role="menuitemcheckbox" [attr.aria-checked]="music.enabled()" (click)="music.toggle()">
        <mat-icon>{{ music.enabled() ? 'music_note' : 'music_off' }}</mat-icon>{{ 'nav.sound.music' | t }}
      </button>
      <button mat-menu-item type="button" class="settings-effects" role="menuitemcheckbox" [attr.aria-checked]="effects.enabled()" (click)="effects.toggle()">
        <mat-icon>{{ effects.enabled() ? 'volume_up' : 'volume_off' }}</mat-icon>{{ 'nav.sound.effects' | t }}
      </button>
      @if (flags.playbackSettings) {
        <button mat-menu-item type="button" class="settings-speed" [matMenuTriggerFor]="speedMenu"><mat-icon>speed</mat-icon>{{ 'nav.playbackSpeed' | t }}</button>
      }
      <button mat-menu-item type="button" class="settings-language" [matMenuTriggerFor]="languageMenu"><mat-icon>translate</mat-icon>{{ 'nav.language' | t }}</button>
    </mat-menu>

    <mat-menu #battlefieldMenu="matMenu" class="settings-battlefield-panel">
      @for (option of backgroundOptions; track option.value) {
        <button mat-menu-item type="button" role="menuitemradio" [class.active]="backgrounds.choice() === option.value" [attr.aria-checked]="backgrounds.choice() === option.value" (click)="backgrounds.select(option.value)">{{ option.label | t }}</button>
      }
    </mat-menu>
    <mat-menu #artSetMenu="matMenu" class="settings-art-set-panel">
      @for (set of artSetOptions(); track set.id) {
        <button mat-menu-item type="button" role="menuitemradio" class="art-set" [class.active]="artSetInUse() === set.id" [attr.aria-checked]="artSetInUse() === set.id" (click)="chooseArtSet(set.id)">
          <mat-icon>{{ artSetInUse() === set.id ? 'radio_button_checked' : 'radio_button_unchecked' }}</mat-icon>{{ set.name }}
          <span class="coverage">{{ 'artSets.coverage' | t: { count: set.count, total: set.total } }}</span>
        </button>
      }
    </mat-menu>
    <mat-menu #speedMenu="matMenu" class="settings-speed-panel">
      @for (option of speedOptions; track option.id) {
        <button mat-menu-item type="button" role="menuitemradio" [class.active]="playbackSpeed.speed() === option.id" [attr.aria-checked]="playbackSpeed.speed() === option.id" (click)="playbackSpeed.set(option.id)">
          <mat-icon>{{ playbackSpeed.speed() === option.id ? 'radio_button_checked' : 'radio_button_unchecked' }}</mat-icon>{{ option.label | t }}
        </button>
      }
    </mat-menu>
    <mat-menu #languageMenu="matMenu" class="settings-language-panel">
      @for (l of locales; track l.code) {
        <button mat-menu-item type="button" role="menuitemradio" class="lang" [class.active]="i18n.locale() === l.code" [attr.data-locale]="l.code" [attr.aria-checked]="i18n.locale() === l.code" (click)="chooseLanguage(l.code)">
          <img class="flag" [src]="l.flag" alt="" width="24" height="16" />{{ l.nativeName }}
        </button>
      }
    </mat-menu>
  `,
  styles: `
    .settings-menu { color: var(--mat-sys-on-primary); }
    .flag { margin-right: 12px; border-radius: 2px; vertical-align: middle; }
    .coverage { margin-left: 8px; color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
  `,
})
export class SettingsMenu {
  protected readonly flags = inject(FEATURE_FLAGS);
  protected readonly backgrounds = inject(BattlefieldBackgrounds);
  protected readonly music = inject(MusicService);
  protected readonly effects = inject(SoundEffects);
  protected readonly playbackSpeed = inject(PlaybackSpeed);
  protected readonly i18n = inject(I18n);
  protected readonly locales = LOCALES;
  protected readonly backgroundOptions = BATTLEFIELD_BACKGROUNDS.map((value) => ({
    value,
    label: (value === 'default' ? 'nav.battlefield.default' : `nav.battlefield.background${value}`) as MessageKey,
  }));
  protected readonly speedOptions = PLAYBACK_SPEEDS.map((id) => ({ id, label: `speed.${id}` as MessageKey }));

  private readonly injector = inject(Injector);
  private readonly artSets = signal<ReturnType<typeof loadArtSets> | null>(null);
  protected readonly artSetOptions = computed(() => this.artSets()?.options(this.i18n.locale()) ?? []);
  protected readonly artSetInUse = computed(() => this.artSets()?.service.global() ?? null);

  constructor() {
    // A chunk that fails to load (offline, a stale deploy) only leaves the art set out of the menu.
    void import('./art-set-options').then(({ loadArtSets }) => this.artSets.set(loadArtSets(this.injector))).catch(() => undefined);
  }

  protected chooseArtSet(id: string): void {
    this.artSets()?.service.selectGlobal(id);
  }

  protected chooseLanguage(code: LocaleCode): void {
    void this.i18n.setLocale(code);
  }
}
