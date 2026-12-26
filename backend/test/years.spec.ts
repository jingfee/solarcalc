import type { INestApplication } from '@nestjs/common';
import type { YearMonth, YearResponse } from '@solarcalc/shared';
import request from 'supertest';
import { createApp } from '../src/app';
import { TEST_PASSWORD, testConfig } from './support';

/** Made-up prices and months. */
const PRICES = {
  flatGridPrice: 0.5,
  summerTimeOfUseGridPrice: 0.3,
  feedInPrice: 0.1,
  taxReduction: 0.6,
};

/** Gain 720: solar 420, time-of-use 100, 15-minute 200. */
const WINTER = {
  month: '2025-01',
  bought: 1000,
  produced: 300,
  sold: 100,
  timeOfUseGridPrice: 0.4,
  fifteenMinuteSupplyPrice: 0.8,
  fixedFee: 49,
  variableSupplyPrice: 1,
  supplyEarnings: 50,
};

const SUMMER = {
  ...WINTER,
  month: '2025-06',
  bought: 100,
  produced: 900,
  sold: 600,
  timeOfUseGridPrice: null,
};

describe('years', () => {
  let app: INestApplication;
  let agent: ReturnType<typeof request.agent>;
  let now: Date;

  beforeEach(async () => {
    now = new Date('2026-03-15T12:00:00Z');
    app = await createApp({ config: testConfig, database: { inMemory: true }, now: () => now });
    await app.init();
    // Over HTTPS, so the Secure session cookie is sent back.
    agent = request.agent(app.getHttpServer());
    const login = await agent
      .post('/api/auth/login')
      .send({ username: testConfig.username, password: TEST_PASSWORD })
      .expect(204);
    agent.set('Cookie', String(login.headers['set-cookie']).split(';')[0]);
    for (const year of [2025, 2026]) {
      await agent
        .post('/api/yearly-prices')
        .send({ year, ...PRICES })
        .expect(201);
    }
  });

  afterEach(() => app.close());

  const read = async (year: number | 'current') =>
    (await agent.get(`/api/years/${year}`).expect(200)).body as YearResponse;
  const add = (body: object) => agent.post('/api/months').send(body).expect(201);
  const adjust = (date: string, amount: number) =>
    agent.post('/api/adjustments').send({ date, description: 'Made up', amount }).expect(201);
  const registered = (month: YearMonth) => {
    if (month.status !== 'registered') throw new Error(`${month.month} is not registered`);
    return month;
  };

  it('needs a session', async () => {
    await request(app.getHttpServer()).get('/api/years/2025').expect(401);
  });

  it('starts on the ongoing year in the owner’s time zone', async () => {
    // Already 2027 in Stockholm, still 2026 in UTC.
    now = new Date('2026-12-31T23:30:00Z');

    expect((await read('current')).year).toBe(2027);
  });

  it.each(['abc', '1999', '2101', '2025.5'])('refuses the year %s', async (year) => {
    await agent.get(`/api/years/${year}`).expect(400);
  });

  it('gives all twelve months, saying which are registered or not yet finished', async () => {
    await add({ ...WINTER, month: '2026-01' });

    const { months } = await read(2026);

    expect(months.map(({ month }) => month)).toEqual(
      Array.from({ length: 12 }, (_, index) => `2026-${String(index + 1).padStart(2, '0')}`),
    );
    expect(months.slice(0, 4).map(({ status }) => status)).toEqual([
      'registered',
      'unregistered',
      'unfinished',
      'unfinished',
    ]);
  });

  it('gives each registered month its figures', async () => {
    await add(WINTER);

    const { months } = await read(2025);
    const { figures } = registered(months[0]!);

    expect(figures).toMatchObject({ bought: 1000, produced: 300, sold: 100, selfUsed: 200 });
    expect(figures.solarGain).toBeCloseTo(420);
    expect(figures.timeOfUseGain).toBeCloseTo(100);
    expect(figures.fifteenMinuteGain).toBeCloseTo(200);
    expect(figures.gain).toBeCloseTo(720);
  });

  it('adds up the year, with its adjustments apart from the months', async () => {
    await add(WINTER);
    await add(SUMMER);
    await adjust('2025-01-01', 500);
    await adjust('2025-12-31', -200);
    await adjust('2024-12-31', 9000);
    await adjust('2026-01-01', 9000);

    const year = await read(2025);
    const [january, june] = [registered(year.months[0]!), registered(year.months[5]!)];

    expect(year.totals).toMatchObject({ bought: 1100, produced: 1200, sold: 700, selfUsed: 500 });
    expect(year.totals.solarGain).toBeCloseTo(january.figures.solarGain + june.figures.solarGain);
    expect(year.totals.timeOfUseGain).toBeCloseTo(120);
    expect(year.totals.fifteenMinuteGain).toBeCloseTo(220);
    expect(year.totals.gain).toBeCloseTo(january.figures.gain + june.figures.gain);
    expect(year.adjustments).toBe(300);
    expect(year.gain).toBeCloseTo(year.totals.gain + 300);
    expect(year.costWithout - year.costWith).toBeCloseTo(year.totals.gain);
  });

  it('works out the key figures from the year’s sums, not from the months’ ratios', async () => {
    await add(WINTER);
    await add(SUMMER);

    const year = await read(2025);

    expect(year.selfSufficiency).toBeCloseTo(500 / 1600);
    expect(year.selfUseShare).toBeCloseTo(500 / 1200);
    expect(year.valuePerUsedKwh).toBeCloseTo(1.5);
    // 700 sold kWh at 0.7 kr, and 100 kr from the retailer.
    expect(year.valuePerSoldKwh).toBeCloseTo(590 / 700);
    expect(year.costWithout).toBeCloseTo(1600 * 1.5);
  });

  it('has only the adjustments, and no ratios, when no month is registered', async () => {
    await adjust('2025-05-05', 250);

    const year = await read(2025);

    expect(year.totals).toMatchObject({ bought: 0, gain: 0 });
    expect(year).toMatchObject({
      adjustments: 250,
      gain: 250,
      costWithout: 0,
      costWith: 0,
      selfSufficiency: null,
      selfUseShare: null,
      valuePerUsedKwh: null,
      valuePerSoldKwh: null,
    });
  });

  it('compares a month with the same month the year before, when that is registered', async () => {
    await add(WINTER);
    await add({ ...WINTER, month: '2026-01', bought: 2000 });
    await add({ ...WINTER, month: '2026-02' });

    const { months } = await read(2026);

    // 1000 more bought kWh, each gaining 0.3 kr.
    expect(registered(months[0]!).changeFromYearBefore).toBeCloseTo(300);
    expect(registered(months[1]!).changeFromYearBefore).toBeNull();
  });

  it('reaches back to the earliest year with anything in it, and at least one year', async () => {
    expect(await read(2026)).toMatchObject({ firstYear: 2025, lastYear: 2026 });

    await adjust('2022-06-01', 100);

    expect(await read(2026)).toMatchObject({ firstYear: 2022, lastYear: 2026 });
  });
});
