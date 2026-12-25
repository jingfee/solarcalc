import type { AppConfig } from '../src/config/config';
import { hashPassword } from '../src/auth/password-hash';

export const TEST_PASSWORD = 'correct horse battery staple';

export const testConfig: AppConfig = {
  dataDir: '/not/used/in/tests',
  timezone: 'Europe/Stockholm',
  port: 3000,
  username: 'owner',
  passwordHash: hashPassword(TEST_PASSWORD),
};
