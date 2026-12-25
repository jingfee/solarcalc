import type { INestApplication } from '@nestjs/common';
import type { Month, MonthsResponse } from '@solarcalc/shared';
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

const SUMMER = { ...WINTER, month: '2025-06', timeOfUseGridPrice: null };

describe('months', () => {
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
    await agent
      .post('/api/yearly-prices')
      .send({ year: 2025, ...PRICES })
      .expect(201);
  });

  afterEach(() => app.close());

  const list = async () => (await agent.get('/api/months').expect(200)).body as MonthsResponse;
  const read = async (month: string) =>
    (await agent.get(`/api/months/${month}`).expect(200)).body as Month;
  const add = (body: object) => agent.post('/api/months').send(body);
  const edit = (month: string, body: object) => agent.put(`/api/months/${month}`).send(body);
  const remove = (month: string) => agent.delete(`/api/months/${month}`);

  it('needs a session', async () => {
    await request(app.getHttpServer()).get('/api/months').expect(401);
    await request(app.getHttpServer()).post('/api/months').expect(401);
  });

  it('starts empty', async () => {
    expect((await list()).months).toEqual([]);
  });

  it('registers months and lists them newest first, with their results', async () => {
    const added = await add(WINTER).expect(201);
    await add(SUMMER).expect(201);

    expect(added.body).toMatchObject(WINTER);
    const { months } = await list();
    expect(months.map(({ month }) => month)).toEqual(['2025-06', '2025-01']);
    expect(months[1].result.gain).toBeCloseTo(720);
    expect(await read('2025-01')).toEqual(added.body);
  });

  it('edits a month', async () => {
    await add(WINTER).expect(201);
    const { month, ...values } = WINTER;

    await edit(month, { ...values, bought: 2000, fixedFee: null }).expect(200);

    expect(await read(month)).toMatchObject({ bought: 2000, fixedFee: null });
  });

  it('deletes a month', async () => {
    await add(WINTER).expect(201);
    await add(SUMMER).expect(201);

    await remove('2025-01').expect(204);

    expect((await list()).months.map(({ month }) => month)).toEqual(['2025-06']);
  });

  it('has nothing to read, edit or delete for an unregistered month', async () => {
    const { month, ...values } = WINTER;

    await agent.get(`/api/months/${month}`).expect(404);
    await edit(month, values).expect(404);
    await remove(month).expect(404);
  });

  it('recalculates when the yearly prices are edited', async () => {
    await add(WINTER).expect(201);

    await agent
      .put('/api/yearly-prices/2025')
      .send({ ...PRICES, flatGridPrice: 0.6 })
      .expect(200);

    // 200 self-used and 1000 bought kWh, each worth 0.1 kr more.
    expect((await read('2025-01')).result.gain).toBeCloseTo(840);
  });

  it('keeps the yearly prices while the year has registered months', async () => {
    await add(WINTER).expect(201);

    await agent.delete('/api/yearly-prices/2025').expect(409);
    await remove('2025-01').expect(204);
    await agent.delete('/api/yearly-prices/2025').expect(204);
  });

  it.each(['2025.0', '02025'])('keeps them when the year is written %s', async (year) => {
    await add(WINTER).expect(201);

    await agent.delete(`/api/yearly-prices/${year}`).expect(409);

    expect((await list()).months).toHaveLength(1);
  });

  it('refuses a month that is already registered, keeping the first', async () => {
    await add(WINTER).expect(201);

    await add({ ...WINTER, bought: 1 }).expect(409);

    expect((await read('2025-01')).bought).toBe(1000);
  });

  it('refuses a month whose year has no prices', async () => {
    await add({ ...WINTER, month: '2024-12' }).expect(422);
  });

  it.each(['2026-03', '2026-04', '2027-01'])('refuses %s, which is not finished', async (month) => {
    await add({ ...WINTER, month }).expect(400);
  });

  it('decides which month is finished in the owner’s time zone', async () => {
    // Already April in Stockholm, still March in UTC.
    now = new Date('2026-03-31T22:30:00Z');
    await agent
      .post('/api/yearly-prices')
      .send({ year: 2026, ...PRICES })
      .expect(201);

    expect((await list()).latestFinishedMonth).toBe('2026-03');
    await add({ ...WINTER, month: '2026-03' }).expect(201);
  });

  it('says the latest finished month is December in January', async () => {
    now = new Date('2026-01-10T12:00:00Z');

    expect((await list()).latestFinishedMonth).toBe('2025-12');
  });

  describe('validation', () => {
    const required = [
      'bought',
      'produced',
      'sold',
      'fifteenMinuteSupplyPrice',
      'variableSupplyPrice',
      'supplyEarnings',
    ];

    it.each(required)('refuses a month without %s', async (field) => {
      const response = await add({ ...WINTER, [field]: undefined }).expect(400);

      expect(JSON.stringify(response.body)).toContain(field);
      expect((await list()).months).toEqual([]);
    });

    it.each([
      ['a negative amount of kWh', { bought: -1 }],
      ['sold above produced', { sold: 301 }],
      ['a winter month without a time-of-use price', { timeOfUseGridPrice: null }],
      ['a summer month with a time-of-use price', { month: '2025-06' }],
      ['a negative time-of-use price', { timeOfUseGridPrice: -0.1 }],
      ['a price with 6 decimals', { variableSupplyPrice: 0.123456 }],
      ['kronor with 3 decimals', { supplyEarnings: 0.123 }],
      ['a negative fixed fee', { fixedFee: -1 }],
      ['a month that is not one', { month: '2025-13' }],
      ['a date', { month: '2025-01-01' }],
    ])('refuses %s', async (_name, change) => {
      await add({ ...WINTER, ...change }).expect(400);

      expect((await list()).months).toEqual([]);
    });

    it('takes negative supply prices and earnings', async () => {
      await add({
        ...WINTER,
        fifteenMinuteSupplyPrice: -0.1,
        variableSupplyPrice: -0.2,
        supplyEarnings: -30,
      }).expect(201);
    });

    it('applies the same rules when editing', async () => {
      await add(WINTER).expect(201);
      const { month, ...values } = WINTER;

      await edit(month, { ...values, sold: 301 }).expect(400);
      await edit(month, { ...values, timeOfUseGridPrice: null }).expect(400);

      expect(await read(month)).toMatchObject(WINTER);
    });
  });
});
