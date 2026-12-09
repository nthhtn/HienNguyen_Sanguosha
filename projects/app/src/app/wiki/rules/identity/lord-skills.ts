import { Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { skillIdFromName, skillPreviewUrl, wikiGenerals } from 'content';
import { I18n } from '../../../i18n/i18n.service';
import type { MessageKey } from '../../../i18n/messages';
import { TPipe } from '../../../i18n/t.pipe';
import { wikiGeneralView } from '../../wiki-labels';
import { RichText } from '../rich-text';
import { SceneGeneral } from '../scene/scene-general';

// The nine Lord skills of Identity, in the order the page lists them, each with the General that holds it and the key of
// what it does in Identity (a player's reading of the confirmed rules in the Lord skills design).
const LORD_SKILLS: { general: string; skill: string; note: MessageKey }[] = [
  { general: 'cao-cao', skill: 'escort', note: 'rules.identity.lord.escort' },
  { general: 'liu-bei', skill: 'fierce-general', note: 'rules.identity.lord.fierceGeneral' },
  { general: 'sun-quan', skill: 'rescued', note: 'rules.identity.lord.rescued' },
  { general: 'zhang-jiao', skill: 'amber-sky', note: 'rules.identity.lord.amberSky' },
  { general: 'sun-ce', skill: 'takeover', note: 'rules.identity.lord.takeover' },
  { general: 'cao-pi', skill: 'exaltation', note: 'rules.identity.lord.exaltation' },
  { general: 'dong-zhuo', skill: 'violent-tyrant', note: 'rules.identity.lord.violentTyrant' },
  { general: 'yuan-shao', skill: 'bloodline', note: 'rules.identity.lord.bloodline' },
  { general: 'liu-shan', skill: 'seem-foolish', note: 'rules.identity.lord.seemFoolish' },
];

// Identity's Lord Skills page: for each skill, its General, the deck's text, what it does here and its film.
@Component({
  selector: 'app-rules-identity-lord-skills',
  imports: [MatIconModule, RichText, SceneGeneral, TPipe],
  styleUrls: ['../rules-page.css', '../scene/scene.css'],
  template: `
    <h2>{{ 'rules.identity.group.lordSkills' | t }}</h2>
    <p class="lead">{{ 'rules.identity.lord.lead' | t }}</p>
    <p><app-rich key="rules.identity.lord.intro" /></p>
    @for (entry of entries(); track entry.skillId) {
      <section class="lord-skill">
        <app-scene-general [id]="entry.generalId" size="small" />
        <div class="body">
          <h3>{{ entry.skillName }}</h3>
          <p class="who">{{ entry.generalName }}</p>
          <p class="skill-text">{{ entry.text }}</p>
          <p class="in-identity">
            <b>{{ 'rules.identity.lord.inIdentity' | t }}.</b>&ngsp;<app-rich [key]="entry.note" />
          </p>
          @if (entry.film; as url) {
            @if (playing().has(entry.skillId)) {
              <video class="preview" controls autoplay playsinline [src]="url" [attr.aria-label]="'wiki.skillPreview' | t"></video>
            } @else {
              <button type="button" class="preview-play" (click)="play(entry.skillId)">
                <mat-icon>play_circle</mat-icon>
                {{ 'wiki.playPreview' | t }}
              </button>
            }
          }
        </div>
      </section>
    }
    <h3>{{ 'rules.identity.lord.zuoCiHead' | t }}</h3>
    <p><app-rich key="rules.identity.lord.zuoCi" /></p>
  `,
  styles: `
    .lord-skill { display: flex; gap: 16px; padding: 14px 0; border-top: 1px solid var(--mat-sys-outline-variant); }
    .lord-skill .body { flex: 1; min-width: 0; }
    .lord-skill h3 { margin: 0; }
    .who { margin: 2px 0 6px; color: var(--mat-sys-on-surface-variant); }
    .skill-text { margin: 0 0 6px; white-space: pre-line; }
    .in-identity { margin: 0; }
    .preview-play { display: flex; align-items: center; gap: 4px; margin-top: 8px; padding: 4px 12px 4px 8px; border-radius: 16px; border: 1px solid var(--mat-sys-outline); background: none; color: var(--mat-sys-on-surface); font: var(--mat-sys-label-large); cursor: pointer; }
    .preview-play:hover, .preview-play:focus-visible { background: var(--mat-sys-surface-container-high); }
    .preview-play mat-icon { font-size: 20px; width: 20px; height: 20px; }
    .preview { display: block; width: 100%; max-width: 480px; margin-top: 8px; border-radius: 12px; background: #000; }
    @media (max-width: 599px) { .lord-skill { flex-direction: column; } }
  `,
})
export class RulesIdentityLordSkills {
  private readonly i18n = inject(I18n);
  // The skills whose player is open. A video loads only once the reader asks for it.
  protected readonly playing = signal<ReadonlySet<string>>(new Set());

  protected readonly entries = computed(() => {
    const locale = this.i18n.locale();
    const generals = wikiGenerals();
    return LORD_SKILLS.flatMap(({ general, skill, note }) => {
      const data = generals.find((g) => g.id === general);
      const index = data?.skills.findIndex((s) => skillIdFromName(s.name) === skill) ?? -1;
      if (!data || index === -1) return [];
      const view = wikiGeneralView(data, locale);
      return [
        {
          generalId: general,
          skillId: skill,
          generalName: view.name,
          skillName: view.skills[index].name,
          text: view.skills[index].text,
          note,
          film: skillPreviewUrl(general, data.skills[index].name, locale, data.kingdom),
        },
      ];
    });
  });

  protected play(skillId: string): void {
    this.playing.update((open) => new Set(open).add(skillId));
  }
}
