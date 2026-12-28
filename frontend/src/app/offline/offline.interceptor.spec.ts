import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { offlineInterceptor } from './offline.interceptor';
import { Offline } from './offline.service';
import { fakeSavedData } from './saved-data.testing';

describe('offline interceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let offline: Offline;
  let reachable: boolean;

  beforeEach(() => {
    reachable = true;
    vi.stubGlobal('fetch', () =>
      reachable ? Promise.resolve(new Response('{}')) : Promise.reject(new TypeError('offline')),
    );
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([offlineInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    offline = TestBed.inject(Offline);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    http.verify();
  });

  const get = (url: string) => firstValueFrom(client.get(url));
  const noResponse = () => new ProgressEvent('error');

  describe('once the server has answered', () => {
    beforeEach(() => offline.check());

    it('asks the server, saved data or not', async () => {
      fakeSavedData({ '/api/overview': { saved: true } });

      const answer = get('/api/overview');
      http.expectOne('/api/overview').flush({ saved: false });

      expect(await answer).toEqual({ saved: false });
    });

    it.each([502, 503, 504])('goes offline on a %i and answers from saved data', async (status) => {
      fakeSavedData({ '/api/overview': { saved: true } });

      const answer = get('/api/overview');
      http.expectOne('/api/overview').flush(null, { status, statusText: 'Down' });

      expect(await answer).toEqual({ saved: true });
      expect(offline.isOffline()).toBe(true);
    });

    it('goes offline when a read gets no answer in 3 seconds', async () => {
      fakeSavedData({ '/api/overview': { saved: true } });
      vi.useFakeTimers();
      reachable = false;

      const answer = get('/api/overview');
      http.expectOne('/api/overview');
      await vi.advanceTimersByTimeAsync(3000);

      expect(await answer).toEqual({ saved: true });
      expect(offline.isOffline()).toBe(true);
    });

    // The service worker answers a read it cannot send with its own copy, as a success.
    it('asks whether the server is there when an answer is an old one', async () => {
      reachable = false;

      const answer = get('/api/overview');
      const old = new Date(Date.now() - 60 * 60 * 1000).toUTCString();
      http.expectOne('/api/overview').flush({}, { headers: { Date: old } });
      await answer;

      await vi.waitFor(() => expect(offline.isOffline()).toBe(true));
    });

    it('waits longer after a slow read while the server does answer', async () => {
      fakeSavedData({ '/api/overview': { saved: true } });
      vi.useFakeTimers();

      const first = get('/api/overview');
      http.expectOne('/api/overview');
      await vi.advanceTimersByTimeAsync(3000);
      await first;
      expect(offline.refreshed()).toBe(1);
      const second = get('/api/overview');
      await vi.advanceTimersByTimeAsync(10_000);
      http.expectOne('/api/overview').flush({ saved: false });

      expect(await second).toEqual({ saved: false });
      expect(offline.isOffline()).toBe(false);
    });

    it('says that something changed after a change, but not after logging in', async () => {
      const login = firstValueFrom(client.post('/api/auth/login', {}));
      http.expectOne('/api/auth/login').flush(null);
      await login;
      expect(offline.changed()).toBe(0);

      const change = firstValueFrom(client.post('/api/months', {}));
      http.expectOne('/api/months').flush(null);
      await change;

      expect(offline.changed()).toBe(1);
    });

    it('waits for the GodEl price, which the server fetches from elsewhere', async () => {
      vi.useFakeTimers();

      const answer = get('/api/variable-supply-price/2026-11');
      await vi.advanceTimersByTimeAsync(10_000);
      http.expectOne('/api/variable-supply-price/2026-11').flush({ price: 1 });

      expect(await answer).toEqual({ price: 1 });
      expect(offline.isOffline()).toBe(false);
    });

    it('leaves other errors to the caller', async () => {
      fakeSavedData({ '/api/overview': { saved: true } });

      const answer = get('/api/overview');
      http.expectOne('/api/overview').flush(null, { status: 500, statusText: 'Error' });

      await expect(answer).rejects.toMatchObject({ status: 500 });
      expect(offline.isOffline()).toBe(false);
    });

    it('answers from saved data at once while offline', async () => {
      fakeSavedData({ '/api/overview': { saved: true } });
      offline.markOffline();

      expect(await get('/api/overview')).toEqual({ saved: true });
      await expect(get('/api/months')).rejects.toMatchObject({ status: 0 });
    });

    it('does not show saved data older than 30 days', async () => {
      const old = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
      fakeSavedData({ '/api/overview': { saved: true } }, old);
      offline.markOffline();

      await expect(get('/api/overview')).rejects.toMatchObject({ status: 0 });
    });

    it('goes offline, without saved data, when a change cannot be sent', async () => {
      const answer = firstValueFrom(client.post('/api/months', {}));
      http.expectOne('/api/months').error(noResponse());

      await expect(answer).rejects.toMatchObject({ status: 0 });
      expect(offline.isOffline()).toBe(true);
    });

    it('is back, and asks for fresh data, when the server answers again', async () => {
      offline.markOffline();

      await offline.check();

      expect(offline.isOffline()).toBe(false);
      expect(offline.refreshed()).toBe(1);
    });
  });

  describe('while starting', () => {
    it('shows saved data at once and refreshes when the server answers', async () => {
      fakeSavedData({ '/api/overview': { saved: true } });

      expect(await get('/api/overview')).toEqual({ saved: true });
      await offline.check();

      expect(offline.refreshed()).toBe(1);
    });
  });
});
