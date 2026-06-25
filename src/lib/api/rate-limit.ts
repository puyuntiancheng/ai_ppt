export type RateLimitRule = {
  limit: number;
  windowMs: number;
};

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
};

const buckets = new Map<string, { count: number; resetAt: number }>();

export const RATE_LIMITS = {
  aiGeneration: { limit: 10, windowMs: 60_000 },
  export: { limit: 20, windowMs: 60_000 },
  upload: { limit: 30, windowMs: 60_000 }
} satisfies Record<string, RateLimitRule>;

export function consumeRateLimit(
  key: string,
  rule: RateLimitRule,
  now = Date.now()
): RateLimitResult {
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    const resetAt = now + rule.windowMs;
    buckets.set(key, { count: 1, resetAt });

    return {
      allowed: true,
      limit: rule.limit,
      remaining: Math.max(rule.limit - 1, 0),
      resetAt,
      retryAfterSeconds: 0
    };
  }

  if (bucket.count >= rule.limit) {
    return {
      allowed: false,
      limit: rule.limit,
      remaining: 0,
      resetAt: bucket.resetAt,
      retryAfterSeconds: Math.max(Math.ceil((bucket.resetAt - now) / 1000), 1)
    };
  }

  bucket.count += 1;

  return {
    allowed: true,
    limit: rule.limit,
    remaining: Math.max(rule.limit - bucket.count, 0),
    resetAt: bucket.resetAt,
    retryAfterSeconds: 0
  };
}

export function rateLimitHeaders(result: RateLimitResult) {
  return {
    'Retry-After': String(result.retryAfterSeconds),
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(Math.ceil(result.resetAt / 1000))
  };
}

export function resetRateLimitBucketsForTest() {
  buckets.clear();
}
