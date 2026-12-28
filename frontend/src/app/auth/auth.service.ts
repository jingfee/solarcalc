import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import type { LoginRequest, MeResponse } from '@solarcalc/shared';
import { type Observable, catchError, from, map, of, switchMap, tap, throwError } from 'rxjs';
import { Offline, isOfflineFailure } from '../offline/offline.service';
import { clearSavedData, hasSavedData } from '../offline/saved-data';
import { PendingLogout } from './pending-logout';

/** Whether the owner is signed in, as far as the server has told us. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly offline = inject(Offline);
  private readonly pendingLogout = inject(PendingLogout);
  private readonly isSignedIn = signal(false);
  readonly signedIn = this.isSignedIn.asReadonly();

  /**
   * Asks the server whether the session cookie is still good; remembered once it is.
   *
   * While the app is starting, a device with saved data lets the owner in at once, without
   * waiting for the server (ADR 0001): logging out deletes saved data, so it means the owner was
   * signed in here. If the session has ended on the server, the background refresh gets a 401 and
   * the auth interceptor sends the owner to the login page.
   */
  check(): Observable<boolean> {
    // Signed out offline: the server session may still be live, but the owner chose to leave.
    if (this.pendingLogout.isPending()) return of(false);
    if (this.isSignedIn()) return of(true);
    if (!this.offline.isStarting()) return this.askServer();
    return from(hasSavedData()).pipe(
      switchMap((saved) => (saved ? this.letIn() : this.askServer())),
    );
  }

  login(request: LoginRequest): Observable<void> {
    return this.http.post<void>('/api/auth/login', request).pipe(
      tap(() => {
        this.isSignedIn.set(true);
        // A new session: ending "the" session later would end this one.
        this.pendingLogout.clear();
      }),
    );
  }

  /**
   * Online, the server ends the session and then saved data is deleted. Offline (or when the
   * server cannot be reached) saved data is deleted at once and the server is told on the next
   * reconnect (ADR 0001).
   */
  logout(): Observable<void> {
    if (this.offline.isOffline()) return of(this.logoutOffline());
    return this.http.post<void>('/api/auth/logout', {}).pipe(
      // Only a session the server has ended counts as logged out, so another failure goes to
      // the caller.
      tap(() => this.markSignedOut()),
      catchError((error: unknown) => {
        if (!isOfflineFailure(error)) return throwError(() => error);
        return of(this.logoutOffline());
      }),
    );
  }

  /** The session is over, by logout or because the server rejected it. */
  markSignedOut(): void {
    this.isSignedIn.set(false);
    void clearSavedData();
  }

  private letIn(): Observable<boolean> {
    this.isSignedIn.set(true);
    return of(true);
  }

  private askServer(): Observable<boolean> {
    return this.http.get<MeResponse>('/api/auth/me').pipe(
      tap(() => this.isSignedIn.set(true)),
      map(() => true),
      // Without the server's word, or saved data from a session, only the login page is shown.
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 401) return of(false);
        return from(hasSavedData()).pipe(switchMap((saved) => (saved ? this.letIn() : of(false))));
      }),
    );
  }

  private logoutOffline(): void {
    this.pendingLogout.remember();
    this.markSignedOut();
  }
}
