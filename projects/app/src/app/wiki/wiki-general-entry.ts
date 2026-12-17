import { Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { generalDeathVoiceUrl, skillPreviewUrl, type WikiGeneral } from 'content';
import { I18n } from '../i18n/i18n.service';
import { TPipe } from '../i18n/t.pipe';
import type { MessageKey } from '../i18n/messages';
import { SkillTraits } from '../skill-traits';
import { SoundEffects } from '../music.service';
import { CardArt } from '../game-board/card-art';
import { HpIcons } from '../hp-icons';
import { GeneralArtButton } from './general-art-button';
import { wikiGeneralView, wikiPackLabel } from './wiki-labels';

// One general in the Wiki: art beside everything the data knows about it.
@Component({
  selector: 'app-wiki-general-entry',
  imports: [SkillTraits, CardArt, GeneralArtButton, HpIcons, MatIconModule, TPipe],
  template: `
    <article class="entry kingdom-{{ general().kingdom }}" [attr.data-id]="general().id">
      <div class="art">
        <app-card-art [skin]="true" [id]="general().id" [label]="view().name" size="large" />
        <app-general-art-button [general]="general().id" />
      </div>
      <div class="body">
        <header>
          <h4>
            <span class="name">{{ view().name }}</span>
            @if (general().nameZh; as zh) {
              <span class="zh">{{ zh }}</span>
            }
          </h4>
          <span class="badge" [class.on]="general().skillsInGame">
            {{ (general().skillsInGame ? 'wiki.skillsInGame' : 'wiki.skillsNotInGame') | t }}
          </span>
        </header>
        @if (view().title; as title) {
          <p class="title">
            {{ title }}
            @if (general().titleZh; as titleZh) {
              <span class="zh">{{ titleZh }}</span>
            }
          </p>
        }
        <p class="meta">
          <span class="kingdom-tag">{{ kingdomKey() | t }}</span>
          <span class="expansion-tag">{{ packLabel() }}</span>
          <span class="gender-tag">{{ (general().gender === 'female' ? 'wiki.female' : 'wiki.male') | t }}</span>
          @if (general().maxHp !== null) {
            <span class="hearts" [attr.aria-label]="'wiki.hp' | t: { n: general().maxHp ?? 0 }">
            <app-hp-icons [hp]="general().maxHp ?? 0" [size]="18" />
          </span>
          } @else {
            <span class="gap">{{ 'wiki.noHp' | t }}</span>
          }
        </p>
        @if (voiceUrl(); as url) {
          <p class="voices">
            <span class="voices-label">{{ 'wiki.voice' | t }}</span>
            <button type="button" class="voice" [attr.aria-label]="'wiki.playDeathVoice' | t" [attr.title]="'wiki.playDeathVoice' | t" (click)="play(url)">
              <mat-icon>graphic_eq</mat-icon>
            </button>
          </p>
        }
        <ul class="skills">
          @for (skill of general().skills; track skill.name; let i = $index) {
            <li>
              <strong>{{ view().skills[i].name }}</strong>
              <app-skill-traits [traits]="skill.traits" />
              @if (skill.nameZh; as zh) {
                <span class="zh">{{ zh }}</span>
              }
              <span class="skill-text">{{ view().skills[i].text }}</span>
              @if (skill.status !== 'working') {
                <span class="skill-status" [attr.data-status]="skill.status">{{ statusLabels[skill.status] | t }}</span>
              }
              @if (previews()[skill.name]; as url) {
                @if (playing().has(skill.name)) {
                  <video class="preview" controls autoplay playsinline [src]="url" [attr.aria-label]="'wiki.skillPreview' | t"></video>
                } @else {
                  <button type="button" class="preview-play" (click)="playPreview(skill.name)">
                    <mat-icon>play_circle</mat-icon>
                    {{ 'wiki.playPreview' | t }}
                  </button>
                }
              }
            </li>
          } @empty {
            <li class="gap">{{ 'wiki.noSkills' | t }}</li>
          }
        </ul>
      </div>
    </article>
  `,
  styles: `
    .voices { display: flex; align-items: center; gap: 6px; margin: 8px 0 0; }
    .voices-label { font-weight: 600; }
    .voice { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; padding: 0; border-radius: 16px; border: none; background: none; color: var(--mat-sys-on-surface); cursor: pointer; }
    .voice:hover, .voice:focus-visible { background: var(--mat-sys-surface-container-high); }
    .voice mat-icon { font-size: 24px; width: 24px; height: 24px; }
    .entry { display: flex; gap: 16px; padding: 16px 0; border-bottom: 1px solid var(--mat-sys-outline-variant); }
    .art { display: grid; justify-items: center; align-content: start; gap: 8px; }
    .body { flex: 1; min-width: 0; }
    header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px; }
    h4 { margin: 0; font: var(--mat-sys-title-large); }
    .zh { margin-left: 8px; color: var(--mat-sys-on-surface-variant); }
    .badge { padding: 2px 10px; border-radius: 12px; border: 1px solid var(--mat-sys-outline); font: var(--mat-sys-label-medium); }
    .badge.on { background: var(--mat-sys-primary); color: var(--mat-sys-on-primary); border-color: var(--mat-sys-primary); }
    .title { margin: 4px 0; font-style: italic; }
    .meta { display: flex; align-items: center; gap: 8px; margin: 8px 0; }
    .kingdom-Wei { --kingdom: #3f6fd8; }
    .kingdom-Shu { --kingdom: #d84a3f; }
    .kingdom-Wu { --kingdom: #2f9e58; }
    .kingdom-Qun { --kingdom: #8a7f8c; }
    .kingdom-God { --kingdom: #9a7b10; }
    .kingdom-tag { padding: 0 8px; border-radius: 8px; color: #fff; background: var(--kingdom); font: var(--mat-sys-label-medium); }
    .expansion-tag, .gender-tag { padding: 0 8px; border-radius: 8px; border: 1px solid var(--mat-sys-outline); font: var(--mat-sys-label-medium); }
    .skill-status { display: block; width: fit-content; margin-top: 2px; padding: 0 8px; border-radius: 8px; border: 1px solid var(--mat-sys-outline); font: var(--mat-sys-label-small); color: var(--mat-sys-on-surface-variant); }
    .hearts { display: inline-flex; }
    .skills { margin: 0; padding-left: 18px; }
    .skills li { margin: 4px 0; }
    .skill-text { margin-left: 6px; }
    .preview-play { display: flex; align-items: center; gap: 4px; margin-top: 6px; padding: 4px 12px 4px 8px; border-radius: 16px; border: 1px solid var(--mat-sys-outline); background: none; color: var(--mat-sys-on-surface); font: var(--mat-sys-label-large); cursor: pointer; }
    .preview-play:hover, .preview-play:focus-visible { background: var(--mat-sys-surface-container-high); }
    .preview-play mat-icon { font-size: 20px; width: 20px; height: 20px; }
    .preview { display: block; width: 100%; max-width: 480px; margin-top: 8px; border-radius: 12px; background: #000; }
    .gap { color: var(--mat-sys-on-surface-variant); font-style: italic; }
    @media (max-width: 599px) { .entry { flex-direction: column; } }
  `,
})
export class WikiGeneralEntry {
  private readonly i18n = inject(I18n);
  private readonly effects = inject(SoundEffects);
  readonly general = input.required<WikiGeneral>();
  // The words for a skill's state. A Lord skill and a skill the game lacks reuse the Wiki's existing lines.
  protected readonly statusLabels: Record<WikiGeneral['skills'][number]['status'], MessageKey> = {
    working: 'wiki.skillStatus.working',
    lord: 'wiki.lordNote',
    missing: 'wiki.notInGame',
  };
  // The General's recorded voice (its death cry), if it has one.
  protected readonly voiceUrl = computed(() => generalDeathVoiceUrl(this.general().id));
  protected play(url: string): void {
    this.effects.previewUrl(url);
  }
  // Each Lord skill's preview video in the app's language, by skill name. Only a Lord skill's: the films are theirs, and a base
  // skill of the same name is not guaranteed to be the one a Kingdom Wars film shows.
  protected readonly previews = computed(() =>
    Object.fromEntries(
      this.general()
        .skills.filter((s) => s.status === 'lord')
        .map((s) => [s.name, skillPreviewUrl(this.general().id, s.name, this.i18n.locale(), this.general().kingdom)] as const)
        .filter(([, url]) => url !== null),
    ),
  );
  // The skills whose player is open. A video loads only once the reader asks for it.
  protected readonly playing = signal<ReadonlySet<string>>(new Set());
  protected playPreview(skillName: string): void {
    this.playing.update((open) => new Set(open).add(skillName));
  }
  protected readonly view = computed(() => wikiGeneralView(this.general(), this.i18n.locale()));
  protected readonly kingdomKey = computed((): MessageKey => `label.kingdom.${this.general().kingdom}`);
  protected readonly packLabel = computed(() => wikiPackLabel(this.general().expansion, this.i18n.translator));
}
