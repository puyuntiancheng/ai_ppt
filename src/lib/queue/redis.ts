import type { QueueOptions } from 'bullmq';

export const DEFAULT_JOB_QUEUE_NAME = 'ai-ppt-jobs';

export type RedisConnectionOptions = NonNullable<QueueOptions['connection']>;

export function parseRedisUrl(redisUrl: string): RedisConnectionOptions {
  const url = new URL(redisUrl);

  if (url.protocol !== 'redis:' && url.protocol !== 'rediss:') {
    throw new Error(`Unsupported Redis URL protocol: ${url.protocol}`);
  }

  const dbText = url.pathname.replace('/', '');
  const db = dbText ? Number(dbText) : undefined;

  if (db !== undefined && !Number.isInteger(db)) {
    throw new Error(`Invalid Redis database index: ${dbText}`);
  }

  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : 6379,
    username: decodeURIComponent(url.username || ''),
    password: url.password ? decodeURIComponent(url.password) : undefined,
    db,
    tls: url.protocol === 'rediss:' ? {} : undefined,
    maxRetriesPerRequest: null
  };
}
