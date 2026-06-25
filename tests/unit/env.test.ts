import { describe, expect, it } from 'vitest';
import { parseEnv } from '@/lib/env';

const baseEnv = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  NEXTAUTH_SECRET: 'secret',
  NEXTAUTH_URL: 'http://localhost:3000',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_REGION: 'local',
  S3_BUCKET: 'ppt',
  S3_ACCESS_KEY_ID: 'access',
  S3_SECRET_ACCESS_KEY: 'secret',
  S3_FORCE_PATH_STYLE: 'true',
  EXPORT_PREVIEW_TOKEN_SECRET: 'preview'
};

describe('environment validation', () => {
  it('does not require AI credentials in mock mode', () => {
    const env = parseEnv({
      ...baseEnv,
      AI_PROVIDER: 'mock'
    });

    expect(env.AI_PROVIDER).toBe('mock');
    expect(env.INTERNAL_APP_URL).toBe(baseEnv.NEXTAUTH_URL);
  });

  it('allows an internal app URL override for worker callbacks', () => {
    const env = parseEnv({
      ...baseEnv,
      AI_PROVIDER: 'mock',
      INTERNAL_APP_URL: 'http://app:3000'
    });

    expect(env.INTERNAL_APP_URL).toBe('http://app:3000');
  });

  it('requires AI credentials for openai-compatible mode', () => {
    expect(() =>
      parseEnv({
        ...baseEnv,
        AI_PROVIDER: 'openai-compatible'
      })
    ).toThrow();
  });
});
