import { spawn } from 'node:child_process';

const envDefaults = {
  RUN_REAL_INFRA_TESTS: 'true',
  DATABASE_URL: 'postgresql://ppt:ppt@localhost:55432/ppt_pro',
  REDIS_URL: 'redis://localhost:56379',
  RUNTIME_STORE: 'prisma',
  JOB_EXECUTION_MODE: 'queue',
  NEXTAUTH_SECRET: 'replace-with-a-long-random-secret',
  NEXTAUTH_URL: 'http://localhost:3000',
  INTERNAL_APP_URL: 'http://localhost:3000',
  S3_ENDPOINT: 'http://localhost:59000',
  S3_REGION: 'local',
  S3_BUCKET: 'ai-ppt',
  S3_ACCESS_KEY_ID: 'minio',
  S3_SECRET_ACCESS_KEY: 'minio123',
  S3_FORCE_PATH_STYLE: 'true',
  AI_PROVIDER: 'mock',
  EXPORT_PREVIEW_TOKEN_SECRET: 'replace-with-a-long-random-secret'
};

const child = spawn(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  [
    'vitest',
    'run',
    '--config',
    'vitest.integration.config.ts',
    'tests/integration/job-queue-infra.test.ts',
    'tests/integration/s3-storage-infra.test.ts'
  ],
  {
    env: {
      ...envDefaults,
      ...process.env,
      RUN_REAL_INFRA_TESTS: 'true',
      AI_PROVIDER: 'mock'
    },
    shell: false,
    stdio: 'inherit'
  }
);

child.on('exit', (code, signal) => {
  if (signal) {
    console.error(`Infrastructure test stopped by ${signal}`);
    process.exit(1);
  }

  process.exit(code ?? 1);
});
