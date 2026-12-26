import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/app';
import { PAGE_URL, site, table } from './godel-fixture';
import { TEST_PASSWORD, testConfig } from './support';

/** A made-up month, without its variable supply price. */
const MONTH = {
  bought: 1000,
  produced: 300,
  sold: 100,
  timeOfUseGridPrice: 0.4,
  fifteenMinuteSupplyPrice: 0.8,
  fixedFee: 49,
  supplyEarnings: 50,
};

const TABLE_URL = 'https://app.everviz.com/inject/month-3/';

describe('the variable supply price from GodEl', () => {
  let app: INestApplication;
  let agent: ReturnType<typeof request.agent>;
  let pages: Record<string, string>;
  let fetched: { url: string; init: RequestInit | undefined }[];
  let fetchFails: Error | null;

  const fakeFetch: typeof fetch = (input, init) => {
    const url = String(input);
    fetched.push({ url, init });
    if (fetchFails) return Promise.reject(fetchFails);
    const body = pages[url];
    return Promise.resolve(new Response(body ?? '', { status: body === undefined ? 404 : 200 }));
  };

  beforeEach(async () => {
    pages = site();
    fetched = [];
    fetchFails = null;
    app = await createApp({
      config: testConfig,
      database: { inMemory: true },
      // March 2026, so February is the latest finished month.
      now: () => new Date('2026-03-15T12:00:00Z'),
      fetch: fakeFetch,
    });
    await app.init();
    agent = request.agent(app.getHttpServer());
    const login = await agent
      .post('/api/auth/login')
      .send({ username: testConfig.username, password: TEST_PASSWORD })
      .expect(204);
    agent.set('Cookie', String(login.headers['set-cookie']).split(';')[0]);
    await agent
      .post('/api/yearly-prices')
      .send({
        year: 2026,
        flatGridPrice: 0.5,
        summerTimeOfUseGridPrice: 0.3,
        feedInPrice: 0.1,
        taxReduction: 0,
      })
      .expect(201);
  });

  afterEach(() => app.close());

  const register = (month: string, variableSupplyPrice: number) =>
    agent
      .post('/api/months')
      .send({ ...MONTH, month, variableSupplyPrice })
      .expect(201);
  const price = async (month = '2026-02') =>
    (await agent.get(`/api/variable-supply-price/${month}`).expect(200)).body as unknown;

  it('needs a session', async () => {
    await request(app.getHttpServer()).get('/api/variable-supply-price/2026-02').expect(401);
    expect(fetched).toEqual([]);
  });

  it('fetches the SE3 monthly price in kr/kWh, looking the table up', async () => {
    await register('2026-01', 1);

    expect(await price()).toEqual({ price: 1.2345, checkIt: false });
    expect(fetched.map(({ url }) => url)).toEqual([
      PAGE_URL,
      'https://app.everviz.com/inject/LAYOUT_1/',
      TABLE_URL,
    ]);
  });

  it('sends nothing but the address, and gives up in time', async () => {
    await price();

    for (const { init } of fetched) {
      expect(Object.keys(init ?? {})).toEqual(['signal']);
    }
  });

  it('asks for the price to be checked when the previous month is not registered', async () => {
    expect(await price()).toEqual({ price: 1.2345, checkIt: true });
  });

  it('has no price when it is still the previous month’s', async () => {
    await register('2026-01', 1.2345);

    expect(await price()).toEqual({ price: null, reason: 'notUpdated' });
  });

  it('reads a negative price with thousands spaced', async () => {
    pages[TABLE_URL] = table('-1&nbsp;234,50');

    expect(await price()).toMatchObject({ price: -12.345 });
  });

  it.each(['2026-01', '2026-03', 'nonsense'])(
    'fetches nothing for %s, which is not the latest finished month',
    async (month) => {
      await agent.get(`/api/variable-supply-price/${month}`).expect(409);
      expect(fetched).toEqual([]);
    },
  );

  it('fetches nothing for a registered month', async () => {
    await register('2026-02', 1);

    await agent.get('/api/variable-supply-price/2026-02').expect(409);
    expect(fetched).toEqual([]);
  });

  const failed = { price: null, reason: 'failed' };

  it('fails on a timeout or a network error', async () => {
    fetchFails = new DOMException('Timed out', 'TimeoutError');

    expect(await price()).toEqual(failed);
  });

  it.each([PAGE_URL, 'https://app.everviz.com/inject/LAYOUT_1/', TABLE_URL])(
    'fails when %s answers with an error',
    async (url) => {
      delete pages[url];

      expect(await price()).toEqual(failed);
    },
  );

  it.each([
    ['a page without the layout', PAGE_URL, '<html>Under ombyggnad</html>'],
    ['a layout without options', 'https://app.everviz.com/inject/LAYOUT_1/', 'alert(1)'],
    [
      'a layout without the table',
      'https://app.everviz.com/inject/LAYOUT_1/',
      'var options = {"data":[{"hash":"x","name":"Elområde 3 - Kvartspris"}]};',
    ],
    [
      'a hash that is not one',
      'https://app.everviz.com/inject/LAYOUT_1/',
      'var options = {"data":[{"hash":"../x","name":"Elområde 3 - Månadspris"}]};',
    ],
    ['options that are not data', TABLE_URL, 'var options = {data: process.exit()};'],
    ['a table without the row', TABLE_URL, 'var options = {"data":{"value":[["a","1,00"]]}};'],
    ['a price that is not a number', TABLE_URL, table('Kommer snart')],
    [
      'two prices',
      TABLE_URL,
      'var options = {"data":{"value":[["Totalt elpris","100,00","200,00"]]}};',
    ],
  ])('fails on %s', async (_, url, body) => {
    pages[url] = body;

    expect(await price()).toEqual(failed);
  });
});
