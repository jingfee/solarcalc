import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/app';
import type { AppDatabase } from '../src/db/database';
import { DATABASE } from '../src/db/database.module';
import { TEST_PASSWORD, testConfig } from './support';

const COOKIE = '__Host-solarcalc-session';
const DAY_MS = 24 * 3600 * 1000;

describe('login', () => {
  let app: INestApplication;
  let now: Date;

  beforeEach(async () => {
    now = new Date('2026-11-15T10:00:00Z');
    app = await createApp({ config: testConfig, database: { inMemory: true }, now: () => now });
    await app.init();
  });

  afterEach(() => app.close());

  const server = () => app.getHttpServer();
  const login = (username = 'owner', password = TEST_PASSWORD) =>
    request(server()).post('/api/auth/login').send({ username, password });
  const me = (cookie: string) => request(server()).get('/api/auth/me').set('Cookie', cookie);
  const setCookies = (response: request.Response): string[] => {
    const header: string | string[] | undefined = response.headers['set-cookie'];
    return header === undefined ? [] : [header].flat();
  };
  const sessionCookie = (response: request.Response): string => {
    const header = setCookies(response).find((cookie) => cookie.startsWith(`${COOKIE}=`));
    if (header === undefined) throw new Error('no session cookie was set');
    return header;
  };
  const signIn = async () => sessionCookie(await login().expect(204)).split(';')[0];

  describe('a protected route', () => {
    it('is refused without a session', async () => {
      await request(server()).get('/api/auth/me').expect(401);
    });

    it('is refused with a made-up session', async () => {
      await me(`${COOKIE}=forged`).expect(401);
    });

    it('answers with a session', async () => {
      const response = await me(await signIn()).expect(200);

      expect(response.body).toEqual({ username: 'owner' });
    });

    it('does not include the health check', async () => {
      await request(server()).get('/api/health').expect(200);
    });
  });

  describe('logging in', () => {
    it('sets an HttpOnly, Secure, SameSite=Strict, __Host- cookie for 400 days', async () => {
      const cookie = sessionCookie(await login().expect(204));

      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/Secure/i);
      expect(cookie).toMatch(/SameSite=Strict/i);
      expect(cookie).toMatch(/Path=\//i);
      expect(cookie).not.toMatch(/Domain=/i);
      expect(cookie).toContain('Max-Age=34560000');
    });

    it.each([
      ['wrong password', 'owner', 'nope'],
      ['wrong username', 'someone', TEST_PASSWORD],
      ['empty password', 'owner', ''],
    ])('refuses a %s and sets no cookie', async (_name, username, password) => {
      const response = await login(username, password).expect(401);

      expect(setCookies(response)).toEqual([]);
    });

    it('refuses a body that is not credentials', async () => {
      await request(server()).post('/api/auth/login').send({ username: 1 }).expect(401);
      await request(server()).post('/api/auth/login').expect(401);
    });

    it('lets the session end after 400 days', async () => {
      const cookie = await signIn();

      now = new Date(now.getTime() + 400 * DAY_MS - 60_000);
      await me(cookie).expect(200);
      now = new Date(now.getTime() + 120_000);
      await me(cookie).expect(401);
    });

    it('stores only a hash of the session id', async () => {
      const id = (await signIn()).slice(COOKIE.length + 1);

      const stored = app.get<AppDatabase>(DATABASE).$client.prepare('select * from sessions').all();

      expect(stored).toHaveLength(1);
      expect(JSON.stringify(stored)).not.toContain(id);
    });
  });

  describe('logging out', () => {
    const logout = (cookie: string) =>
      request(server()).post('/api/auth/logout').set('Cookie', cookie).expect(204);
    const cleared = /Expires=Thu, 01 Jan 1970/i;

    it('ends the session on the server and clears the cookie', async () => {
      const cookie = await signIn();

      expect(sessionCookie(await logout(cookie))).toMatch(cleared);
      await me(cookie).expect(401);
    });

    it('clears a stale cookie even when the session is already gone', async () => {
      expect(sessionCookie(await logout(`${COOKIE}=stale`))).toMatch(cleared);
    });

    it('leaves other sessions alone', async () => {
      const first = await signIn();
      const second = await signIn();

      await logout(first);

      await me(second).expect(200);
    });
  });

  describe('repeated failures', () => {
    const fail = async (times: number) => {
      for (let attempt = 0; attempt < times; attempt++) await login('owner', 'wrong').expect(401);
    };

    it('answers 429 after 5 wrong attempts, even with the right password', async () => {
      await fail(5);

      const blocked = await login().expect(429);
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
      expect(setCookies(blocked)).toEqual([]);
    });

    it('lets the owner in again once the failures are 15 minutes old', async () => {
      await fail(5);
      now = new Date(now.getTime() + 15 * 60 * 1000 - 1000);
      await login().expect(429);

      now = new Date(now.getTime() + 2000);

      await login().expect(204);
    });

    it('counts attempts made at the same time, so a burst cannot beat the limit', async () => {
      const burst = await Promise.all(Array.from({ length: 12 }, () => login('owner', 'wrong')));

      expect(burst.filter((response) => response.status === 401)).toHaveLength(5);
      expect(burst.filter((response) => response.status === 429)).toHaveLength(7);
    });

    it('does not count successful logins', async () => {
      for (let attempt = 0; attempt < 8; attempt++) await login().expect(204);
    });
  });
});
