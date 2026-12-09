import { Injectable, signal } from '@angular/core';

// Whether the admin's session ended: an API call that answers "not signed in" (the session expired, or the server restarted and
// forgot it) reports it here, and the app goes back to the sign-in form. A counter, so every expiry is a change.
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly count = signal(0);
  readonly expired = this.count.asReadonly();

  expire(): void {
    this.count.update((n) => n + 1);
  }
}
