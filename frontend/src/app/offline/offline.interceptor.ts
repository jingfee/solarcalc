import {
  HttpErrorResponse,
  HttpEventType,
  type HttpEvent,
  type HttpHandlerFn,
  type HttpInterceptorFn,
  type HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { inject } from '@angular/core';
import {
  type Observable,
  catchError,
  defer,
  filter,
  from,
  of,
  switchMap,
  tap,
  throwError,
  timeout,
} from 'rxjs';
import { Offline, isOfflineFailure } from './offline.service';
import { savedResponse } from './saved-data';

/** The server asks another site before answering these, which may well take long. */
const SLOW_READS = '/api/variable-supply-price/';

/** An answer older than this was most likely the service worker's copy. */
const OLD_ANSWER_MS = 60_000;

function isOld(event: HttpEvent<unknown>): boolean {
  if (!(event instanceof HttpResponse)) return false;
  return Date.now() - Date.parse(event.headers.get('Date') ?? '') > OLD_ANSWER_MS;
}

function noResponse(request: HttpRequest<unknown>): HttpErrorResponse {
  return new HttpErrorResponse({ status: 0, url: request.urlWithParams, statusText: 'Offline' });
}

/** Answers from saved data; a read that was never saved fails as if there were no response. */
function fromSaved(request: HttpRequest<unknown>): Observable<HttpResponse<unknown>> {
  return defer(async () => {
    const saved = await savedResponse(request);
    if (saved) return saved;
    throw noResponse(request);
  });
}

/**
 * Finds out when the app is offline and, once it is, answers reads from saved data at once
 * (ADR 0001).
 *
 * The service worker answers a read it cannot send with its copy, as a success, so an old answer
 * makes the app ask whether the server is there.
 *
 * A read that gets no answer within 3 seconds, no response, or a 502, 503 or 504 makes the app
 * offline and is answered from saved data, if there is any. Changes are never timed out or
 * answered from saved data, but one that cannot reach the server still shows the app is offline.
 * Any other error, a 401 included, is left to the caller.
 *
 * When the app starts, saved reads are answered at once too, until the server has answered
 * `Offline.check`; then they are fetched again.
 */
export const offlineInterceptor: HttpInterceptorFn = (request, next) => {
  const offline = inject(Offline);

  if (!request.url.startsWith('/api/')) return next(request);

  if (request.method !== 'GET') {
    return next(request).pipe(
      tap((event) => {
        if (event instanceof HttpResponse && !request.url.startsWith('/api/auth/')) {
          offline.markChanged();
        }
      }),
      catchError((error: unknown) => {
        if (isOfflineFailure(error)) offline.markOffline();
        return throwError(() => error);
      }),
    );
  }

  if (offline.isOffline()) return fromSaved(request);

  if (offline.isStarting()) {
    return from(savedResponse(request)).pipe(
      switchMap((saved): Observable<HttpEvent<unknown>> => {
        // The server may have answered while saved data was being looked up.
        if (!saved || !offline.isStarting()) return fromServer(request, next, offline);
        offline.showedSavedData();
        return of(saved);
      }),
    );
  }

  return fromServer(request, next, offline);
};

/** Asks the server, and falls back to saved data when it cannot answer. */
function fromServer(
  request: HttpRequest<unknown>,
  next: HttpHandlerFn,
  offline: Offline,
): Observable<HttpEvent<unknown>> {
  const slow = request.url.startsWith(SLOW_READS);
  const answer = next(request).pipe(
    // The backend announces `Sent` at once, which says nothing about the server answering.
    filter((event) => event.type !== HttpEventType.Sent),
    tap((event) => {
      if (isOld(event)) void offline.check();
    }),
  );
  return (slow ? answer : answer.pipe(timeout({ first: offline.readTimeout() }))).pipe(
    catchError((error: unknown) => {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      if (!timedOut && !isOfflineFailure(error)) return throwError(() => error);
      offline.markOffline();
      // A slow answer is not proof of being offline: ask at once.
      if (timedOut) void offline.checkAfterTimeout();
      return fromSaved(request);
    }),
  );
}
