import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';

const port = process.env.E2E_PORT ?? '3100';
const baseURL = `http://127.0.0.1:${port}`;
const npxCommand = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const env = {
  ...process.env,
  RUNTIME_STORE: process.env.RUNTIME_STORE ?? 'prisma',
  JOB_EXECUTION_MODE: 'inline',
  E2E_PORT: port,
  DATABASE_URL:
    process.env.DATABASE_URL ?? 'postgresql://ppt:ppt@localhost:55432/ppt_pro',
  REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:46379',
  NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET ?? 'test-secret',
  NEXTAUTH_URL: process.env.NEXTAUTH_URL ?? baseURL,
  INTERNAL_APP_URL: process.env.INTERNAL_APP_URL ?? baseURL,
  AI_PROVIDER: 'mock',
  S3_ENDPOINT: process.env.S3_ENDPOINT ?? 'http://localhost:59000',
  S3_REGION: process.env.S3_REGION ?? 'local',
  S3_BUCKET: process.env.S3_BUCKET ?? 'ai-ppt',
  S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID ?? 'minio',
  S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY ?? 'minio123',
  S3_FORCE_PATH_STYLE: process.env.S3_FORCE_PATH_STYLE ?? 'true',
  EXPORT_PREVIEW_TOKEN_SECRET:
    process.env.EXPORT_PREVIEW_TOKEN_SECRET ?? 'preview-secret'
};

const migration = spawnSync(npxCommand, ['prisma', 'migrate', 'deploy'], {
  env,
  stdio: 'inherit'
});

if (migration.status !== 0) {
  process.exit(migration.status ?? 1);
}

const server = spawn(npxCommand, ['next', 'dev', '-p', port], {
  env,
  stdio: 'inherit'
});
const worker = spawn(npxCommand, ['tsx', 'src/worker/worker.ts'], {
  env,
  stdio: 'inherit'
});

let shuttingDown = false;

try {
  await waitForServer(`${baseURL}/api/health`, 120_000);
  const result = spawnSync(npxCommand, ['playwright', 'test', ...process.argv.slice(2)], {
    env,
    stdio: 'inherit'
  });
  shutdown();
  process.exit(result.status ?? 1);
} catch (error) {
  console.error(error);
  shutdown();
  process.exit(1);
}

function shutdown() {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;

  if (process.platform === 'win32' && server.pid) {
    spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], {
      stdio: 'ignore'
    });
    if (worker.pid) {
      spawnSync('taskkill', ['/pid', String(worker.pid), '/T', '/F'], {
        stdio: 'ignore'
      });
    }
    return;
  }

  server.kill('SIGTERM');
  worker.kill('SIGTERM');
}

async function waitForServer(url, timeoutMs) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    if (await canConnect(url)) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error(`Timed out waiting for ${url}`);
}

function canConnect(url) {
  return new Promise((resolve) => {
    const request = http.get(url, (response) => {
      response.resume();
      resolve(Boolean(response.statusCode && response.statusCode < 500));
    });

    request.on('error', () => resolve(false));
    request.setTimeout(1000, () => {
      request.destroy();
      resolve(false);
    });
  });
}
