import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from '../app';
import { routes } from '../app.routes';
import { authInterceptor } from './auth.interceptor';

const unauthorised = { status: 401, statusText: 'Unauthorized' };
const noContent = { status: 204, statusText: 'No Content' };

describe('login', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter(routes),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // Översikt and År, which several tests pass through, fetch their figures.
    http.match('/api/overview');
    http.match('/api/years/current');
    http.verify();
  });

  /** The whole app at `url`, with the server answering whether there is a session. */
  async function open(url: string, session: 'signed in' | 'signed out') {
    const fixture = TestBed.createComponent(App);
    const html = fixture.nativeElement as HTMLElement;
    const router = TestBed.inject(Router);
    const navigation = router.navigateByUrl(url);
    if (!url.startsWith('/logga-in')) {
      const me = await vi.waitFor(() => http.expectOne('/api/auth/me'));
      if (session === 'signed in') me.flush({ username: 'owner' });
      else me.flush(null, unauthorised);
    }
    await navigation;
    await fixture.whenStable();
    // Inställningar fetches its lists as soon as it is shown.
    if (url === '/installningar') {
      for (const list of ['yearly-prices', 'investments', 'adjustments']) {
        http.expectOne(`/api/${list}`).flush([]);
      }
    }

    const input = (name: string) => html.querySelector(`input[name="${name}"]`) as HTMLInputElement;
    const type = (name: string, value: string) => {
      input(name).value = value;
      input(name).dispatchEvent(new Event('input'));
    };
    const click = async (selector: string) => {
      (html.querySelector(selector) as HTMLElement).click();
      await fixture.whenStable();
    };
    const alert = () => html.querySelector('[role="alert"]')?.textContent?.trim();
    return { fixture, html, router, input, type, click, alert };
  }

  const submit = 'button[type="submit"]';

  describe('without a session', () => {
    it('shows only the login page, remembering where the visitor was going', async () => {
      const { html, router } = await open('/ar', 'signed out');

      expect(router.url).toBe('/logga-in?tillbaka=%2Far');
      expect(html.querySelector('input[name="password"]')).not.toBeNull();
      expect(html.querySelector('nav, aside')).toBeNull();
    });

    it('shows the login page when the server cannot say whether there is a session', async () => {
      const fixture = TestBed.createComponent(App);
      const router = TestBed.inject(Router);
      const navigation = router.navigateByUrl('/');
      const me = await vi.waitFor(() => http.expectOne('/api/auth/me'));
      me.error(new ProgressEvent('error'));
      await navigation;
      await fixture.whenStable();

      expect(router.url).toBe('/logga-in');
    });

    it('logs in and goes back to where the visitor was going', async () => {
      const { fixture, html, router, type, click } = await open('/ar', 'signed out');

      type('username', ' owner ');
      type('password', 'secret');
      await click(submit);
      const login = http.expectOne('/api/auth/login');
      login.flush(null, noContent);
      await fixture.whenStable();

      expect(login.request.body).toEqual({ username: 'owner', password: 'secret' });
      expect(router.url).toBe('/ar');
      expect(html.querySelector('nav')).not.toBeNull();
    });

    it.each(['%2F%2Fevil.example', 'https%3A%2F%2Fevil.example'])(
      'does not follow tillbaka=%s out of the app',
      async (target) => {
        const { fixture, router, type, click } = await open(
          `/logga-in?tillbaka=${target}`,
          'signed out',
        );

        type('password', 'secret');
        await click(submit);
        http.expectOne('/api/auth/login').flush(null, noContent);
        await fixture.whenStable();

        expect(router.url).toBe('/');
      },
    );

    it.each([
      [401, 'Fel användarnamn eller lösenord.'],
      [429, 'För många försök. Vänta en stund och försök igen.'],
      [500, 'Det gick inte att logga in just nu. Försök igen.'],
    ])('explains a %i', async (status, message) => {
      const { fixture, input, type, click, alert } = await open('/logga-in', 'signed out');

      type('password', 'nope');
      await click(submit);
      http.expectOne('/api/auth/login').flush(null, { status, statusText: 'Error' });
      await fixture.whenStable();

      expect(alert()).toBe(message);
      expect(input('password').value).toBe('');
    });

    it('asks for a password without calling the server when it is empty', async () => {
      const { click, alert } = await open('/logga-in', 'signed out');

      await click(submit);

      expect(alert()).toBe('Ange ditt lösenord.');
      http.expectNone('/api/auth/login');
    });

    it('shows and hides the password', async () => {
      const { input, click } = await open('/logga-in', 'signed out');
      expect(input('password').type).toBe('password');

      await click('button[aria-label="Visa lösenordet"]');

      expect(input('password').type).toBe('text');
    });
  });

  describe('with a session', () => {
    it('goes to the login page when the API says the session has ended', async () => {
      const { fixture, html, router } = await open('/ar', 'signed in');

      TestBed.inject(HttpClient)
        .get('/api/something')
        .subscribe({ error: () => undefined });
      http.expectOne('/api/something').flush(null, unauthorised);
      await fixture.whenStable();

      expect(router.url).toBe('/logga-in?tillbaka=%2Far');
      expect(html.querySelector('nav')).toBeNull();
    });

    // The sidebar (wide), the rail (medium) and, since the tabs have no room, Inställningar (phone).
    it.each(['aside:not([data-rail])', '[data-rail]', 'main'])(
      'logs out on the server from %s',
      async (area) => {
        const { fixture, html, router, click } = await open('/installningar', 'signed in');

        await click(`${area} [data-logout]`);
        http.expectOne('/api/auth/logout').flush(null, noContent);
        await fixture.whenStable();

        expect(router.url).toBe('/logga-in');
        expect(html.querySelector('nav')).toBeNull();
      },
    );

    it('stays logged in, and says so, when logging out fails', async () => {
      const { fixture, router, click, alert } = await open('/', 'signed in');

      await click('[data-logout]');
      http.expectOne('/api/auth/logout').flush(null, { status: 500, statusText: 'Server Error' });
      await fixture.whenStable();

      expect(router.url).toBe('/');
      expect(alert()).toBe('Det gick inte att logga ut. Försök igen.');
    });
  });
});
