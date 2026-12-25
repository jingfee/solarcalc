import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/app';
import { TEST_PASSWORD, testConfig } from './support';

/** Made-up rows. */
const ROW = { date: '2025-04-12', description: 'Panels', amount: 1234.56 };

describe.each(['investments', 'adjustments'])('%s', (list) => {
  const url = `/api/${list}`;
  let app: INestApplication;
  let agent: ReturnType<typeof request.agent>;

  beforeEach(async () => {
    app = await createApp({ config: testConfig, database: { inMemory: true } });
    await app.init();
    agent = request.agent(app.getHttpServer());
    const login = await agent
      .post('/api/auth/login')
      .send({ username: testConfig.username, password: TEST_PASSWORD })
      .expect(204);
    agent.set('Cookie', String(login.headers['set-cookie']).split(';')[0]);
  });

  afterEach(() => app.close());

  const rows = async () => (await agent.get(url).expect(200)).body as unknown;
  const add = async (row: object) =>
    (await agent.post(url).send(row).expect(201)).body as { id: number };

  it('needs a session', async () => {
    await request(app.getHttpServer()).get(url).expect(401);
    await request(app.getHttpServer()).post(url).expect(401);
  });

  it('starts empty', async () => {
    expect(await rows()).toEqual([]);
  });

  it('lists rows newest date first, the latest added first within a date', async () => {
    const first = await add(ROW);
    const older = await add({ ...ROW, date: '2024-01-31' });
    const second = await add({ ...ROW, description: 'Cable' });

    expect(first).toEqual({ id: first.id, ...ROW });
    expect(await rows()).toEqual([second, first, older]);
  });

  it('trims the description', async () => {
    expect(await add({ ...ROW, description: '  Panels  ' })).toMatchObject(ROW);
  });

  it('edits a row', async () => {
    const { id } = await add(ROW);
    const update = { date: '2025-05-01', description: 'Battery', amount: 99 };

    const edited = await agent.put(`${url}/${id}`).send(update).expect(200);

    expect(edited.body).toEqual({ id, ...update });
    expect(await rows()).toEqual([{ id, ...update }]);
  });

  it('deletes a row', async () => {
    const kept = await add(ROW);
    const { id } = await add(ROW);

    await agent.delete(`${url}/${id}`).expect(204);

    expect(await rows()).toEqual([kept]);
  });

  it.each([999, 'abc'])('has nothing to edit or delete for the id %s', async (id) => {
    await agent.put(`${url}/${id}`).send(ROW).expect(404);
    await agent.delete(`${url}/${id}`).expect(404);
  });

  describe('validation', () => {
    it.each([
      ['date', undefined],
      ['date', '2025-4-12'],
      ['date', '2025-02-29'],
      ['date', '1999-12-31'],
      ['date', '2101-01-01'],
      ['description', undefined],
      ['description', '   '],
      ['description', 'x'.repeat(201)],
      ['amount', undefined],
      ['amount', null],
      ['amount', '100'],
      ['amount', 0],
      ['amount', 1.234],
    ])('refuses the %s %j when adding and editing', async (field, value) => {
      const added = await add(ROW);
      const bad = { ...ROW, [field]: value };

      const response = await agent.post(url).send(bad).expect(400);
      await agent.put(`${url}/${added.id}`).send(bad).expect(400);

      expect(JSON.stringify(response.body)).toContain(field);
      expect(await rows()).toEqual([added]);
    });

    it('refuses a request without a body', async () => {
      await agent.post(url).expect(400);
    });

    const negative = { ...ROW, amount: -500.5 };
    if (list === 'investments') {
      it('refuses a negative amount', async () => {
        await agent.post(url).send(negative).expect(400);
      });
    } else {
      it('accepts a negative amount', async () => {
        expect(await add(negative)).toMatchObject(negative);
      });
    }
  });
});
