import { Component, input, linkedSignal } from '@angular/core';

// A small General portrait: the game's classic art, from a URL the server sent. It shows nothing when there is no URL or the image
// fails to load, so a missing picture leaves the name alone and never a broken-image icon. Beside a name, give it alt="" (the name
// already says who it is).
@Component({
  selector: 'adm-general-picture',
  styleUrl: './general-picture.css',
  template: `
    @if (src() && !failed()) {
      <img class="picture" [src]="src()" [alt]="alt()" loading="lazy" (error)="failed.set(true)" />
    }
  `,
})
export class GeneralPicture {
  readonly src = input<string | null>(null);
  readonly alt = input('');
  // Reset when a different picture is given.
  protected readonly failed = linkedSignal<string | null, boolean>({ source: this.src, computation: () => false });
}
