import type { INestApplication } from '@nestjs/common';
import type { OverviewResponse } from '@solarcalc/shared';
import request from 'supertest';
import { createApp } from '../src/app';
import { TEST_PASSWORD, testConfig } from './support';

/** Made-up prices and a month that gains 720 kr. */
const PRICES = {
  year: 2025,
  flatGridPrice: 0.5,
  summerTimeOfUseGridPrice: 0.3,
  feedInPrice: 0.1,
  taxReduction: 0.6,
};

const MONTH = {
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

describe('the overview', () => {
  let app: INestApplication;
  let agent: ReturnType<typeof request.agent>;

  beforeEach(async () => {
    app = await createApp({
      config: testConfig,
      database: { inMemory: true },
      now: () => new Date('2026-03-15T12:00:00Z'),
    });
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

  it('needs a session', async () => {
    await request(app.getHttpServer()).get('/api/overview').expect(401);
  });

  it('adds up the registered months, the investments and the adjustments', async () => {
    await agent.post('/api/yearly-prices').send(PRICES).expect(201);
    await agent.post('/api/months').send(MONTH).expect(201);
    await agent
      .post('/api/investments')
      .send({ date: '2024-12-01', description: 'Made up', amount: 4000 })
      .expect(201);
    await agent
      .post('/api/adjustments')
      .send({ date: '2025-01-20', description: 'Made up', amount: 280 })
      .expect(201);

    const overview = (await agent.get('/api/overview').expect(200)).body as OverviewResponse;

    expect(overview).toMatchObject({ investment: 4000, registeredMonths: 1 });
    expect(overview.gain.total).toBeCloseTo(1000);
    expect(overview.paidBack).toBeCloseTo(0.25);
    expect(overview.accumulated.map(({ month }) => month)).toEqual(['2024-12', '2025-01']);
  });
});
