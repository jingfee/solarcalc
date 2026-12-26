import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Figures, YearMonth, YearResponse } from '@solarcalc/shared';
import { YearPage } from './year.page';

/** Made-up values. */
const figures = (change: Partial<Figures> = {}): Figures => ({
  bought: 1000,
  produced: 300,
  sold: 100,
  selfUsed: 200,
  solarGain: 420,
  timeOfUseGain: 100,
  fifteenMinuteGain: -200,
  gain: 320,
  ...change,
});

const year = (change: Partial<YearResponse> = {}): YearResponse => ({
  year: 2026,
  firstYear: 2025,
  lastYear: 2026,
  months: Array.from({ length: 12 }, (_, index): YearMonth => {
    const month = `2026-${String(index + 1).padStart(2, '0')}`;
    if (index === 0) {
      return { month, status: 'registered', figures: figures(), changeFromYearBefore: 45 };
    }
    if (index === 1) return { month, status: 'unregistered' };
    return { month, status: 'unfinished' };
  }),
  totals: figures({ bought: 1100, gain: 620 }),
  adjustments: -150,
  gain: 470,
  costWithout: 1500,
  costWith: 880,
  selfSufficiency: 0.25,
  selfUseShare: null,
  valuePerUsedKwh: 1.5,
  valuePerSoldKwh: null,
  ...change,
});

describe('a year', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [YearPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function open(value = year(), param?: string) {
    const fixture = TestBed.createComponent(YearPage);
    if (param) fixture.componentRef.setInput('year', param);
    const html = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne(`/api/years/${param ?? 'current'}`).flush(value);
    await fixture.whenStable();
    const clean = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();
    const text = () => clean(html);
    const month = (id: string) => clean(html.querySelector(`[data-month="${id}"]`));
    const link = (href: string) => html.querySelector(`a[href="${href}"]`);
    return { fixture, html, text, month, link };
  }

  it('starts on the current year, with all twelve months', async () => {
    const { html, text } = await open();

    expect(text()).toContain('2026');
    expect(html.querySelectorAll('[data-month]')).toHaveLength(12);
  });

  it('shows a registered month’s figures and links to it', async () => {
    const { month, link } = await open();

    const january = month('2026-01');
    expect(january).toContain('Januari');
    expect(january).toMatch(/Köpt ?1 000 kWh/);
    expect(january).toMatch(/Producerat ?300 kWh/);
    expect(january).toMatch(/Inmatat ?100 kWh/);
    expect(january).toMatch(/Förbrukning egenproduktion ?200 kWh/);
    expect(january).toMatch(/Solproduktion ?420,00 kr/);
    expect(january).toMatch(/Besparning tidstariff ?100,00 kr/);
    expect(january).toMatch(/Besparning timpris ?−200,00 kr/);
    expect(january).toMatch(/Intjänat ?320,00 kr/);
    expect(january).toContain('+45,00 kr mot 2025');
    expect(link('/manad/2026-01')).not.toBeNull();
  });

  it('marks unregistered months, and offers to register the finished ones', async () => {
    const { month, link } = await open();

    expect(month('2026-02')).toContain('Inte registrerad');
    expect(link('/manad/ny?startMonth=2026-02')).not.toBeNull();
    expect(month('2026-03')).toContain('Inte slut ännu');
    expect(link('/manad/ny?startMonth=2026-03')).toBeNull();
  });

  it('shows the totals, the adjustments apart, and the key figures', async () => {
    const { text } = await open();

    expect(text()).toMatch(/Summa månader ?620,00 kr/);
    expect(text()).toMatch(/Övriga poster ?−150,00 kr/);
    expect(text()).toMatch(/Totalt intjänat ?470,00 kr/);
    expect(text()).toMatch(/Kostnad utan anläggningen ?1 500,00 kr/);
    expect(text()).toMatch(/Kostnad med anläggningen ?880,00 kr/);
    expect(text()).toMatch(/Självförsörjning ?25 %/);
    expect(text()).toMatch(/Egenanvändning ?–/);
    expect(text()).toMatch(/Värde per använd kWh ?1,50 kr\/kWh/);
  });

  it('switches between the years there are', async () => {
    const { fixture, link, text } = await open();
    expect(link('/ar/2025')).not.toBeNull();
    expect(link('/ar/2027')).toBeNull();

    fixture.componentRef.setInput('year', '2025');
    fixture.detectChanges();
    http.expectOne('/api/years/2025').flush(year({ year: 2025, months: [] }));
    await fixture.whenStable();

    expect(link('/ar/2026')).not.toBeNull();
    expect(link('/ar/2024')).toBeNull();
    expect(text()).toContain('2025');
  });

  it('can try again when the year cannot be fetched', async () => {
    const fixture = TestBed.createComponent(YearPage);
    const html = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/years/current').flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();

    (html.querySelector('[role="alert"] button') as HTMLElement).click();
    TestBed.tick();

    http.expectOne('/api/years/current').flush(year());
    await fixture.whenStable();
    expect(html.querySelectorAll('[data-month]')).toHaveLength(12);
  });
});
