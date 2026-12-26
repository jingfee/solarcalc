import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { Month } from '@solarcalc/shared';
import { MonthPage } from './month.page';

/** Made-up values. */
const month = (taxReduction: number): Month => ({
  month: '2025-01',
  bought: 1000,
  produced: 0,
  sold: 0,
  timeOfUseGridPrice: 0.4,
  fifteenMinuteSupplyPrice: 0.8,
  fixedFee: null,
  variableSupplyPrice: 1,
  supplyEarnings: 0,
  result: {
    selfUsed: 0,
    solarGain: {
      selfUsedGrid: 0,
      selfUsedSupply: 0,
      feedIn: 0,
      supplyEarnings: 0,
      taxReduction,
      total: taxReduction,
    },
    timeOfUseGain: 111,
    fifteenMinuteGain: -222,
    gain: -111,
    costWithout: 1500,
    costWith: 1611,
    selfSufficiency: 0.25,
    selfUseShare: null,
    valuePerUsedKwh: null,
    valuePerSoldKwh: null,
  },
});

describe('a month', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MonthPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function open(value: Month) {
    const fixture = TestBed.createComponent(MonthPage);
    fixture.componentRef.setInput('month', value.month);
    const html = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/months/2025-01').flush(value);
    await fixture.whenStable();
    const text = () => html.textContent?.replace(/\s+/g, ' ');
    const click = async (selector: string) => {
      (html.querySelector(selector) as HTMLElement).click();
      await fixture.whenStable();
    };
    return { fixture, html, text, click };
  }

  it('shows the gain, the costs and the key figures', async () => {
    const { text } = await open(month(60));

    expect(text()).toContain('Januari 2025');
    expect(text()).toMatch(/Besparning tidstariff ?111,00 kr/);
    expect(text()).toMatch(/Besparning timpris ?−222,00 kr/);
    expect(text()).toMatch(/Skattereduktion ?60,00 kr/);
    expect(text()).toMatch(/Kostnad utan anläggningen ?1 500,00 kr/);
    expect(text()).toMatch(/Självförsörjning ?25 %/);
    expect(text()).toMatch(/Egenanvändning ?–/);
  });

  it('leads back to the month’s year', async () => {
    const { html } = await open(month(0));

    expect(html.querySelector('a[href="/ar/2025"]')).not.toBeNull();
  });

  it('hides a tax reduction of 0', async () => {
    const { text } = await open(month(0));

    expect(text()).not.toContain('Skattereduktion');
  });

  it('deletes the month only after it is confirmed', async () => {
    const { fixture, click } = await open(month(0));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    await click('[data-delete]');
    http.expectNone('/api/months/2025-01');
    await click('[data-confirm-delete]');
    const request = http.expectOne('/api/months/2025-01');
    request.flush(null);
    await fixture.whenStable();

    expect(request.request.method).toBe('DELETE');
    expect(navigate).toHaveBeenCalledWith(['/ar', '2025']);
  });
});
