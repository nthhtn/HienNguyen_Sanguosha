// Prints the value for ADMIN_PASSWORD_HASH: `npm run admin:hash`, then type the password.
// The password is read from the terminal without echo, so it never lands in shell history.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { hashPassword } from '../projects/server/src/auth/password';

async function main(): Promise<void> {
  let muted = false;
  const out = new Writable({
    write(chunk, _encoding, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output: out, terminal: true });
  const password = await new Promise<string>((resolve) => {
    rl.question('Admin password: ', resolve);
    muted = true;
  });
  rl.close();
  process.stdout.write('\n');
  if (password === '') {
    console.error('The password is empty.');
    process.exit(1);
  }
  console.log(await hashPassword(password));
}

void main();
