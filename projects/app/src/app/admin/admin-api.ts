import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { AdminGameRow, AdminProfile, AdminSignInBody, AdminUserGames, AdminUserRow, AdminUsersResponse, ProfileMode } from 'protocol';
import { toApiError } from '../auth/auth.service';

// The admin dashboard's API. The session is an HttpOnly cookie the app never sees.
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);

  async users(): Promise<AdminUserRow[]> {
    try {
      return (await firstValueFrom(this.http.get<AdminUsersResponse>('/api/admin/users'))).users;
    } catch (err) {
      throw toApiError(err);
    }
  }

  async profile(userId: string, mode: ProfileMode): Promise<AdminProfile> {
    try {
      return await firstValueFrom(this.http.get<AdminProfile>(`/api/admin/users/${encodeURIComponent(userId)}/profile`, { params: { mode } }));
    } catch (err) {
      throw toApiError(err);
    }
  }

  async games(userId: string): Promise<AdminGameRow[]> {
    try {
      return (await firstValueFrom(this.http.get<AdminUserGames>(`/api/admin/users/${encodeURIComponent(userId)}/games`))).games;
    } catch (err) {
      throw toApiError(err);
    }
  }

  async signIn(body: AdminSignInBody): Promise<void> {
    try {
      await firstValueFrom(this.http.post('/api/admin/sign-in', body));
    } catch (err) {
      throw toApiError(err);
    }
  }

  async signOut(): Promise<void> {
    try {
      await firstValueFrom(this.http.post('/api/admin/sign-out', {}));
    } catch (err) {
      throw toApiError(err);
    }
  }
}
