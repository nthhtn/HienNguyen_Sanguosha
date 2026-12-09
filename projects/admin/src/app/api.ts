import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, type Observable } from 'rxjs';
import type { AdminGameRow, AdminGeneralNames, AdminGeneralsResponse, AdminGeneralTotal, AdminModesResponse, AdminModeTotal, AdminProfile, AdminSignInBody, AdminUserGames, AdminUserRow, AdminUsersResponse, ProfileMode } from 'protocol';
import { I18n } from './i18n/i18n.service';
import type { Msg } from './i18n/t.pipe';
import { Session } from './session';

// A failed call: the server's code and message, and the HTTP status (0 when the server could not be reached).
export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function toApiError(err: unknown): ApiError {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as { code?: unknown; message?: unknown } | null;
    if (body && typeof body.code === 'string' && typeof body.message === 'string') return new ApiError(body.code, body.message, err.status);
    if (err.status === 0) return new ApiError('network', "Can't reach the server", 0);
    return new ApiError('internal', 'Something went wrong', err.status);
  }
  return new ApiError('internal', 'Something went wrong', 0);
}

// What to show for a failed call, in the app's language: the catalog's text for a code it knows, else the server's own message.
export function errorMsg(err: unknown, i18n: I18n): Msg {
  if (!(err instanceof ApiError)) return { key: 'error.internal' };
  const key = `error.${err.code}`;
  return i18n.has(key) ? { key } : { text: err.message };
}

// The admin API. The session is an HttpOnly cookie the app never sees.
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);

  async users(): Promise<AdminUserRow[]> {
    return (await this.call(this.http.get<AdminUsersResponse>('/api/admin/users'))).users;
  }

  profile(userId: string, mode: ProfileMode): Promise<AdminProfile> {
    return this.call(this.http.get<AdminProfile>(`/api/admin/users/${encodeURIComponent(userId)}/profile`, { params: { mode } }));
  }

  async games(userId: string): Promise<AdminGameRow[]> {
    return (await this.call(this.http.get<AdminUserGames>(`/api/admin/users/${encodeURIComponent(userId)}/games`))).games;
  }

  async generalNames(): Promise<AdminGeneralNames['names']> {
    return (await this.call(this.http.get<AdminGeneralNames>('/api/admin/general-names'))).names;
  }

  // Every General humans played, across all users.
  async generals(mode: ProfileMode): Promise<AdminGeneralTotal[]> {
    return (await this.call(this.http.get<AdminGeneralsResponse>('/api/admin/generals', { params: { mode } }))).generals;
  }

  // Every game mode, across all users.
  async modes(mode: ProfileMode): Promise<AdminModeTotal[]> {
    return (await this.call(this.http.get<AdminModesResponse>('/api/admin/modes', { params: { mode } }))).modes;
  }

  async signIn(body: AdminSignInBody): Promise<void> {
    await this.call(this.http.post('/api/admin/sign-in', body));
  }

  async signOut(): Promise<void> {
    await this.call(this.http.post('/api/admin/sign-out', {}));
  }

  private async call<T>(request: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(request);
    } catch (err) {
      const error = toApiError(err);
      // The session ended: the app goes back to the sign-in form. A refused sign-in is a different 401 (invalid_credentials).
      if (error.code === 'not_signed_in') this.session.expire();
      throw error;
    }
  }
}
