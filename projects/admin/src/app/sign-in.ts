import { Component, computed, inject, output, signal } from '@angular/core';
import { AdminApi, ApiError, errorMsg } from './api';
import { I18n } from './i18n/i18n.service';
import { msg, TMsgPipe, TPipe, type Msg } from './i18n/t.pipe';

// The sign-in form: the admin's own username and password, not a player account.
@Component({
  selector: 'adm-sign-in',
  imports: [TPipe, TMsgPipe],
  styleUrl: './sign-in.css',
  template: `
    <section class="card">
      <h2>{{ 'admin.title' | t }}</h2>
      <form (submit)="$event.preventDefault(); submit()">
        <label>
          {{ 'admin.username' | t }}
          <input class="username" autocomplete="username" [value]="username()" (input)="username.set($any($event.target).value)" />
        </label>
        <label>
          {{ 'admin.password' | t }}
          <input class="password" type="password" autocomplete="current-password" [value]="password()" (input)="password.set($any($event.target).value)" />
        </label>
        @if (error()) {
          <p class="error" role="alert">{{ error() | tm }}</p>
        }
        <button class="submit" type="submit" [disabled]="busy() || !canSubmit()">{{ 'admin.signIn' | t }}</button>
      </form>
    </section>
  `,
})
export class SignIn {
  private readonly api = inject(AdminApi);
  private readonly i18n = inject(I18n);

  readonly signedIn = output<void>();
  readonly username = signal('');
  readonly password = signal('');
  readonly error = signal<Msg | null>(null);
  readonly busy = signal(false);
  protected readonly canSubmit = computed(() => this.username().trim() !== '' && this.password() !== '');

  async submit(): Promise<void> {
    if (this.busy() || !this.canSubmit()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.api.signIn({ username: this.username().trim(), password: this.password() });
      this.password.set('');
      this.signedIn.emit();
    } catch (err) {
      this.error.set(err instanceof ApiError && err.code === 'invalid_credentials' ? msg('admin.invalidCredentials') : errorMsg(err, this.i18n));
    } finally {
      this.busy.set(false);
    }
  }
}
