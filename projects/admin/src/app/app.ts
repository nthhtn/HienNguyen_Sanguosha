import { Component, effect, inject, signal, untracked } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AdminApi, ApiError, errorMsg } from './api';
import { I18n } from './i18n/i18n.service';
import { TMsgPipe, TPipe, type Msg } from './i18n/t.pipe';
import { Directory } from './directory';
import { Session } from './session';
import { Shell } from './shell';
import { SignIn } from './sign-in';

// The admin dashboard: its own app, apart from the game. One main landmark around every screen; the router shows the list or a user's page once signed in.
@Component({
  selector: 'adm-root',
  imports: [RouterOutlet, Shell, SignIn, TPipe, TMsgPipe],
  template: `
    <adm-shell [signedIn]="state() === 'ready'" (signOut)="signOut()" />
    <main>
      @switch (state()) {
        @case ('signIn') {
          @if (loadError()) {
            <p class="load-error" role="alert">{{ loadError() | tm }}</p>
          }
          <adm-sign-in (signedIn)="onSignedIn()" />
        }
        @case ('unavailable') {
          <p class="unavailable">{{ 'admin.unavailable' | t }}</p>
        }
        @case ('ready') {
          <router-outlet />
        }
      }
    </main>
  `,
  styles: [
    `
      .unavailable,
      .load-error {
        margin: 32px var(--gutter);
        text-align: center;
      }
      .load-error {
        color: var(--danger);
      }
    `,
  ],
})
export class App {
  private readonly api = inject(AdminApi);
  private readonly i18n = inject(I18n);
  private readonly directory = inject(Directory);
  private readonly session = inject(Session);

  readonly state = signal<'loading' | 'signIn' | 'unavailable' | 'ready'>('loading');
  readonly loadError = signal<Msg | null>(null);

  constructor() {
    void this.check();
    // A call that answered "not signed in" while a page is open: back to the form. The URL stays, so signing in shows the same page.
    effect(() => {
      this.session.expired();
      untracked(() => {
        if (this.state() !== 'ready') return;
        this.directory.clear();
        this.state.set('signIn');
      });
    });
  }

  // Asks for the users: that answers whether the admin is on, and whether this browser is signed in.
  private async check(): Promise<void> {
    this.loadError.set(null);
    try {
      this.directory.users.set(await this.api.users());
      // The names are not waited for: until they arrive, Generals show by their ids.
      void this.directory.loadNames();
      this.state.set('ready');
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      this.state.set(status === 404 ? 'unavailable' : 'signIn');
      if (status !== 401 && status !== 404) this.loadError.set(errorMsg(err, this.i18n));
    }
  }

  async onSignedIn(): Promise<void> {
    await this.check();
  }

  async signOut(): Promise<void> {
    try {
      await this.api.signOut();
    } catch {
      // The cookie is the server's to end; the app goes back to the form either way.
    }
    this.directory.clear();
    this.loadError.set(null);
    this.state.set('signIn');
  }
}
