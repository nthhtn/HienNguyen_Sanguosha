import { inject, Injectable, signal } from '@angular/core';
import type { AdminUserRow } from 'protocol';
import { AdminApi } from './api';
import type { GeneralNames } from './names';

// What the admin app has loaded, shared by the list and the user pages: every user, and every General's name.
// It stays in memory, so Back from a user's page shows the list at once.
@Injectable({ providedIn: 'root' })
export class Directory {
  private readonly api = inject(AdminApi);

  readonly users = signal<AdminUserRow[]>([]);
  readonly names = signal<GeneralNames>({});

  find(id: string): AdminUserRow | undefined {
    return this.users().find((user) => user.id === id);
  }

  // A failed request keeps the names as they were: Generals then show by their ids in Title Case.
  async loadNames(): Promise<void> {
    try {
      this.names.set(await this.api.generalNames());
    } catch {
      // Keep what there is.
    }
  }

  clear(): void {
    this.users.set([]);
    this.names.set({});
  }
}
