import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { verifyPassword } from '../src/auth/password-hash';

/** Runs `pnpm hash-password`'s script with these keystrokes, returning everything it shows. */
function type(keys: string) {
  const tool = join(__dirname, '../tools/hash-password.ts');
  return spawnSync(process.execPath, [tool], { input: keys, encoding: 'utf8' });
}

describe('hash-password', () => {
  it('prints only the hash of what was typed', async () => {
    const { stdout, stderr } = type('secretpw\r');

    expect(stderr).not.toContain('secretpw');
    expect(await verifyPassword('secretpw', stdout.trim())).toBe(true);
  });

  // Line editing makes readline redraw the whole line, prompt and typed text together.
  it.each([
    ['moving left and deleting', 'secretpw\x1b[D\x7f\r'],
    ['clearing the screen', 'secretpw\x0c\r'],
    ['inserting in the middle', 'secretpw\x1b[Dx\r'],
  ])('does not echo the password after %s', (_name, keys) => {
    const { stderr } = type(keys);

    expect(stderr).toContain('Password: ');
    expect(stderr).not.toContain('secret');
  });
});
