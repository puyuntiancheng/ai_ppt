import { spawn } from 'node:child_process';

const requiredAiKeys = ['AI_PROVIDER', 'AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL'];
const missingKeys = requiredAiKeys.filter((key) => !process.env[key]);

if (missingKeys.length > 0 || process.env.AI_PROVIDER !== 'openai-compatible') {
  console.error('Real AI smoke test requires an OpenAI-compatible provider configuration.');

  if (missingKeys.length > 0) {
    console.error(`Missing environment variable(s): ${missingKeys.join(', ')}`);
  }

  if (process.env.AI_PROVIDER && process.env.AI_PROVIDER !== 'openai-compatible') {
    console.error(`AI_PROVIDER must be "openai-compatible"; received "${process.env.AI_PROVIDER}".`);
  }

  console.error(
    'PowerShell example: $env:AI_PROVIDER="openai-compatible"; $env:AI_BASE_URL="https://..."; $env:AI_API_KEY="..."; $env:AI_MODEL="..."; npm run test:ai-smoke'
  );
  process.exit(1);
}

const child = spawn(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  [
    'vitest',
    'run',
    '--config',
    'vitest.integration.config.ts',
    'tests/integration/real-ai-smoke.test.ts'
  ],
  {
    env: {
      DATABASE_URL:
        process.env.DATABASE_URL ?? 'postgresql://ppt:ppt@localhost:55432/ppt_pro',
      REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:56379',
      RUNTIME_STORE: process.env.RUNTIME_STORE ?? 'memory',
      JOB_EXECUTION_MODE: process.env.JOB_EXECUTION_MODE ?? 'inline',
      NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET ?? 'ai-smoke-secret',
      NEXTAUTH_URL: process.env.NEXTAUTH_URL ?? 'http://localhost:3000',
      INTERNAL_APP_URL: process.env.INTERNAL_APP_URL ?? 'http://localhost:3000',
      S3_ENDPOINT: process.env.S3_ENDPOINT ?? 'http://localhost:59000',
      S3_REGION: process.env.S3_REGION ?? 'local',
      S3_BUCKET: process.env.S3_BUCKET ?? 'ai-ppt',
      S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID ?? 'minio',
      S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY ?? 'minio123',
      S3_FORCE_PATH_STYLE: process.env.S3_FORCE_PATH_STYLE ?? 'true',
      EXPORT_PREVIEW_TOKEN_SECRET:
        process.env.EXPORT_PREVIEW_TOKEN_SECRET ?? 'ai-smoke-preview-secret',
      ...process.env,
      RUN_REAL_AI_SMOKE: 'true'
    },
    shell: false,
    stdio: 'inherit'
  }
);

child.on('exit', (code, signal) => {
  if (signal) {
    console.error(`AI smoke test stopped by ${signal}`);
    process.exit(1);
  }

  process.exit(code ?? 1);
});
