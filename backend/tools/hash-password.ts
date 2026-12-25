// Makes the value for SOLARCALC_PASSWORD_HASH: `pnpm hash-password` (from the repository root).
// Reads the password from standard input without echoing it, so it stays out of shell history.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { hashPassword } from '../src/auth/password-hash.ts';

// readline echoes what is typed, and redraws the whole line on editing keys, so everything it
// writes is thrown away and the prompt is written here instead.
const muted = new Writable({ write: (_chunk, _encoding, done) => done() });
const rl = createInterface({ input: process.stdin, output: muted, terminal: true });

process.stderr.write('Password: ');
rl.question('', (password) => {
  rl.close();
  process.stderr.write('\n');
  if (password === '') {
    console.error('The password must not be empty.');
    process.exit(1);
  }
  console.log(hashPassword(password));
});
