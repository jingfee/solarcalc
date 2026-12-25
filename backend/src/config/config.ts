import { accessSync, constants, mkdirSync } from 'node:fs';
import { z } from 'zod';
import { isPasswordHash } from '../auth/password-hash';

export interface AppConfig {
  /** Directory holding the SQLite database. */
  dataDir: string;
  /** The owner's IANA time zone, e.g. `Europe/Stockholm`. */
  timezone: string;
  /** The port the backend listens on. */
  port: number;
  /** The owner's username; there is no registration. */
  username: string;
  /** scrypt hash of the owner's password, made with `pnpm hash-password`; never the password itself. */
  passwordHash: string;
}

export class ConfigError extends Error {
  constructor(problems: string[]) {
    super(`Invalid configuration:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);
    this.name = 'ConfigError';
  }
}

const required = (name: string) =>
  z
    .string({ error: `${name} is required` })
    .trim()
    .min(1, `${name} must not be empty`);

const schema = z.object({
  DATA_DIR: required('DATA_DIR'),
  SOLARCALC_USERNAME: required('SOLARCALC_USERNAME'),
  SOLARCALC_PASSWORD_HASH: required('SOLARCALC_PASSWORD_HASH').refine(isPasswordHash, {
    error: 'SOLARCALC_PASSWORD_HASH is not a hash made by `pnpm hash-password`',
  }),
  TIMEZONE: required('TIMEZONE').refine(isTimeZone, {
    error: 'TIMEZONE must be an IANA time zone such as Europe/Stockholm',
  }),
  PORT: z
    .string()
    .trim()
    .regex(/^\d*$/, { error: 'PORT must be a port number' })
    .optional()
    .transform((value) => Number(value || 3000))
    .pipe(z.number().min(1, 'PORT must be a port number').max(65535, 'PORT must be a port number')),
});

function isTimeZone(value: string): boolean {
  // Intl also takes UTC offsets such as `+01:00`, which would ignore daylight saving.
  if (/^[+-]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('sv-SE', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Reads and validates the configuration, throwing a {@link ConfigError} that lists every problem. */
export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError(parsed.error.issues.map((issue) => issue.message));
  }
  const {
    DATA_DIR: dataDir,
    TIMEZONE: timezone,
    PORT: port,
    SOLARCALC_USERNAME: username,
    SOLARCALC_PASSWORD_HASH: passwordHash,
  } = parsed.data;

  try {
    mkdirSync(dataDir, { recursive: true });
    accessSync(dataDir, constants.W_OK);
  } catch {
    throw new ConfigError([`DATA_DIR cannot be created or written to: ${dataDir}`]);
  }

  return { dataDir, timezone, port, username, passwordHash };
}
