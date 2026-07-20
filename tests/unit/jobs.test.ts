import { describe, expect, it, vi } from 'vitest';
import {
  ActiveJobLimitError,
  assertActiveJobLimit,
  getActiveJobLimit
} from '@/lib/jobs/concurrency';
import { canTransitionJobStatus, completeJob, startJob } from '@/lib/jobs/state';
import { createQueuedJob, type JobQueue, type JobRepository } from '@/lib/jobs/service';

describe('job state machine', () => {
  it('allows the MVP job lifecycle', () => {
    expect(canTransitionJobStatus('PENDING', 'RUNNING')).toBe(true);
    expect(canTransitionJobStatus('RUNNING', 'SUCCEEDED')).toBe(true);
    expect(canTransitionJobStatus('SUCCEEDED', 'RUNNING')).toBe(false);
  });

  it('starts and completes a job', () => {
    const running = startJob({
      id: 'job_1',
      type: 'GENERATE_OUTLINE',
      status: 'PENDING',
      progress: 0,
      attempts: 0
    });

    expect(running.status).toBe('RUNNING');
    expect(running.attempts).toBe(1);
    expect(completeJob(running).progress).toBe(100);
  });
});

describe('active job concurrency limits', () => {
  it('limits active AI jobs per user to two', () => {
    const limit = getActiveJobLimit('GENERATE_OUTLINE');

    expect(limit).toMatchObject({
      code: 'AI_CONCURRENCY_LIMIT',
      jobTypes: ['GENERATE_OUTLINE', 'GENERATE_DECK', 'GENERATE_SLIDE'],
      limit: 2
    });
    expect(() => assertActiveJobLimit('GENERATE_DECK', 1)).not.toThrow();
    expect(() => assertActiveJobLimit('GENERATE_DECK', 2)).toThrow(
      ActiveJobLimitError
    );
  });

  it('limits active PDF exports but not PPTX exports', () => {
    expect(getActiveJobLimit('EXPORT_PDF')).toMatchObject({
      code: 'PDF_EXPORT_CONCURRENCY_LIMIT',
      jobTypes: ['EXPORT_PDF'],
      limit: 1
    });
    expect(() => assertActiveJobLimit('EXPORT_PDF', 1)).toThrow(
      ActiveJobLimitError
    );
    expect(getActiveJobLimit('EXPORT_PPTX')).toBeNull();
    expect(() => assertActiveJobLimit('EXPORT_PPTX', 100)).not.toThrow();
  });
});

describe('job enqueue service', () => {
  it('reuses an existing job for the same idempotency key', async () => {
    const repository: JobRepository = {
      findByIdempotencyKey: vi.fn().mockResolvedValue({ id: 'job_existing' }),
      create: vi.fn(),
      markFailed: vi.fn()
    };
    const queue: JobQueue = {
      enqueue: vi.fn()
    };

    const result = await createQueuedJob(
      {
        userId: 'user_1',
        type: 'GENERATE_OUTLINE',
        idempotencyKey: 'same-key',
        inputJson: {}
      },
      repository,
      queue
    );

    expect(result).toEqual({ id: 'job_existing', reused: true });
    expect(repository.create).not.toHaveBeenCalled();
    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it('marks the job failed when queue enqueue fails', async () => {
    const repository: JobRepository = {
      findByIdempotencyKey: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'job_1' }),
      markFailed: vi.fn()
    };
    const queue: JobQueue = {
      enqueue: vi.fn().mockRejectedValue(new Error('Redis down'))
    };

    await expect(
      createQueuedJob(
        {
          userId: 'user_1',
          type: 'GENERATE_OUTLINE',
          idempotencyKey: 'new-key',
          inputJson: {}
        },
        repository,
        queue
      )
    ).rejects.toThrow('Redis down');

    expect(repository.markFailed).toHaveBeenCalledWith(
      'job_1',
      'QUEUE_ENQUEUE_FAILED',
      'Redis down'
    );
  });
});
