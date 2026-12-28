import { type HttpClient, HttpHeaders, type HttpRequest, HttpResponse } from '@angular/common/http';
import { type Observable, map } from 'rxjs';

/** Saved data older than this is not shown (ADR 0001). */
const SAVED_DATA_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** A read the warm-up always saves, so it is there whenever a session's data is. */
const SESSION_MARKER_URL = '/api/overview';

/** A read's answer, and when the device fetched it. */
export interface Fetched<T> {
  data: T;
  /** From the response's `Date`, which saved data keeps. */
  fetchedAt: Date | undefined;
}

/** A GET that also says when its answer was fetched, for the page to show when offline. */
export function read<T>(http: HttpClient, url: string): Observable<Fetched<T>> {
  return http.get<T>(url, { observe: 'response' }).pipe(
    map((response) => {
      const date = new Date(response.headers.get('Date') ?? '');
      return {
        data: response.body as T,
        fetchedAt: Number.isNaN(date.getTime()) ? undefined : date,
      };
    }),
  );
}

/** The service worker's copy of `url`, unless it is missing, an error or too old. */
async function savedCopy(url: string): Promise<Response | undefined> {
  if (typeof caches === 'undefined') return undefined;
  try {
    const saved = await caches.match(url);
    if (!saved?.ok) return undefined;
    const date = saved.headers.get('Date');
    if (date && Date.now() - new Date(date).getTime() > SAVED_DATA_MAX_AGE_MS) return undefined;
    return saved;
  } catch {
    return undefined;
  }
}

/**
 * What the device has saved for a read, or `undefined` if it never fetched it or fetched it more
 * than 30 days ago. Saved data is what the service worker keeps (`ngsw-config.json`).
 */
export async function savedResponse(
  request: HttpRequest<unknown>,
): Promise<HttpResponse<unknown> | undefined> {
  if (request.url.startsWith('/api/auth/')) return undefined;
  const saved = await savedCopy(request.urlWithParams);
  if (!saved) return undefined;
  try {
    const date = saved.headers.get('Date');
    return new HttpResponse({
      headers: new HttpHeaders(date ? { Date: date } : {}),
      body: (await saved.json()) as unknown,
      status: saved.status,
      url: request.urlWithParams,
    });
  } catch {
    return undefined;
  }
}

/**
 * Whether the device holds a session's saved data. Logging out deletes it, so it means the owner
 * was signed in here and did not log out.
 */
export async function hasSavedData(): Promise<boolean> {
  return (await savedCopy(SESSION_MARKER_URL)) !== undefined;
}

/**
 * The service worker keeps API responses for offline use; they must not outlive the session. The
 * caches are emptied rather than deleted: the running worker holds on to them, and what it saved
 * into a deleted one could not be found.
 */
export async function clearSavedData(): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    for (const name of await caches.keys()) {
      if (!name.includes(':data:')) continue;
      const cache = await caches.open(name);
      for (const request of await cache.keys()) await cache.delete(request);
    }
  } catch {
    // Nothing to clear, or the browser forbids it.
  }
}
