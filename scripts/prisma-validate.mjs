import { spawn } from 'node:child_process';

const env = {
  ...process.env,
  DATABASE_URL:
    process.env.DATABASE_URL ?? 'postgresql://user:pass@localhost:5432/ppt_pro'
};

const child = spawn('npx', ['prisma', 'validate'], {
  env,
  shell: process.platform === 'win32',
  stdio: 'inherit'
});

child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
