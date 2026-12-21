const fs = require('fs');
const readline = require('readline');
const { ENV_PATH, hashPassword } = require('./auth');

function writePasswordToEnv(password) {
  if (!password || password.length < 6) {
    console.error('Password must be at least 6 characters.');
    process.exit(1);
  }

  const hash = hashPassword(password);
  let lines = [];
  if (fs.existsSync(ENV_PATH)) {
    lines = fs
      .readFileSync(ENV_PATH, 'utf8')
      .split(/\r?\n/)
      .filter((l) => !l.startsWith('OWNER_PASSWORD=') && !l.startsWith('OWNER_PASSWORD_HASH='));
  } else {
    lines = ['PORT=3001', 'MAX_FILE_SIZE_MB=500'];
  }

  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  lines.push(`OWNER_PASSWORD_HASH=${hash}`);
  fs.writeFileSync(ENV_PATH, lines.join('\n') + '\n', 'utf8');
  console.log('Owner password hash saved to .env');
}

const argPassword = process.argv[2];
if (argPassword) {
  writePasswordToEnv(argPassword);
} else {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question('Enter new owner password (min 6 chars): ', (answer) => {
    rl.close();
    writePasswordToEnv(answer.trim());
  });
}
