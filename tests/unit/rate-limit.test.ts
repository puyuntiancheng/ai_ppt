import { beforeEach, describe, expect, it } from 'vitest';
import {
  consumeRateLimit,
  rateLimitHeaders,
  resetRateLimitBucketsForTest
} from '@/lib/api/rate-limit';

describe('API rate limit helper', () => {
  beforeEach(() => {
    resetRateLimitBucketsForTest();
  });

  it('allows requests until the configured limit is reached', () => {
    const rule = { limit: 2, windowMs: 1000 };

    expect(consumeRateLimit('user:1:ai', rule, 1000).allowed).toBe(true);
    expect(consumeRateLimit('user:1:ai', rule, 1100).allowed).toBe(true);

    const blocked = consumeRateLimit('user:1:ai', rule, 1200);

    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(1);
  });

  it('resets the bucket after the time window expires', () => {
    const rule = { limit: 1, windowMs: 1000 };

    expect(consumeRateLimit('user:1:upload', rule, 1000).allowed).toBe(true);
    expect(consumeRateLimit('user:1:upload', rule, 1500).allowed).toBe(false);
    expect(consumeRateLimit('user:1:upload', rule, 2000).allowed).toBe(true);
  });

  it('returns standard rate limit response headers', () => {
    const result = consumeRateLimit('user:1:export', { limit: 1, windowMs: 1000 }, 1000);
    const headers = rateLimitHeaders(result);

    expect(headers['X-RateLimit-Limit']).toBe('1');
    expect(headers['X-RateLimit-Remaining']).toBe('0');
    expect(headers['X-RateLimit-Reset']).toBe('2');
    expect(headers['Retry-After']).toBe('0');
  });
});
