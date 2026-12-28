import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  type ApplicationConfig,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { AppUpdateService } from './app-update.service';
import { OfflineWarmup } from './offline-warmup.service';
import { offlineInterceptor } from './offline/offline.interceptor';
import { Offline } from './offline/offline.service';
import { authInterceptor } from './auth/auth.interceptor';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor, offlineInterceptor])),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
    ),
    // Only production builds run the service worker, so `ng serve` never serves stale files.
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      // Wait for the app to settle so the worker's downloads don't compete with the first load.
      registrationStrategy: 'registerWhenStable:30000',
    }),
    provideAppInitializer(() => inject(AppUpdateService).watch()),
    provideAppInitializer(() => inject(OfflineWarmup).watch()),
    provideAppInitializer(() => inject(Offline).watch()),
  ],
};
