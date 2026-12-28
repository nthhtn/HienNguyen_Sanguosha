import { Component, computed, inject, input } from '@angular/core';
import { cardArtUrl, croppedCardArtUrl, generalSkinUrl } from 'content';
import { ArtSets } from '../art-sets.service';

@Component({
  selector: 'app-card-art',
  template: `
    @if (url(); as url) {
      <img [src]="url" [alt]="label()" class="card-art" [class.small]="size() === 'small'" [class.large]="size() === 'large'" [class.tiny]="size() === 'tiny'" />
    } @else {
      <div class="card-art card-art-placeholder" [class.small]="size() === 'small'" [class.large]="size() === 'large'" [class.tiny]="size() === 'tiny'">{{ label() }}</div>
    }
  `,
  styles: `
    .card-art {
      box-sizing: border-box;
      height: 96px;
      width: 70px;
      object-fit: cover;
      border-radius: 4px;
      border: 1px solid #888;
      /* The browser draws the alt text in the image's box until the picture has loaded; keep it for screen readers
         but out of sight, so a card never flashes its name as plain text first. */
      color: transparent;
    }

    .card-art.large {
      height: 220px;
      width: 160px;
      border: none;
      border-radius: 0;
    }

    .card-art.tiny {
      height: 36px;
      width: 26px;
      border-radius: 2px;
      font-size: 0.45em;
    }

    .card-art.small {
      height: 60px;
      width: 44px;
      /* Exactly fills a 44×60 equipment slot, border included. */
      box-sizing: border-box;
    }

    .card-art-placeholder {
      display: flex;
      align-items: safe center;
      justify-content: center;
      text-align: center;
      font-size: 0.7em;
      /* Its own, or the board's near-zero line-height prints a wrapped name's lines over each other. */
      line-height: 1.15;
      /* A name too long for the box is cut off inside it, keeping its start. */
      overflow: hidden;
      overflow-wrap: anywhere;
      padding: 2px;
      background: #eee;
      color: #444;
      box-sizing: border-box;
    }

    /* Smaller text, so an equipment name such as Breastplate is not broken in two. */
    .card-art-placeholder.small {
      font-size: 0.55em;
      padding: 0;
    }

    /* The smallest box has no room to spare for padding: four short words only just fit. */
    .card-art-placeholder.tiny {
      padding: 0 1px;
    }
  `,
})
export class CardArt {
  readonly id = input.required<string>();
  readonly label = input.required<string>();
  readonly size = input<'normal' | 'small' | 'large' | 'tiny'>('normal');

  // A General shown on the Play screen uses its skin; the Wiki keeps the original art.
  readonly skin = input(false);

  // A card shown on the Play screen uses its cropped art.
  readonly cropped = input(false);

  private readonly artSets = inject(ArtSets);

  protected readonly url = computed(() => {
    if (this.skin()) return generalSkinUrl(this.id(), this.artSets.choice());
    return this.cropped() ? croppedCardArtUrl(this.id()) : cardArtUrl(this.id());
  });
}
