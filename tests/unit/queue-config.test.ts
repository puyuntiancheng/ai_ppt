import { describe, expect, it, vi } from 'vitest';
import {
  getJobQueueOptions,
  getJobQueueRule,
  getQueueWorkerRules,
  getWorkerConcurrency,
  JOB_QUEUE_RULES,
  withJobTimeout
} from '@/lib/queue/job-config';

describe('job queue configuration', () => {
  it('matches the MVP queue rules by job type', () => {
    expect(JOB_QUEUE_RULES.PARSE_DOCUMENT).toMatchObject({
      queue: 'document',
      queueName: 'ai-ppt-document',
      attempts: 2,
      timeoutMs: 60_000,
      concurrency: 3
    });
    expect(JOB_QUEUE_RULES.IMPORT_PPTX).toMatchObject({
      queue: 'document',
      queueName: 'ai-ppt-document',
      attempts: 1,
      timeoutMs: 120_000,
      concurrency: 2
    });
    expect(JOB_QUEUE_RULES.GENERATE_OUTLINE).toMatchObject({
      queue: 'ai',
      queueName: 'ai-ppt-ai',
      attempts: 2,
      timeoutMs: 120_000,
      concurrency: 2
    });
    expect(JOB_QUEUE_RULES.GENERATE_DECK).toMatchObject({
      queue: 'ai',
      queueName: 'ai-ppt-ai',
      attempts: 2,
      timeoutMs: 180_000,
      concurrency: 2
    });
    expect(JOB_QUEUE_RULES.EXPORT_PPTX).toMatchObject({
      queue: 'export',
      queueName: 'ai-ppt-export',
      attempts: 1,
      timeoutMs: 120_000,
      concurrency: 2
    });
    expect(JOB_QUEUE_RULES.EXPORT_PDF).toMatchObject({
      queue: 'export',
      queueName: 'ai-ppt-export',
      attempts: 1,
      timeoutMs: 180_000,
      concurrency: 1
    });
  });

  it('builds BullMQ options from the job rule', () => {
    expect(getJobQueueOptions('EXPORT_PDF')).toMatchObject({
      attempts: 1,
      backoff: {
        type: 'exponential',
        delay: 1_000
      },
      removeOnComplete: {
        age: 86_400,
        count: 1000
      }
    });
    expect(getJobQueueOptions('GENERATE_DECK')).toMatchObject({
      attempts: 2,
      backoff: {
        type: 'exponential',
        delay: 2_000
      }
    });
  });

  it('deduplicates worker queues and uses the strictest concurrency per queue', () => {
    expect(getQueueWorkerRules()).toEqual([
      {
        ...getJobQueueRule('IMPORT_PPTX'),
        attempts: 2
      },
      {
        ...getJobQueueRule('GENERATE_OUTLINE'),
        timeoutMs: 180_000
      },
      {
        ...getJobQueueRule('EXPORT_PPTX'),
        timeoutMs: 180_000,
        concurrency: 1
      }
    ]);
  });

  it('allows scoped worker concurrency overrides', () => {
    vi.stubEnv('WORKER_CONCURRENCY_EXPORT', '4');
    vi.stubEnv('WORKER_CONCURRENCY', '8');

    expect(getWorkerConcurrency(getJobQueueRule('EXPORT_PDF'))).toBe(4);
    expect(getWorkerConcurrency(getJobQueueRule('GENERATE_DECK'))).toBe(8);

    vi.unstubAllEnvs();
  });

  it('rejects jobs that exceed the configured timeout', async () => {
    await expect(
      withJobTimeout(new Promise(() => undefined), 1, 'job_1')
    ).rejects.toThrow('job_1 timed out after 1ms');
  });
});
