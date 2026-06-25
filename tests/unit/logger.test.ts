import { describe, expect, it } from 'vitest';
import { createLogEntry } from '@/lib/observability/logger';

describe('structured logger', () => {
  it('creates JSON-safe structured entries', () => {
    const entry = createLogEntry('info', 'worker_listening', {
      queueName: 'ai-ppt-ai',
      concurrency: 2
    });

    expect(entry.level).toBe('info');
    expect(entry.event).toBe('worker_listening');
    expect(entry.queueName).toBe('ai-ppt-ai');
    expect(JSON.stringify(entry)).toContain('worker_listening');
  });

  it('redacts secret-like fields recursively', () => {
    const entry = createLogEntry('error', 'provider_failed', {
      AI_API_KEY: 'secret',
      nested: {
        password: 'hidden',
        safe: 'visible'
      }
    });

    expect(entry.AI_API_KEY).toBe('[REDACTED]');
    expect(entry.nested).toEqual({
      password: '[REDACTED]',
      safe: 'visible'
    });
  });
});
