import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigError, loadConfig } from '../src/config/config';

describe('loadConfig', () => {
  let dir: string;
  let validEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'solarcalc-config-'));
    validEnv = { DATA_DIR: join(dir, 'data'), TIMEZONE: 'Europe/Stockholm' };
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('accepts a complete configuration', () => {
    expect(loadConfig(validEnv)).toEqual({
      dataDir: join(dir, 'data'),
      timezone: 'Europe/Stockholm',
      port: 3000,
    });
  });

  it('reads TIMEZONE and PORT', () => {
    const config = loadConfig({ ...validEnv, TIMEZONE: 'America/New_York', PORT: '8080' });

    expect([config.timezone, config.port]).toEqual(['America/New_York', 8080]);
  });

  it.each(['DATA_DIR', 'TIMEZONE'])('names %s when it is missing', (name) => {
    delete validEnv[name];

    expect(() => loadConfig(validEnv)).toThrow(new RegExp(`${name} is required`));
  });

  it('rejects a blank data directory', () => {
    expect(() => loadConfig({ ...validEnv, DATA_DIR: '  ' })).toThrow(/DATA_DIR must not be empty/);
  });

  it('rejects an unknown time zone', () => {
    expect(() => loadConfig({ ...validEnv, TIMEZONE: 'Mars/Olympus' })).toThrow(
      /TIMEZONE must be an IANA time zone/,
    );
  });

  it('rejects a UTC offset, which would ignore daylight saving', () => {
    expect(() => loadConfig({ ...validEnv, TIMEZONE: '+01:00' })).toThrow(
      /TIMEZONE must be an IANA time zone/,
    );
  });

  it.each(['abc', '0', '65536', '80.5'])('rejects PORT %j', (port) => {
    expect(() => loadConfig({ ...validEnv, PORT: port })).toThrow(/PORT/);
  });

  it('rejects a data directory that cannot be created', () => {
    writeFileSync(join(dir, 'file'), '');

    expect(() => loadConfig({ ...validEnv, DATA_DIR: join(dir, 'file', 'data') })).toThrow(
      /DATA_DIR cannot be created or written to/,
    );
  });

  it('reports every problem at once', () => {
    const load = () => loadConfig({ ...validEnv, PORT: 'nope', TIMEZONE: 'nope' });

    expect(load).toThrow(ConfigError);
    expect(load).toThrow(/TIMEZONE[\s\S]*PORT/);
  });
});
