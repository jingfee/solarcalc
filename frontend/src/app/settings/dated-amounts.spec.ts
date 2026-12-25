import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { DatedAmount } from '@solarcalc/shared';
import { AdjustmentsCard, InvestmentsCard } from './dated-amounts';

/** Made-up rows. */
const row = (id: number, amount: number, description = `Row ${id}`): DatedAmount => ({
  id,
  date: '2025-04-12',
  description,
  amount,
});

describe('investments and adjustments', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-01T12:00:00Z'));
    TestBed.configureTestingModule({
      imports: [InvestmentsCard, AdjustmentsCard],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  /** One of the cards, with the server holding `rows`. */
  async function open(list: 'investments' | 'adjustments', rows: DatedAmount[]) {
    const url = `/api/${list}`;
    const fixture = TestBed.createComponent<unknown>(
      list === 'investments' ? InvestmentsCard : AdjustmentsCard,
    );
    const html = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne(url).flush(rows);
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
    const fill = (description: string, amount: string) => {
      type('description', description);
      type('amount', amount);
    };
    /** Answers the request that saved or removed, then the reload that follows. */
    const answer = async (path: string, after: DatedAmount[]) => {
      const request = http.expectOne(path);
      request.flush(null);
      http.expectOne(url).flush(after);
      await fixture.whenStable();
      return request.request;
    };
    const alert = () => html.querySelector('[role="alert"]')?.textContent?.trim();
    const text = () => html.textContent?.replace(/\s+/g, ' ');
    return { fixture, html, input, type, click, fill, answer, alert, text };
  }

  const add = '[data-add]';
  const submit = 'button[type="submit"]';

  it('shows the rows in the order the server gives them', async () => {
    const { text } = await open('investments', [row(2, 1000, 'Battery'), row(1, 500, 'Panels')]);

    expect(text()).toMatch(/Battery.*2025-04-12.*1 000,00 kr.*Panels.*500,00 kr/);
  });

  it('shows the sum of the investments', async () => {
    const { text } = await open('investments', [row(2, 1000.1), row(1, 500.2)]);

    expect(text()).toMatch(/Summa ?1 500,30 kr/);
  });

  it('shows no sum of the adjustments', async () => {
    const { text } = await open('adjustments', [row(1, -500)]);

    expect(text()).toContain('−500,00 kr');
    expect(text()).not.toContain('Summa');
  });

  it.each([
    ['investments', 'efter avdrag'],
    ['adjustments', 'batterimoduler'],
  ] as const)('explains what to enter among the %s', async (list, hint) => {
    const { text } = await open(list, []);

    expect(text()).toContain(hint);
  });

  it('adds a row dated today unless another date is picked', async () => {
    const { input, click, fill, answer } = await open('investments', []);
    await click(add);
    expect(input('date').value).toBe('2026-03-01');

    fill(' Panels ', '1 234,5');
    await click(submit);
    const request = await answer('/api/investments', [row(1, 1234.5)]);

    expect(request.method).toBe('POST');
    expect(request.body).toEqual({ date: '2026-03-01', description: 'Panels', amount: 1234.5 });
    expect(input('description')).toBeNull();
  });

  it('adds a negative adjustment', async () => {
    const { input, click, fill, answer } = await open('adjustments', []);
    await click(add);
    // A numeric keyboard on a phone may have no minus sign.
    expect(input('amount').inputMode).toBe('text');

    fill('Repair', '-500');
    await click(submit);
    const request = await answer('/api/adjustments', []);

    expect(request.body).toMatchObject({ amount: -500 });
  });

  it('edits a row', async () => {
    const { input, type, click, answer } = await open('adjustments', [row(7, -12.5, 'Service')]);

    await click('[data-edit="7"]');
    expect(input('date').value).toBe('2025-04-12');
    expect(input('description').value).toBe('Service');
    expect(input('amount').value).toBe('-12,5');

    type('date', '2025-06-30');
    await click(submit);
    const request = await answer('/api/adjustments/7', []);

    expect(request.method).toBe('PUT');
    expect(request.body).toEqual({ date: '2025-06-30', description: 'Service', amount: -12.5 });
  });

  it.each([
    ['investments', '', 'Panels', '1', 'Ange ett datum.'],
    ['investments', '1999-12-31', 'Panels', '1', 'Ange ett datum mellan 2000 och 2100.'],
    ['investments', '20250-01-01', 'Panels', '1', 'Ange ett datum mellan 2000 och 2100.'],
    ['investments', '2025-04-12', ' ', '1', 'Fyll i en beskrivning.'],
    ['investments', '2025-04-12', 'Panels', '', 'Fyll i ett belopp.'],
    ['investments', '2025-04-12', 'Panels', 'abc', 'Belopp: skriv ett tal, till exempel 500.'],
    ['investments', '2025-04-12', 'Panels', '1,234', 'Belopp: högst 2 decimaler.'],
    ['investments', '2025-04-12', 'Panels', '-1', 'En investering måste vara större än 0.'],
    ['adjustments', '2025-04-12', 'Repair', '0', 'Beloppet kan inte vara 0.'],
  ] as const)(
    'does not send to %s the date %j, description %j and amount %j',
    async (list, date, description, amount, message) => {
      const { type, fill, click, alert } = await open(list, []);
      await click(add);

      type('date', date);
      fill(description, amount);
      await click(submit);

      expect(alert()).toBe(message);
    },
  );

  it('keeps the form when saving fails', async () => {
    const { fixture, input, click, fill, alert } = await open('investments', []);
    await click(add);

    fill('Panels', '1');
    await click(submit);
    http.expectOne('/api/investments').flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();

    expect(alert()).toBe('Det gick inte att spara. Försök igen.');
    expect(input('description').value).toBe('Panels');
  });

  it('deletes a row only after it is confirmed', async () => {
    const { click, answer, text } = await open('investments', [row(3, 1, 'Cable')]);

    await click('[data-delete="3"]');
    http.expectNone('/api/investments/3');
    await click('[data-confirm-delete="3"]');
    const request = await answer('/api/investments/3', []);

    expect(request.method).toBe('DELETE');
    expect(text()).not.toContain('Cable');
  });

  it('says so when deleting fails', async () => {
    const { fixture, click, alert } = await open('investments', [row(3, 1)]);

    await click('[data-delete="3"]');
    await click('[data-confirm-delete="3"]');
    http.expectOne('/api/investments/3').flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();

    expect(alert()).toBe('Det gick inte att ta bort. Försök igen.');
  });

  it('offers to try again when the rows cannot be fetched', async () => {
    const fixture = TestBed.createComponent(InvestmentsCard);
    const html = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/investments').flush(null, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(html.querySelector('[role="alert"]')).not.toBeNull();
    expect(html.querySelector('[data-add]')).toBeNull();

    (html.querySelector('[data-retry]') as HTMLElement).click();
    http.expectOne('/api/investments').flush([row(1, 1, 'Panels')]);
    await fixture.whenStable();

    expect(html.textContent).toContain('Panels');
  });
});
