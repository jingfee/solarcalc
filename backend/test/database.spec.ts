import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DATABASE_FILE_NAME, openDatabase } from '../src/db/database';

describe('openDatabase', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'solarcalc-db-'));
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const tables = (db: ReturnType<typeof openDatabase>['db']) =>
    db.$client.prepare("select name from sqlite_master where type = 'table'").pluck().all();

  it('creates the database in the data directory and runs migrations', () => {
    const dataDir = join(dir, 'nested', 'data');

    const { db, close } = openDatabase({ dataDir });

    expect(existsSync(join(dataDir, DATABASE_FILE_NAME))).toBe(true);
    expect(tables(db)).toContain('__drizzle_migrations');
    close();
  });

  it('tolerates already-applied migrations on restart', () => {
    openDatabase({ dataDir: dir }).close();

    const { close } = openDatabase({ dataDir: dir });

    close();
  });
});
