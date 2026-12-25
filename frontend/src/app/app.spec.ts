import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)],
    });
  });

  async function open(url: string) {
    const fixture = TestBed.createComponent(App);
    const navigation = TestBed.inject(Router).navigateByUrl(url);
    const http = TestBed.inject(HttpTestingController);
    (await vi.waitFor(() => http.expectOne('/api/auth/me'))).flush({ username: 'owner' });
    await navigation;
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const pages = [
    { url: '/', heading: 'Översikt', title: 'Solarcalc' },
    { url: '/ar', heading: 'År', title: 'År – Solarcalc' },
    { url: '/installningar', heading: 'Inställningar', title: 'Inställningar – Solarcalc' },
  ];

  it.each(pages)('shows $heading at $url', async ({ url, heading, title }) => {
    const page = await open(url);

    expect(page.querySelector('h1')?.textContent?.trim()).toBe(heading);
    expect(TestBed.inject(Title).getTitle()).toBe(title);
  });

  it('sends an unknown address to Översikt', async () => {
    await open('/finns-inte');

    expect(TestBed.inject(Router).url).toBe('/');
  });

  // The sidebar (wide), the rail (medium) and the bottom tabs (phone).
  it.each(['aside:not([data-rail]) nav', '[data-rail] nav', '[data-tabs]'])(
    'links to every page from %s and marks the current one',
    async (selector) => {
      const page = await open('/ar');

      const links = [...page.querySelectorAll<HTMLAnchorElement>(`${selector} a`)];

      expect(links.map((link) => [link.getAttribute('href'), link.textContent?.trim()])).toEqual(
        pages.map(({ url, heading }) => [url, heading]),
      );
      expect(links.map((link) => link.getAttribute('aria-current'))).toEqual([null, 'page', null]);
    },
  );
});
