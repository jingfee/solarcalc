import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { App } from '../app';
import { routes } from '../app.routes';
import { authInterceptor } from '../auth/auth.interceptor';
import { offlineInterceptor } from './offline.interceptor';
import { Offline } from './offline.service';
import { fakeSavedData } from './saved-data.testing';

const overview = {
  investment: 100_000,
  registeredMonths: 0,
  paidBack: 0,
  paidBackMonth: null,
  estimatedPaybackMonth: null,
  yearlyReturn: null,
  gain: { solarGain: 0, timeOfUseGain: 0, fifteenMinuteGain: 0, adjustments: 0, total: 0 },
  lastTwelve: { months: 0, costWithout: 0, costWith: 0 },
  years: [],
  accumulated: [],
};

describe('the app offline', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor, offlineInterceptor])),
        provideHttpClientTesting(),
        provideRouter(routes, withComponentInputBinding()),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Offline).markOffline();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  async function open(url: string) {
    const fixture = TestBed.createComponent(App);
    const html = fixture.nativeElement as HTMLElement;
    const router = TestBed.inject(Router);
    await router.navigateByUrl(url);
    const settled = async (assertion: () => void) =>
      vi.waitFor(async () => {
        await fixture.whenStable();
        assertion();
      });
    return { html, router, settled };
  }

  it('shows saved data, when it is from, and allows no changes', async () => {
    fakeSavedData({ '/api/overview': overview });

    const { html, settled } = await open('/');

    await settled(() => expect(html.querySelector('[data-saved-data]')).not.toBeNull());
    expect(html.querySelector('[data-saved-data]')?.textContent).toContain(
      'Visar sparad data från idag',
    );
    expect(html.textContent).toMatch(/100\s000/);
    const register = html.querySelector('a[href="/manad/ny"]');
    expect(register?.getAttribute('aria-disabled')).toBe('true');
    http.expectNone('/api/overview');
  });

  it('says that a page was never saved', async () => {
    fakeSavedData({ '/api/overview': overview });

    const { html, settled } = await open('/manad/2025-01');

    await settled(() => expect(html.querySelector('[data-not-saved]')).not.toBeNull());
  });

  it('shows only the login page without saved data', async () => {
    fakeSavedData({});

    const { router } = await open('/');

    expect(router.url).toBe('/logga-in');
  });

  it('logs out at once, deleting saved data, and ends the session later', async () => {
    fakeSavedData({ '/api/overview': overview });
    const { html, router, settled } = await open('/');

    await settled(() => expect(html.querySelector('[data-logout]')).not.toBeNull());
    (html.querySelector('[data-logout]') as HTMLButtonElement).click();

    await settled(() => expect(router.url).toBe('/logga-in'));
    expect(await caches.match('/api/overview')).toBeUndefined();
    expect(localStorage.getItem('solarcalc:pending-logout')).not.toBeNull();
    http.expectNone('/api/auth/logout');
  });
});
