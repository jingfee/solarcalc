import type { DatedAmount, Month } from '@solarcalc/shared';
import { calculateOverview } from '../src/calculation/overview';

/** A made-up registered month with the given gain, all of it solar unless said otherwise. */
function month(
  name: string,
  gain: number,
  parts: { timeOfUse?: number; fifteenMinute?: number; costWithout?: number } = {},
): Month {
  const { timeOfUse = 0, fifteenMinute = 0, costWithout = 1000 } = parts;
  return {
    month: name,
    result: {
      solarGain: { total: gain - timeOfUse - fifteenMinute },
      timeOfUseGain: timeOfUse,
      fifteenMinuteGain: fifteenMinute,
      gain,
      costWithout,
      costWith: costWithout - gain,
    },
  } as Month;
}

/** `count` months in a row from `first`, each with the same gain. */
const run = (first: string, count: number, gain: number) =>
  Array.from({ length: count }, (_, index) => {
    const date = new Date(`${first}-01T00:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + index);
    return month(date.toISOString().slice(0, 7), gain);
  });

const amount = (date: string, value: number): DatedAmount => ({
  id: 0,
  date,
  description: 'Made up',
  amount: value,
});

describe('the estimate', () => {
  it('divides what is left of all investments by the pace of the last 12 months', () => {
    const overview = calculateOverview(
      run('2025-01', 12, 100),
      [amount('2024-12-01', 2000), amount('2025-06-01', 1000)],
      [],
    );

    expect(overview.investment).toBe(3000);
    expect(overview.paidBack).toBeCloseTo(0.4);
    expect(overview.yearlyReturn).toBeCloseTo(0.4);
    // 1800 kr left at 1200 kr a year is 18 months after December 2025.
    expect(overview.estimatedPaybackMonth).toBe('2027-06');
    expect(overview.paidBackMonth).toBeNull();
  });

  it('takes the month it falls in when the pace does not come out even', () => {
    const overview = calculateOverview(run('2025-01', 12, 100), [amount('2025-01-01', 1350)], []);

    expect(overview.estimatedPaybackMonth).toBe('2026-02');
  });

  it('counts only the last 12 registered months, and the adjustments dated in them', () => {
    const overview = calculateOverview(
      [...run('2023-01', 3, 900), ...run('2025-01', 12, 100)],
      [amount('2023-01-01', 10000)],
      [amount('2025-03-15', 300), amount('2024-06-01', 800), amount('2026-01-01', 500)],
    );

    expect(overview.yearlyReturn).toBeCloseTo(1500 / 10000);
    // All gain, old months and every adjustment included, counts as paid back.
    expect(overview.paidBack).toBeCloseTo((2700 + 1200 + 1600) / 10000);
    // 4500 kr left at 1500 kr a year.
    expect(overview.estimatedPaybackMonth).toBe('2028-12');
  });

  it('is not given with fewer than 12 registered months', () => {
    const overview = calculateOverview(run('2025-01', 11, 100), [amount('2025-01-01', 5000)], []);

    expect(overview.yearlyReturn).toBeNull();
    expect(overview.estimatedPaybackMonth).toBeNull();
    expect(overview.paidBack).toBeCloseTo(0.22);
  });

  it.each([-100, 0])('is not given when the pace is %s kr a month', (gain) => {
    const overview = calculateOverview(run('2025-01', 12, gain), [amount('2025-01-01', 5000)], []);

    expect(overview.yearlyReturn).toBeNull();
    expect(overview.estimatedPaybackMonth).toBeNull();
  });

  it('gives no date when it is too far off to write as a month', () => {
    const overview = calculateOverview(run('2025-01', 12, 0.01), [amount('2025-01-01', 5000)], []);

    expect(overview.estimatedPaybackMonth).toBeNull();
    expect(overview.yearlyReturn).toBeGreaterThan(0);
  });

  it('gives the month everything was paid back instead', () => {
    const overview = calculateOverview(run('2025-01', 12, 100), [amount('2025-01-01', 450)], []);

    expect(overview.paidBackMonth).toBe('2025-05');
    expect(overview.estimatedPaybackMonth).toBeNull();
    expect(overview.paidBack).toBeCloseTo(1200 / 450);
    expect(overview.yearlyReturn).toBeCloseTo(1200 / 450);
  });

  it('gives the latest such month when the gain fell back below in between', () => {
    const overview = calculateOverview(
      [month('2025-01', 500), month('2025-02', -200), month('2025-03', 300)],
      [amount('2025-01-01', 450)],
      [],
    );

    expect(overview.paidBackMonth).toBe('2025-03');
  });

  it('has neither ratio nor date without investments', () => {
    const overview = calculateOverview(run('2025-01', 12, 100), [], []);

    expect(overview).toMatchObject({
      investment: 0,
      paidBack: null,
      yearlyReturn: null,
      paidBackMonth: null,
      estimatedPaybackMonth: null,
    });
  });
});

describe('the overview’s sums', () => {
  const months = [
    month('2023-11', 500, { timeOfUse: 100, fifteenMinute: -50, costWithout: 9000 }),
    ...run('2025-01', 12, 100),
  ];
  const overview = calculateOverview(
    months,
    [amount('2025-02-10', 2000)],
    [amount('2025-07-01', -300), amount('2026-02-01', 40)],
  );

  it('splits all gain into its parts', () => {
    expect(overview.gain).toEqual({
      solarGain: 1650,
      timeOfUseGain: 100,
      fifteenMinuteGain: -50,
      adjustments: -260,
      total: 1440,
    });
  });

  it('gives the cost over the last 12 registered months', () => {
    expect(overview.lastTwelve).toEqual({ months: 12, costWithout: 12000, costWith: 10800 });
  });

  it('gives every year from the first with a gain to the last', () => {
    expect(overview.years.map(({ year, total }) => [year, total])).toEqual([
      [2023, 500],
      [2024, 0],
      [2025, 900],
      [2026, 40],
    ]);
  });

  it('accumulates the gain month by month against what was invested by then', () => {
    const at = (name: string) => overview.accumulated.find((point) => point.month === name);

    expect(overview.accumulated[0]).toEqual({ month: '2023-11', gain: 500, investment: 0 });
    expect(at('2024-06')).toEqual({ month: '2024-06', gain: 500, investment: 0 });
    expect(at('2025-02')).toEqual({ month: '2025-02', gain: 700, investment: 2000 });
    expect(overview.accumulated.at(-1)).toEqual({
      month: '2026-02',
      gain: 1440,
      investment: 2000,
    });
  });

  it('is empty with nothing entered', () => {
    expect(calculateOverview([], [], [])).toMatchObject({
      registeredMonths: 0,
      years: [],
      accumulated: [],
    });
  });
});
