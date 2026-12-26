import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { Month, VariableSupplyPriceResponse, YearlyPrices } from '@solarcalc/shared';
import { MonthFormPage } from './month-form.page';

/** Made-up values. */
const registered = (month: string, change: Partial<Month> = {}): Month => ({
  month,
  bought: 1000,
  produced: 300,
  sold: 100,
  timeOfUseGridPrice: 0.4,
  fifteenMinuteSupplyPrice: 0.8,
  fixedFee: 49,
  variableSupplyPrice: 0.95,
  supplyEarnings: 50,
  result: {} as Month['result'],
  ...change,
});

const PRICES: YearlyPrices[] = [
  {
    year: 2026,
    flatGridPrice: 0.5,
    summerTimeOfUseGridPrice: 0.3,
    feedInPrice: 0.1,
    taxReduction: 0,
  },
];

const GODEL = '/api/variable-supply-price/';

describe('registering a month', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MonthFormPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** The form, with the server holding `months`; `edit` is the month being edited. */
  async function open({
    months = [] as Month[],
    latest = '2026-03',
    edit = undefined as string | undefined,
    prefill = undefined as string | undefined,
    /** What the server answers about GodEl's price, if asked; `'pending'` leaves it unanswered. */
    godel = { price: null, reason: 'failed' } as VariableSupplyPriceResponse | 'pending',
  } = {}) {
    const fixture = TestBed.createComponent(MonthFormPage);
    if (edit) fixture.componentRef.setInput('month', edit);
    if (prefill) fixture.componentRef.setInput('startMonth', prefill);
    const html = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/months').flush({ latestFinishedMonth: latest, months });
    http.expectOne('/api/yearly-prices').flush(PRICES);
    fixture.detectChanges();
    const asked = http.match((request) => request.url.startsWith(GODEL));
    if (godel !== 'pending') {
      asked.forEach((request) => request.flush(godel));
      await fixture.whenStable();
    }

    const field = (name: string) =>
      html.querySelector(`[name="${name}"]`) as HTMLInputElement | null;
    const type = async (values: Record<string, string>) => {
      for (const [name, value] of Object.entries(values)) {
        const element = field(name)!;
        element.value = value;
        element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input'));
      }
      await fixture.whenStable();
    };
    const submit = async () => {
      (html.querySelector('button[type="submit"]') as HTMLElement).click();
      await fixture.whenStable();
    };
    const alert = () => html.querySelector('[role="alert"]')?.textContent?.trim();
    const text = () => html.textContent?.replace(/\s+/g, ' ');
    return { fixture, html, field, type, submit, alert, text, asked };
  }

  const complete = {
    bought: '1000',
    produced: '300',
    sold: '100',
    timeOfUseGridPrice: '0,4',
    fifteenMinuteSupplyPrice: '0,8',
    variableSupplyPrice: '1',
    supplyEarnings: '-12,50',
  };

  it('starts on the latest finished month', async () => {
    const { field } = await open();

    expect(field('monthNumber')!.value).toBe('03');
    expect(field('year')!.value).toBe('2026');
  });

  it('starts on the month it was opened for', async () => {
    const { field } = await open({ prefill: '2025-11' });

    expect(field('monthNumber')!.value).toBe('11');
    expect(field('year')!.value).toBe('2025');
  });

  it('asks for the time-of-use price only in winter months', async () => {
    const { field, type } = await open();
    expect(field('timeOfUseGridPrice')).not.toBeNull();

    await type({ monthNumber: '04' });

    expect(field('timeOfUseGridPrice')).toBeNull();
  });

  it('registers what was typed and opens the month', async () => {
    const { type, submit, fixture } = await open();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    await type(complete);
    await submit();
    const request = http.expectOne('/api/months');
    request.flush(null);
    await fixture.whenStable();

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      month: '2026-03',
      bought: 1000,
      produced: 300,
      sold: 100,
      timeOfUseGridPrice: 0.4,
      fifteenMinuteSupplyPrice: 0.8,
      fixedFee: null,
      variableSupplyPrice: 1,
      supplyEarnings: -12.5,
    });
    expect(navigate).toHaveBeenCalledWith(['/manad', '2026-03']);
  });

  it('calculates the 15-minute price while typing, with the last fixed fee', async () => {
    const months = [registered('2026-02', { fixedFee: null }), registered('2026-01')];
    const { field, type, submit } = await open({ months });
    expect(field('fixedFee')!.value).toBe('49');

    await type({ ...complete, fifteenMinuteSupplyPrice: '', bought: '300', cost: '249' });

    expect(field('fifteenMinuteSupplyPrice')!.value).toBe('0,66667');
    expect(field('fifteenMinuteSupplyPrice')!.readOnly).toBe(true);
    await submit();
    const request = http.expectOne('/api/months');
    expect(request.request.body).toMatchObject({
      fifteenMinuteSupplyPrice: 0.66667,
      fixedFee: 49,
    });
    request.flush(null, { status: 500, statusText: 'Error' });
  });

  it('says which breakdown the cost comes from, and where the variable price is', async () => {
    const { text, html } = await open();

    expect(text()).toContain('före avdrag för såld el');
    expect(text()).toContain('Totalt elpris');
    expect(
      html.querySelector('a[href="https://godel.se/elavtal-priser/forsta-elpriset/"]'),
    ).not.toBeNull();
  });

  it('asks about an unchanged variable price but saves it', async () => {
    const { type, submit, text } = await open({ months: [registered('2026-02')] });
    const question = 'Samma pris som förra månaden. Har GodEl uppdaterat sidan?';
    expect(text()).not.toContain(question);

    await type({ ...complete, variableSupplyPrice: '0,95' });

    expect(text()).toContain(question);
    await submit();
    http.expectOne('/api/months').flush(null, { status: 500, statusText: 'Error' });
  });

  it.each([
    [{ bought: '' }, 'Fyll i Köpt.'],
    [{ supplyEarnings: '' }, 'Fyll i Tjänat elhandel.'],
    [{ sold: '301' }, 'Inmatat kan inte vara mer än producerat.'],
    [{ bought: '-1' }, 'Köpt kan inte vara negativt.'],
    [{ variableSupplyPrice: '0,123456' }, 'Elhandel marknad: högst 5 decimaler.'],
    [{ year: '2026', monthNumber: '04' }, 'Månaden är inte slut ännu.'],
  ])('does not send %j', async (change, message) => {
    const { type, submit, alert } = await open();

    await type(complete);
    await type(change);
    await submit();

    expect(alert()).toBe(message);
  });

  it('does not register a month twice', async () => {
    const { type, submit, alert, html } = await open({ months: [registered('2026-03')] });

    await type(complete);
    await submit();

    expect(alert()).toBe('Månaden är redan registrerad.');
    expect(html.querySelector('a[href="/manad/2026-03"]')).not.toBeNull();
  });

  it('links to Inställningar for a year without prices', async () => {
    const { type, submit, alert, html } = await open();

    await type({ ...complete, year: '2025' });
    await submit();

    expect(alert()).toBe('Fyll i årspriserna för 2025 först.');
    expect(html.querySelector('a[href="/installningar"]')).not.toBeNull();
  });

  it('saves a changed fixed fee although the price is not calculated anew', async () => {
    const { type, submit, text } = await open({
      months: [registered('2026-02')],
      edit: '2026-02',
    });
    expect(text()).toContain('Skriv kostnaden igen för att räkna om priset.');

    await type({ fixedFee: '59' });
    await submit();
    const request = http.expectOne('/api/months/2026-02');

    expect(request.request.body).toMatchObject({ fixedFee: 59, fifteenMinuteSupplyPrice: 0.8 });
    request.flush(null, { status: 500, statusText: 'Error' });
  });

  it('edits a month without changing which one it is', async () => {
    const { field, type, submit } = await open({
      months: [registered('2026-02')],
      edit: '2026-02',
    });

    expect(field('year')).toBeNull();
    expect(field('bought')!.value).toBe('1000');
    expect(field('fifteenMinuteSupplyPrice')!.value).toBe('0,8');
    await type({ bought: '900' });
    await submit();
    const request = http.expectOne('/api/months/2026-02');

    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({ bought: 900, fixedFee: 49 });
    expect(request.request.body).not.toHaveProperty('month');
    request.flush(null, { status: 500, statusText: 'Error' });
  });

  describe('GodEl’s price', () => {
    const fetched = { price: 1.2345, checkIt: false };
    const notUpdated = { price: null, reason: 'notUpdated' } as const;
    const retry = (html: HTMLElement) =>
      [...html.querySelectorAll('button')].find(
        (button) => button.textContent?.trim() === 'Försök igen',
      );

    it('is filled in for the latest finished month', async () => {
      const { field, type, submit, asked, text } = await open({ godel: fetched });

      expect(asked.map(({ request }) => request.url)).toEqual([`${GODEL}2026-03`]);
      expect(field('variableSupplyPrice')!.value).toBe('1,2345');
      expect(text()).toContain('Priset är hämtat från GodEl.');
      await type({ bought: '1000', produced: '300', sold: '100', timeOfUseGridPrice: '0,4' });
      await type({ fifteenMinuteSupplyPrice: '0,8', supplyEarnings: '50' });
      await submit();
      const request = http.expectOne('/api/months');
      expect(request.request.body).toMatchObject({ variableSupplyPrice: 1.2345 });
      request.flush(null, { status: 500, statusText: 'Error' });
    });

    it('asks for it to be checked without a previous month', async () => {
      const { text } = await open({ godel: { price: 1.2345, checkIt: true } });

      expect(text()).toContain('Förra månaden är inte registrerad, så kontrollera priset.');
    });

    it('is not asked for when editing', async () => {
      const { asked } = await open({ months: [registered('2026-03')], edit: '2026-03' });

      expect(asked).toEqual([]);
    });

    it('is not asked for when the month is registered', async () => {
      const { asked } = await open({ months: [registered('2026-03')] });

      expect(asked).toEqual([]);
    });

    it('is asked for only once the latest finished month is chosen, and stays with it', async () => {
      const { asked, type, field, fixture } = await open({ prefill: '2026-02' });
      expect(asked).toEqual([]);

      await type({ monthNumber: '01' });
      const month = field('monthNumber') as unknown as HTMLSelectElement;
      month.value = '03';
      month.dispatchEvent(new Event('change'));
      http.expectOne(`${GODEL}2026-03`).flush(fetched);
      await fixture.whenStable();
      expect(field('variableSupplyPrice')!.value).toBe('1,2345');

      await type({ monthNumber: '02' });

      expect(field('variableSupplyPrice')!.value).toBe('');
    });

    it.each(['0,9', ''])('never overwrites the typed %j', async (typed) => {
      const { asked, field, fixture } = await open({ godel: 'pending' });
      const input = field('variableSupplyPrice')!;
      for (const value of ['1', typed]) {
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }

      asked[0].flush(fetched);
      await fixture.whenStable();

      expect(input.value).toBe(typed);
    });

    it('can be tried again while GodEl has not updated it', async () => {
      const { html, field, text, fixture } = await open({ godel: notUpdated });
      expect(text()).toContain('GodEl verkar inte ha uppdaterat priset ännu');
      expect(field('variableSupplyPrice')!.value).toBe('');

      retry(html)!.click();
      http.expectOne(`${GODEL}2026-03`).flush(fetched);
      await fixture.whenStable();

      expect(field('variableSupplyPrice')!.value).toBe('1,2345');
      expect(text()).not.toContain('GodEl verkar inte');
    });

    it('offers to try again after the owner has typed and emptied the field', async () => {
      const { html, field, type, fixture } = await open({ godel: notUpdated });

      await type({ variableSupplyPrice: '1' });
      expect(retry(html)).toBeUndefined();
      await type({ variableSupplyPrice: '' });
      retry(html)!.click();
      http.expectOne(`${GODEL}2026-03`).flush(fetched);
      await fixture.whenStable();

      expect(field('variableSupplyPrice')!.value).toBe('1,2345');
    });

    it('is filled in after a price was typed and emptied for another month', async () => {
      const { type, field, fixture } = await open({ prefill: '2026-02' });

      await type({ variableSupplyPrice: '1' });
      await type({ variableSupplyPrice: '' });
      const month = field('monthNumber') as unknown as HTMLSelectElement;
      month.value = '03';
      month.dispatchEvent(new Event('change'));
      http.expectOne(`${GODEL}2026-03`).flush(fetched);
      await fixture.whenStable();

      expect(field('variableSupplyPrice')!.value).toBe('1,2345');
    });

    it('takes back the complaint about an empty price when it arrives', async () => {
      const { asked, alert, fixture } = await open({ godel: 'pending' });
      // Not `type`, which would wait for the unanswered request.
      for (const [name, value] of Object.entries(complete)) {
        if (name === 'variableSupplyPrice') continue;
        const element = fixture.nativeElement.querySelector(`[name="${name}"]`);
        element.value = value;
        element.dispatchEvent(new Event('input'));
      }
      (fixture.nativeElement.querySelector('button[type="submit"]') as HTMLElement).click();
      fixture.detectChanges();
      expect(alert()).toBe('Fyll i Elhandel marknad.');

      asked[0].flush(fetched);
      await fixture.whenStable();

      expect(alert()).toBeUndefined();
    });

    it.each(['a failed fetch', 'a failed request'])(
      'leaves the form usable on %s',
      async (kind) => {
        const { asked, field, type, submit, text, fixture } = await open({ godel: 'pending' });

        if (kind === 'a failed fetch') asked[0].flush({ price: null, reason: 'failed' });
        else asked[0].flush(null, { status: 500, statusText: 'Error' });
        await fixture.whenStable();

        expect(text()).toContain('Det gick inte att hämta priset från GodEl. Skriv det själv.');
        expect(field('variableSupplyPrice')!.value).toBe('');
        await type(complete);
        await submit();
        http.expectOne('/api/months').flush(null, { status: 500, statusText: 'Error' });
      },
    );
  });
});
