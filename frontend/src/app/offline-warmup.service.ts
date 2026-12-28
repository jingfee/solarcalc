import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import type { MonthsResponse, YearResponse } from '@solarcalc/shared';
import { filter } from 'rxjs';
import { LOGIN_PATH } from './auth/login-redirect';
import { onChange, onRefresh } from './offline/offline.service';

/** How many of the newest registered months have their own page saved. */
const MONTH_PAGES = 12;

/**
 * Fetches the pages' reads in the background, so the service worker keeps them as saved data and
 * the pages work offline even if the owner did not open them recently (ADR 0001).
 */
@Injectable({ providedIn: 'root' })
export class OfflineWarmup {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private warmedUp = false;

  constructor() {
    // Runs again when the app is back from being offline, and after a change so that what is
    // saved is not from before it. Only if the owner is in.
    const again = () => {
      if (this.warmedUp) this.run();
    };
    onRefresh(again);
    onChange(again);
  }

  /**
   * Runs once each time the owner is in the app: when it starts, and again after the login page
   * has been shown, which means the owner was signed out in between.
   */
  watch(): void {
    // On the first visit the service worker takes over only after the first fetch, which it
    // therefore did not save.
    const worker = navigator.serviceWorker;
    const takenOver = () => {
      if (this.warmedUp) this.run();
    };
    worker?.addEventListener('controllerchange', takenOver);
    this.destroyRef.onDestroy(() => worker?.removeEventListener('controllerchange', takenOver));
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        if (event.urlAfterRedirects.startsWith(LOGIN_PATH)) {
          this.warmedUp = false;
        } else if (!this.warmedUp) {
          this.warmedUp = true;
          this.run();
        }
      });
  }

  /** Fetches everything now; a read that fails is simply not saved. */
  private run(): void {
    for (const url of [
      '/api/overview',
      '/api/yearly-prices',
      '/api/investments',
      '/api/adjustments',
    ]) {
      this.get(url);
    }
    this.get<YearResponse>('/api/years/current', ({ firstYear, lastYear }) => {
      for (let year = firstYear; year <= lastYear; year++) this.get(`/api/years/${year}`);
    });
    this.get<MonthsResponse>('/api/months', ({ months }) => {
      // Newest first.
      for (const { month } of months.slice(0, MONTH_PAGES)) this.get(`/api/months/${month}`);
    });
  }

  private get<T>(url: string, then?: (body: T) => void): void {
    this.http.get<T>(url).subscribe({ next: then, error: () => undefined });
  }
}
