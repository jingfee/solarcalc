import { HttpErrorResponse } from '@angular/common/http';
import {
  DestroyRef,
  Injectable,
  type Signal,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { PendingLogout } from '../auth/pending-logout';
import { LOGIN_PATH } from '../auth/login-redirect';

/** How long a read may take before the app decides the server cannot be reached. */
export const OFFLINE_TIMEOUT_MS = 3000;

/** How long reads may take once the server has turned out to be slow rather than gone. */
const PATIENT_TIMEOUT_MS = 30_000;
const PATIENCE_MS = 5 * 60_000;

/** How often an offline app asks the server whether it is back. */
export const RECHECK_INTERVAL_MS = 30_000;

/** What a form says when its save failed because the app is offline; it keeps what was entered. */
export const OFFLINE_SAVE_MESSAGE =
  'Du är offline. Det du fyllt i finns kvar – spara när du är online igen.';

/**
 * Whether a failed request means the server cannot be reached or cannot answer (ADR 0001): no
 * response at all (status 0, which includes a timeout), or a 502, 503 or 504. Any other status
 * is the server answering, so it is an error and not offline.
 */
export function isOfflineFailure(error: unknown): boolean {
  return error instanceof HttpErrorResponse && [0, 502, 503, 504].includes(error.status);
}

/** The message for a failed save: that the app is offline, or else the usual `fallback`. */
export function saveFailureMessage(error: unknown, fallback: string): string {
  return isOfflineFailure(error) ? OFFLINE_SAVE_MESSAGE : fallback;
}

/**
 * Whether the app is offline. The app goes offline when a request fails the way
 * `isOfflineFailure` says, and is back when `/api/health` answers. While offline it asks every
 * 30 seconds, and when the app returns to the foreground or the browser says it is online.
 */
@Injectable({ providedIn: 'root' })
export class Offline {
  private readonly pendingLogout = inject(PendingLogout);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly offline = signal(false);
  readonly isOffline = this.offline.asReadonly();

  private readonly refreshes = signal(0);
  /** Goes up when everything shown should be fetched again. */
  readonly refreshed = this.refreshes.asReadonly();

  private readonly changes = signal(0);
  /** Goes up when the owner has changed something on the server. */
  readonly changed = this.changes.asReadonly();

  private patientUntil = 0;
  private afterTimeout = false;

  private timer: ReturnType<typeof setTimeout> | undefined;
  private checking = false;
  private started = false;
  /** The server has answered since the app started. */
  private reached = false;
  /** Saved data was shown before the server had answered. */
  private savedShown = false;

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.timer));
  }

  /**
   * Starts listening for the network and the foreground, and checks the server once the owner is
   * in the app: the service worker answers a read from saved data when the network is dead, so
   * no request ever shows it.
   */
  watch(): void {
    // The browser already knows it has no network: no request needs to wait to find out.
    if (!navigator.onLine) this.markOffline();
    const visible = () => {
      if (document.visibilityState === 'visible' && this.started) void this.check();
    };
    const online = () => void this.check();
    const offline = () => this.markOffline();
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    this.destroyRef.onDestroy(() => {
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
    });
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        if (event.urlAfterRedirects.startsWith(LOGIN_PATH)) {
          // Signed out offline: the session is still to be ended.
          if (this.pendingLogout.isPending()) void this.check();
          return;
        }
        if (this.started) return;
        this.started = true;
        void this.check();
      });
  }

  /**
   * True from the start of the app until the server first answers `check`. Meanwhile reads are
   * answered from saved data at once, and fetched again once the server answers.
   */
  isStarting(): boolean {
    return !this.reached;
  }

  /** A read was answered from saved data while starting, so it needs fetching once reached. */
  showedSavedData(): void {
    this.savedShown = true;
  }

  markChanged(): void {
    this.changes.update((count) => count + 1);
  }

  /** How long a read may take now. */
  readTimeout(): number {
    return Date.now() < this.patientUntil ? PATIENT_TIMEOUT_MS : OFFLINE_TIMEOUT_MS;
  }

  /**
   * A read got no answer in time. If the server does answer the check, reads are given longer for
   * a while, or fetching again would time out and start over without end.
   */
  checkAfterTimeout(): Promise<void> {
    this.afterTimeout = true;
    return this.check();
  }

  /** A request could not reach the server. Safe to call again while already offline. */
  markOffline(): void {
    if (this.offline()) return;
    this.offline.set(true);
    this.scheduleCheck();
  }

  /**
   * Asks the server whether it answers. Offline until it does; when it does after being offline,
   * or for the first time after saved data was shown on start, `refreshed` goes up.
   */
  async check(): Promise<void> {
    if (this.checking) return;
    this.checking = true;
    clearTimeout(this.timer);
    let reachable: boolean;
    const abort = new AbortController();
    const giveUp = setTimeout(() => abort.abort(), OFFLINE_TIMEOUT_MS);
    try {
      // The service worker leaves /api/health alone: it is in no data group.
      const response = await fetch('/api/health', { cache: 'no-store', signal: abort.signal });
      reachable = ![502, 503, 504].includes(response.status);
    } catch {
      reachable = false;
    } finally {
      clearTimeout(giveUp);
      this.checking = false;
    }
    const slow = this.afterTimeout;
    this.afterTimeout = false;
    if (reachable && slow) this.patientUntil = Date.now() + PATIENCE_MS;
    if (!reachable) {
      this.offline.set(true);
      this.scheduleCheck();
      return;
    }
    void this.pendingLogout.send();
    const firstAnswer = !this.reached;
    this.reached = true;
    if (this.offline() || (firstAnswer && this.savedShown)) {
      this.offline.set(false);
      this.refreshes.update((count) => count + 1);
    }
  }

  private scheduleCheck(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.check(), RECHECK_INTERVAL_MS);
  }
}

function onIncrease(count: Signal<number>, then: () => void): void {
  let seen = untracked(count);
  effect(() => {
    const current = count();
    if (current === seen) return;
    seen = current;
    untracked(then);
  });
}

/** Calls `reload` every time what is shown should be fetched again. */
export function onRefresh(reload: () => void): void {
  onIncrease(inject(Offline).refreshed, reload);
}

/** Calls `then` every time the owner has changed something on the server. */
export function onChange(then: () => void): void {
  onIncrease(inject(Offline).changed, then);
}
