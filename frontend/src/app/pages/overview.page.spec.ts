import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { GainParts, OverviewResponse } from '@solarcalc/shared';
import { OverviewPage } from './overview.page';

/** Made-up values. */
const parts: GainParts = {
  solarGain: 1500,
  timeOfUseGain: 200,
  fifteenMinuteGain: -100,
  adjustments: -50,
  total: 1550,
};

const overview = (change: Partial<OverviewResponse> = {}): OverviewResponse => ({
  investment: 6200,
  registeredMonths: 14,
  gain: parts,
  paidBack: 0.25,
  yearlyReturn: 0.19,
  paidBackMonth: null,
  estimatedPaybackMonth: '2030-03',
  lastTwelve: { months: 12, costWithout: 9000, costWith: 7600 },
  years: [
    { year: 2025, ...parts, solarGain: 300, total: 350 },
    { year: 2026, ...parts, solarGain: 1200, total: 1200 },
  ],
  accumulated: [
    { month: '2025-12', gain: 350, investment: 5000 },
    { month: '2026-01', gain: 1550, investment: 6200 },
  ],
  ...change,
});

const nothing = overview({
  investment: 0,
  registeredMonths: 0,
  paidBack: null,
  yearlyReturn: null,
  estimatedPaybackMonth: null,
  years: [],
  accumulated: [],
});

describe('Översikt', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [OverviewPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function open(value = overview()) {
    const fixture = TestBed.createComponent(OverviewPage);
    const html = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/overview').flush(value);
    await fixture.whenStable();
    const clean = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();
    const text = () => clean(html);
    const chart = (name: string) => html.querySelector<HTMLElement>(`[data-chart="${name}"]`)!;
    const link = (href: string) => html.querySelector(`a[href="${href}"]`);
    return { fixture, html, text, clean, chart, link };
  }

  it('shows how much is paid back, with a progress bar', async () => {
    const { html, text } = await open();

    expect(text()).toMatch(/25 %/);
    expect(text()).toContain('1 550,00 kr av 6 200,00 kr');
    expect(html.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('25');
    expect(text()).toMatch(/Beräknat återbetald ?Mars 2030/);
    expect(text()).toMatch(/Årlig avkastning ?19 %/);
  });

  it('does not say 100 % while some is left', async () => {
    const { html, text } = await open(overview({ paidBack: 0.996 }));

    expect(text()).toMatch(/99 %/);
    expect(html.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('99');
  });

  it('labels a chart that has no January', async () => {
    const { chart, clean } = await open(
      overview({ accumulated: [{ month: '2026-03', gain: 100, investment: 6200 }] }),
    );

    expect(clean(chart('accumulated'))).toContain('2026');
  });

  it('gives the month everything was paid back', async () => {
    const { text } = await open(
      overview({ paidBack: 1.2, paidBackMonth: '2026-01', estimatedPaybackMonth: null }),
    );

    expect(text()).toMatch(/Återbetald ?Januari 2026/);
    expect(text()).not.toContain('Beräknat');
  });

  it('leaves out the estimate and the return when there are none', async () => {
    const { text } = await open(overview({ yearlyReturn: null, estimatedPaybackMonth: null }));

    expect(text()).not.toContain('Beräknat');
    expect(text()).not.toContain('Årlig avkastning');
  });

  it('splits the gain and compares the cost without and with the setup', async () => {
    const { text } = await open();

    expect(text()).toMatch(/Solproduktion ?1 500,00 kr/);
    expect(text()).toMatch(/Besparning tidstariff ?200,00 kr/);
    expect(text()).toMatch(/Besparning timpris ?−100,00 kr/);
    expect(text()).toMatch(/Övriga poster ?−50,00 kr/);
    expect(text()).toMatch(/Totalt intjänat ?1 550,00 kr/);
    expect(text()).toContain('senaste 12 registrerade månaderna');
    expect(text()).toMatch(/Kostnad utan anläggningen ?9 000,00 kr/);
    expect(text()).toMatch(/Kostnad med anläggningen ?7 600,00 kr/);
  });

  it('draws negative parts below the zero line', async () => {
    const { chart } = await open();
    const perYear = chart('per-year');
    const zero = 100 - parseFloat(perYear.querySelector<HTMLElement>('[data-zero]')!.style.bottom);
    const segment = (part: string) =>
      perYear.querySelector<HTMLElement>(`[data-segment="2026-${part}"]`)!;
    const top = (part: string) => parseFloat(segment(part).style.top);
    const bottom = (part: string) => top(part) + parseFloat(segment(part).style.height);

    expect(bottom('solarGain')).toBeCloseTo(zero);
    expect(bottom('timeOfUseGain')).toBeCloseTo(top('solarGain'));
    expect(top('fifteenMinuteGain')).toBeCloseTo(zero);
    expect(top('adjustments')).toBeCloseTo(bottom('fifteenMinuteGain'));
  });

  it('has each chart as a table too', async () => {
    const { chart, clean } = await open();

    expect(clean(chart('per-year').querySelector('table'))).toMatch(
      /2026 ?1 200,00 kr ?200,00 kr ?−100,00 kr ?−50,00 kr ?1 200,00 kr/,
    );
    expect(clean(chart('accumulated').querySelector('table'))).toMatch(
      /Januari 2026 ?1 550,00 kr ?6 200,00 kr/,
    );
  });

  it('steps the investment line up at the investment’s month', async () => {
    const { chart } = await open();

    // Flat over December, then straight up where January begins.
    const points = chart('accumulated')
      .querySelector('[data-line="investment"]')!
      .getAttribute('points')!
      .split(' ')
      .map((point) => point.split(',').map(Number));
    expect(points).toHaveLength(4);
    expect(points[1]![0]).toBe(points[2]![0]);
    expect(points[1]![1]).toBeGreaterThan(points[2]![1]!);
  });

  it('shows a month’s values when it is stepped to with the keyboard', async () => {
    const { fixture, chart, clean } = await open();
    const plot = chart('accumulated').querySelector<HTMLElement>('[data-plot]')!;

    plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await fixture.whenStable();

    expect(clean(chart('accumulated').querySelector('[data-tooltip]'))).toMatch(
      /Januari 2026.*1 550,00 kr.*6 200,00 kr/,
    );
  });

  it('says what to do when there is nothing yet', async () => {
    const { html, link } = await open(nothing);

    expect(link('/installningar')).not.toBeNull();
    expect(link('/manad/ny')).not.toBeNull();
    expect(html.querySelector('[role="progressbar"]')).toBeNull();
    expect(html.querySelector('[data-chart]')).toBeNull();
  });

  it('asks only for investments when months are already registered', async () => {
    const { link, chart } = await open(overview({ investment: 0, paidBack: null }));

    expect(link('/installningar')).not.toBeNull();
    expect(link('/manad/ny')).toBeNull();
    expect(chart('per-year')).not.toBeNull();
  });

  it('can try again when the overview cannot be fetched', async () => {
    const fixture = TestBed.createComponent(OverviewPage);
    const html = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/overview').flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();

    (html.querySelector('[role="alert"] button') as HTMLElement).click();
    TestBed.tick();

    http.expectOne('/api/overview').flush(overview());
    await fixture.whenStable();
    expect(html.querySelector('[role="progressbar"]')).not.toBeNull();
  });
});
