import type { JobsOptions } from 'bullmq';
import type { JobType } from '@/lib/jobs/types';

export type QueueGroup = 'document' | 'ai' | 'export';

export type JobQueueRule = {
  queue: QueueGroup;
  queueName: string;
  attempts: number;
  timeoutMs: number;
  concurrency: number;
  backoffDelayMs: number;
};

export const JOB_QUEUE_RULES: Record<JobType, JobQueueRule> = {
  PARSE_DOCUMENT: {
    queue: 'document',
    queueName: 'ai-ppt-document',
    attempts: 2,
    timeoutMs: 60_000,
    concurrency: 3,
    backoffDelayMs: 1_000
  },
  IMPORT_PPTX: {
    queue: 'document',
    queueName: 'ai-ppt-document',
    attempts: 1,
    timeoutMs: 120_000,
    concurrency: 2,
    backoffDelayMs: 1_000
  },
  GENERATE_OUTLINE: {
    queue: 'ai',
    queueName: 'ai-ppt-ai',
    attempts: 2,
    timeoutMs: 120_000,
    concurrency: 2,
    backoffDelayMs: 2_000
  },
  GENERATE_DECK: {
    queue: 'ai',
    queueName: 'ai-ppt-ai',
    attempts: 2,
    timeoutMs: 180_000,
    concurrency: 2,
    backoffDelayMs: 2_000
  },
  GENERATE_SLIDE: {
    queue: 'ai',
    queueName: 'ai-ppt-ai',
    attempts: 2,
    timeoutMs: 120_000,
    concurrency: 2,
    backoffDelayMs: 2_000
  },
  EXPORT_PPTX: {
    queue: 'export',
    queueName: 'ai-ppt-export',
    attempts: 1,
    timeoutMs: 120_000,
    concurrency: 2,
    backoffDelayMs: 1_000
  },
  EXPORT_PDF: {
    queue: 'export',
    queueName: 'ai-ppt-export',
    attempts: 1,
    timeoutMs: 180_000,
    concurrency: 1,
    backoffDelayMs: 1_000
  }
};

export function getJobQueueRule(type: JobType | string): JobQueueRule {
  return JOB_QUEUE_RULES[type as JobType] ?? JOB_QUEUE_RULES.GENERATE_DECK;
}

export function getJobQueueOptions(type: JobType | string): JobsOptions {
  const rule = getJobQueueRule(type);

  return {
    attempts: rule.attempts,
    backoff: {
      type: 'exponential',
      delay: rule.backoffDelayMs
    },
    removeOnComplete: {
      age: 24 * 60 * 60,
      count: 1000
    },
    removeOnFail: {
      age: 7 * 24 * 60 * 60
    }
  };
}

export function getQueueWorkerRules() {
  const byQueue = new Map<QueueGroup, JobQueueRule>();

  for (const rule of Object.values(JOB_QUEUE_RULES)) {
    const existing = byQueue.get(rule.queue);
    byQueue.set(rule.queue, {
      ...rule,
      attempts: existing ? Math.max(existing.attempts, rule.attempts) : rule.attempts,
      timeoutMs: existing
        ? Math.max(existing.timeoutMs, rule.timeoutMs)
        : rule.timeoutMs,
      concurrency: existing
        ? Math.min(existing.concurrency, rule.concurrency)
        : rule.concurrency
    });
  }

  return Array.from(byQueue.values());
}

export function getWorkerConcurrency(rule: JobQueueRule) {
  const override = process.env[`WORKER_CONCURRENCY_${rule.queue.toUpperCase()}`];
  const globalOverride = process.env.WORKER_CONCURRENCY;
  const value = override ?? globalOverride;

  if (!value) {
    return rule.concurrency;
  }

  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : rule.concurrency;
}

export async function withJobTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      })
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}
