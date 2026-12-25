import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import type { LoginRequest, MeResponse } from '@solarcalc/shared';
import { type Observable, catchError, map, of, tap } from 'rxjs';

/** Whether the owner is signed in, as far as the server has told us. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly isSignedIn = signal(false);
  readonly signedIn = this.isSignedIn.asReadonly();

  /** Asks the server whether the session cookie is still good; remembered once it is. */
  check(): Observable<boolean> {
    if (this.isSignedIn()) return of(true);
    return this.http.get<MeResponse>('/api/auth/me').pipe(
      tap(() => this.isSignedIn.set(true)),
      map(() => true),
      // Without the server's word that there is a session, only the login page is shown.
      catchError(() => of(false)),
    );
  }

  login(request: LoginRequest): Observable<void> {
    return this.http
      .post<void>('/api/auth/login', request)
      .pipe(tap(() => this.isSignedIn.set(true)));
  }

  /** Only a session the server has ended counts as logged out, so a failure goes to the caller. */
  logout(): Observable<void> {
    return this.http.post<void>('/api/auth/logout', {}).pipe(tap(() => this.markSignedOut()));
  }

  /** The session is over, by logout or because the server rejected it. */
  markSignedOut(): void {
    this.isSignedIn.set(false);
  }
}
