import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { YearlyPrices } from '@solarcalc/shared';
import { YearlyPricesCard } from './yearly-prices';

/** Made-up prices. */
const prices = (year: number): YearlyPrices => ({
  year,
  flatGridPrice: 0.51234,
  summerTimeOfUseGridPrice: 0.3,
  feedInPrice: 0.07,
  taxReduction: 0.6,
});

describe('yearly prices', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-01T12:00:00Z'));
    TestBed.configureTestingModule({
      imports: [YearlyPricesCard],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  /** The card, with the server holding `years`. */
  async function open(years: YearlyPrices[]) {
    const fixture = TestBed.createComponent(YearlyPricesCard);
    const html = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/yearly-prices').flush(years);
    await fixture.whenStable();

    const input = (name: string) => html.querySelector(`input[name="${name}"]`) as HTMLInputElement;
    const type = (name: string, value: string) => {
      input(name).value = value;
      input(name).dispatchEvent(new Event('input'));
    };
    const click = async (selector: string) => {
      (html.querySelector(selector) as HTMLElement).click();
      await fixture.whenStable();
    };
    const fill = (value: string) => {
      for (const name of ['flatGridPrice', 'summerTimeOfUseGridPrice', 'feedInPrice']) {
        type(name, value);
      }
    };
    /** Answers the request that saved or removed, then the reload that follows. */
    const answer = async (url: string, after: YearlyPrices[]) => {
      const request = http.expectOne(url);
      request.flush(null);
      http.expectOne('/api/yearly-prices').flush(after);
      await fixture.whenStable();
      return request.request;
    };
    const alert = () => html.querySelector('[role="alert"]')?.textContent?.trim();
    const text = () => html.textContent?.replace(/\s+/g, ' ');
    return { fixture, html, input, type, click, fill, answer, alert, text };
  }

  const add = '[data-add]';
  const submit = 'button[type="submit"]';

  it('shows each year with its prices', async () => {
    const { text } = await open([prices(2026), prices(2025)]);

    expect(text()).toContain('2026');
    expect(text()).toContain('2025');
    expect(text()).toMatch(/Enkeltariff ?0,51234/);
    expect(text()).toMatch(/Skattereduktion ?0,60/);
  });

  it('prefills a new year with this year and a tax reduction of 0', async () => {
    const { input, click } = await open([prices(2025)]);

    await click(add);

    expect(input('year').value).toBe('2026');
    expect(input('taxReduction').value).toBe('0');
    expect(input('flatGridPrice').value).toBe('');
  });

  it('prefills the year after the latest one when this year already has prices', async () => {
    const { input, click } = await open([prices(2026)]);

    await click(add);

    expect(input('year').value).toBe('2027');
  });

  it('adds a year typed with commas and points', async () => {
    const { input, type, click, answer, html } = await open([]);
    await click(add);

    type('flatGridPrice', '0,51234');
    type('summerTimeOfUseGridPrice', '0.3');
    type('feedInPrice', ' 0,07 ');
    await click(submit);
    const request = await answer('/api/yearly-prices', [prices(2026)]);

    expect(request.method).toBe('POST');
    expect(request.body).toEqual({ ...prices(2026), taxReduction: 0 });
    expect(input('year')).toBeNull();
    expect(html.textContent).toContain('2026');
  });

  it('edits a year', async () => {
    const { input, type, click, answer } = await open([prices(2025)]);

    await click('[data-edit="2025"]');
    expect(input('flatGridPrice').value).toBe('0,51234');
    expect(input('taxReduction').value).toBe('0,6');
    expect(input('year')).toBeNull();

    type('feedInPrice', '0,09');
    await click(submit);
    const request = await answer('/api/yearly-prices/2025', [prices(2025)]);

    expect(request.method).toBe('PUT');
    expect(request.body).toEqual({
      flatGridPrice: 0.51234,
      summerTimeOfUseGridPrice: 0.3,
      feedInPrice: 0.09,
      taxReduction: 0.6,
    });
  });

  it.each([
    ['', 'Fyll i alla priser.'],
    ['abc', 'Enkeltariff: skriv ett tal, till exempel 0,5.'],
    ['-1', 'Enkeltariff: priset kan inte vara negativt.'],
    ['0,123456', 'Enkeltariff: högst 5 decimaler.'],
  ])('does not send the price %j', async (value, message) => {
    const { fill, click, alert } = await open([]);
    await click(add);

    fill(value);
    await click(submit);

    expect(alert()).toBe(message);
  });

  it('does not send a year that is not one', async () => {
    const { fill, type, click, alert } = await open([]);
    await click(add);

    type('year', '26');
    fill('1');
    await click(submit);

    expect(alert()).toBe('Ange ett år mellan 2000 och 2100.');
  });

  it.each([
    [409, 'Det finns redan priser för 2026.'],
    [500, 'Det gick inte att spara. Försök igen.'],
  ])('keeps the form when saving answers %i', async (status, message) => {
    const { fixture, input, fill, click, alert } = await open([]);
    await click(add);

    fill('1');
    await click(submit);
    http.expectOne('/api/yearly-prices').flush(null, { status, statusText: 'Error' });
    await fixture.whenStable();

    expect(alert()).toBe(message);
    expect(input('flatGridPrice').value).toBe('1');
  });

  it('opens no other form or confirmation while a request is running', async () => {
    const { html, click, answer } = await open([prices(2026), prices(2025)]);
    const disabled = (selector: string) =>
      (html.querySelector(selector) as HTMLButtonElement).disabled;

    await click('[data-edit="2025"]');
    await click(submit);

    expect(disabled(add)).toBe(true);
    expect(disabled('[data-edit="2026"]')).toBe(true);
    expect(disabled('[data-delete="2026"]')).toBe(true);

    await answer('/api/yearly-prices/2025', [prices(2026), prices(2025)]);
    expect(disabled('[data-edit="2026"]')).toBe(false);
  });

  it('deletes a year only after it is confirmed', async () => {
    const { click, answer, text } = await open([prices(2025)]);

    await click('[data-delete="2025"]');
    http.expectNone('/api/yearly-prices/2025');
    await click('[data-confirm-delete="2025"]');
    const request = await answer('/api/yearly-prices/2025', []);

    expect(request.method).toBe('DELETE');
    expect(text()).not.toContain('2025');
  });

  it('says so when deleting fails', async () => {
    const { fixture, click, alert } = await open([prices(2025)]);

    await click('[data-delete="2025"]');
    await click('[data-confirm-delete="2025"]');
    http.expectOne('/api/yearly-prices/2025').flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();

    expect(alert()).toBe('Det gick inte att ta bort. Försök igen.');
  });

  it('says why a year with registered months is kept', async () => {
    const { fixture, click, alert } = await open([prices(2025)]);

    await click('[data-delete="2025"]');
    await click('[data-confirm-delete="2025"]');
    http.expectOne('/api/yearly-prices/2025').flush(null, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();

    expect(alert()).toBe('Året har registrerade månader och kan inte tas bort.');
  });

  it('offers to try again when the years cannot be fetched', async () => {
    const fixture = TestBed.createComponent(YearlyPricesCard);
    const html = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/yearly-prices').flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(html.querySelector('[role="alert"]')).not.toBeNull();
    expect(html.querySelector('[data-add]')).toBeNull();

    (html.querySelector('[data-retry]') as HTMLElement).click();
    http.expectOne('/api/yearly-prices').flush([prices(2025)]);
    await fixture.whenStable();

    expect(html.textContent).toContain('2025');
  });
});
