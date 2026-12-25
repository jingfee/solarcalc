import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/app';
import { TEST_PASSWORD, testConfig } from './support';

/** Made-up prices. */
const PRICES = {
  flatGridPrice: 0.51234,
  summerTimeOfUseGridPrice: 0.31,
  feedInPrice: 0.07,
  taxReduction: 0,
};

describe('yearly prices', () => {
  let app: INestApplication;
  let agent: ReturnType<typeof request.agent>;

  beforeEach(async () => {
    app = await createApp({ config: testConfig, database: { inMemory: true } });
    await app.init();
    // Over HTTPS, so the Secure session cookie is sent back.
    agent = request.agent(app.getHttpServer());
    const login = await agent
      .post('/api/auth/login')
      .send({ username: testConfig.username, password: TEST_PASSWORD })
      .expect(204);
    agent.set('Cookie', String(login.headers['set-cookie']).split(';')[0]);
  });

  afterEach(() => app.close());

  const list = async () => (await agent.get('/api/yearly-prices').expect(200)).body as unknown;
  const add = (body: object) => agent.post('/api/yearly-prices').send(body);
  const edit = (year: number | string, body: object) =>
    agent.put(`/api/yearly-prices/${year}`).send(body);
  const remove = (year: number | string) => agent.delete(`/api/yearly-prices/${year}`);

  it('needs a session', async () => {
    await request(app.getHttpServer()).get('/api/yearly-prices').expect(401);
    await request(app.getHttpServer()).post('/api/yearly-prices').expect(401);
  });

  it('starts empty', async () => {
    expect(await list()).toEqual([]);
  });

  it('adds a year and lists the years newest first', async () => {
    const added = await add({ year: 2025, ...PRICES }).expect(201);
    await add({ year: 2026, ...PRICES, feedInPrice: 0.08 }).expect(201);

    expect(added.body).toEqual({ year: 2025, ...PRICES });
    expect(await list()).toEqual([
      { year: 2026, ...PRICES, feedInPrice: 0.08 },
      { year: 2025, ...PRICES },
    ]);
  });

  it('refuses a second set for a year, keeping the first', async () => {
    await add({ year: 2025, ...PRICES }).expect(201);

    await add({ year: 2025, ...PRICES, flatGridPrice: 9 }).expect(409);

    expect(await list()).toEqual([{ year: 2025, ...PRICES }]);
  });

  it('edits a year', async () => {
    await add({ year: 2025, ...PRICES }).expect(201);

    const edited = await edit(2025, { ...PRICES, taxReduction: 0.6 }).expect(200);

    expect(edited.body).toEqual({ year: 2025, ...PRICES, taxReduction: 0.6 });
    expect(await list()).toEqual([{ year: 2025, ...PRICES, taxReduction: 0.6 }]);
  });

  it('deletes a year', async () => {
    await add({ year: 2025, ...PRICES }).expect(201);
    await add({ year: 2026, ...PRICES }).expect(201);

    await remove(2025).expect(204);

    expect(await list()).toEqual([{ year: 2026, ...PRICES }]);
  });

  it.each([2024, 'abc'])('has nothing to edit or delete for the year %s', async (year) => {
    await edit(year, PRICES).expect(404);
    await remove(year).expect(404);
  });

  describe('validation', () => {
    const fields = Object.keys(PRICES);
    const bad: [string, unknown][] = [
      ['missing', undefined],
      ['null', null],
      ['a string', '0,5'],
      ['negative', -0.1],
      ['more than 5 decimals', 0.123456],
    ];
    const cases = fields.flatMap((field) =>
      bad.map(([name, value]) => [field, name, value] as const),
    );

    it.each(cases)('refuses %s that is %s', async (field, _name, value) => {
      const response = await add({ year: 2025, ...PRICES, [field]: value }).expect(400);

      expect(JSON.stringify(response.body)).toContain(field);
      expect(await list()).toEqual([]);
    });

    it.each([undefined, '2025', 2025.5, 1999, 2101])('refuses the year %s', async (year) => {
      await add({ year, ...PRICES }).expect(400);
    });

    it('applies the same rules when editing', async () => {
      await add({ year: 2025, ...PRICES }).expect(201);

      await edit(2025, { ...PRICES, feedInPrice: 0.123456 }).expect(400);
      await edit(2025, { flatGridPrice: 1 }).expect(400);

      expect(await list()).toEqual([{ year: 2025, ...PRICES }]);
    });

    it('refuses a request without a body', async () => {
      await agent.post('/api/yearly-prices').expect(400);
    });
  });
});
