import { Logger, type INestApplication } from '@nestjs/common';
import Database from 'better-sqlite3';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app';
import { DATABASE, type DatabaseLocation } from '../src/db/database.module';
import type { AppDatabase } from '../src/db/database';
import { investments } from '../src/db/schema';
import { testConfig } from './support';

/** From 00:30 UTC on 1 July (02:30 in Stockholm, which is UTC+2 then) to just past 03:00. */
const PAST_THREE = 31 * 60 * 1000;

describe('nightly database backup', () => {
  let app: INestApplication;
  let dataDir: string;
  const backupsDir = () => join(dataDir, 'backups');
  const backupFiles = () => readdirSync(backupsDir()).sort();

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    dataDir = mkdtempSync(join(tmpdir(), 'solarcalc-backup-'));
  });

  afterEach(async () => {
    await app?.close();
    vi.restoreAllMocks();
    vi.useRealTimers();
    rmSync(dataDir, { recursive: true, force: true });
  });

  /** Starts the app at the given instant, with its database and backups in a temporary directory. */
  async function startAt(now: string, database?: DatabaseLocation): Promise<void> {
    vi.setSystemTime(new Date(now));
    app = await createApp({ config: { ...testConfig, dataDir }, database });
    await app.init();
  }

  it('writes a dated copy of the database at 03:00 Stockholm time', async () => {
    await startAt('2026-07-01T00:30:00Z');
    app
      .get<AppDatabase>(DATABASE)
      .insert(investments)
      .values({ date: '2026-05-01', description: 'Solar panels', amount: 100000 })
      .run();

    expect(() => backupFiles()).toThrow(); // nothing before 03:00

    await vi.advanceTimersByTimeAsync(PAST_THREE);

    expect(backupFiles()).toEqual(['solarcalc-2026-07-01.db']);
    const copy = new Database(join(backupsDir(), 'solarcalc-2026-07-01.db'), { readonly: true });
    expect(copy.prepare('select description from investments').all()).toEqual([
      { description: 'Solar panels' },
    ]);
    copy.close();
  });

  it('keeps only the latest 7 backups, leaving other files alone', async () => {
    mkdirSync(backupsDir(), { recursive: true });
    for (let day = 20; day <= 29; day++) {
      writeFileSync(join(backupsDir(), `solarcalc-2026-06-${day}.db`), 'old');
    }
    writeFileSync(join(backupsDir(), 'before-upgrade.db'), 'kept by hand');
    await startAt('2026-07-01T00:30:00Z', { inMemory: true });

    await vi.advanceTimersByTimeAsync(PAST_THREE);

    expect(backupFiles()).toEqual([
      'before-upgrade.db',
      'solarcalc-2026-06-24.db',
      'solarcalc-2026-06-25.db',
      'solarcalc-2026-06-26.db',
      'solarcalc-2026-06-27.db',
      'solarcalc-2026-06-28.db',
      'solarcalc-2026-06-29.db',
      'solarcalc-2026-07-01.db',
    ]);
  });

  it('logs a failed backup and keeps running, trying again the next night', async () => {
    // A file where the backups directory should be makes the backup fail.
    writeFileSync(backupsDir(), 'in the way');
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    await startAt('2026-07-01T00:30:00Z');

    await vi.advanceTimersByTimeAsync(PAST_THREE);

    expect(error).toHaveBeenCalledWith(expect.stringContaining('Database backup failed'));

    rmSync(backupsDir());
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);

    expect(backupFiles()).toEqual(['solarcalc-2026-07-02.db']);
  });

  it("does not damage earlier backups, or today's, when a backup fails", async () => {
    mkdirSync(backupsDir(), { recursive: true });
    for (let day = 20; day <= 29; day++) {
      writeFileSync(join(backupsDir(), `solarcalc-2026-06-${day}.db`), 'old');
    }
    writeFileSync(join(backupsDir(), 'solarcalc-2026-07-01.db'), 'earlier today');
    const before = backupFiles();
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    await startAt('2026-07-01T00:30:00Z');
    app.get<AppDatabase>(DATABASE).$client.close(); // nothing can be read from it now

    await vi.advanceTimersByTimeAsync(PAST_THREE);

    expect(error).toHaveBeenCalledWith(expect.stringContaining('Database backup failed'));
    expect(backupFiles()).toEqual(before);
    expect(readFileSync(join(backupsDir(), 'solarcalc-2026-07-01.db'), 'utf8')).toBe(
      'earlier today',
    );
  });

  it('replaces a backup made earlier the same day', async () => {
    mkdirSync(backupsDir(), { recursive: true });
    writeFileSync(join(backupsDir(), 'solarcalc-2026-07-01.db'), 'earlier today');
    await startAt('2026-07-01T00:30:00Z');

    await vi.advanceTimersByTimeAsync(PAST_THREE);

    expect(backupFiles()).toEqual(['solarcalc-2026-07-01.db']);
    const copy = new Database(join(backupsDir(), 'solarcalc-2026-07-01.db'), { readonly: true });
    expect(copy.prepare('select * from investments').all()).toEqual([]);
    copy.close();
  });
});
