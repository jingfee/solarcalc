import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { OfflineWarmup } from './offline-warmup.service';

describe('OfflineWarmup', () => {
  let http: HttpTestingController;
  let worker: EventTarget;

  beforeEach(async () => {
    worker = new EventTarget();
    Object.defineProperty(navigator, 'serviceWorker', { value: worker, configurable: true });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: '**', children: [] }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(OfflineWarmup).watch();
    await TestBed.inject(Router).navigateByUrl('/');
  });

  afterEach(() => Reflect.deleteProperty(navigator, 'serviceWorker'));

  it('fetches every year and the newest months, so they work without having been opened', () => {
    for (const url of ['overview', 'yearly-prices', 'investments', 'adjustments']) {
      http.expectOne(`/api/${url}`);
    }
    http.expectOne('/api/years/current').flush({ firstYear: 2025, lastYear: 2026 });
    const months = Array.from({ length: 14 }, (_, index) => ({ month: `m${index}` }));
    http.expectOne('/api/months').flush({ months });

    http.expectOne('/api/years/2025');
    http.expectOne('/api/years/2026');
    expect(http.match((request) => request.url.startsWith('/api/months/'))).toHaveLength(12);
  });

  it('fetches again once the service worker takes over, which saves it', () => {
    http.expectOne('/api/overview');

    worker.dispatchEvent(new Event('controllerchange'));

    http.expectOne('/api/overview');
  });
});
