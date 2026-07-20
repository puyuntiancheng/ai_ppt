import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQueuedJob, type JobRepository } from '@/lib/jobs/service';
import {
  createBullMqJobQueue,
  DEFAULT_JOB_QUEUE_NAME,
  parseRedisUrl
} from '@/lib/queue/bullmq';

const queues: Array<{ close(): Promise<void> }> = [];

afterEach(async () => {
  await Promise.all(queues.splice(0).map((queue) => queue.close()));
});

describe('BullMQ job queue adapter', () => {
  it('parses Redis URLs into BullMQ connection options', () => {
    expect(parseRedisUrl('redis://localhost:46379')).toMatchObject({
      host: 'localhost',
      port: 46379,
      maxRetriesPerRequest: null
    });
    expect(parseRedisUrl('rediss://user:pass@example.com:6380/2')).toMatchObject({
      host: 'example.com',
      port: 6380,
      username: 'user',
      password: 'pass',
      db: 2,
      tls: {}
    });
    expect(() => parseRedisUrl('http://localhost:6379')).toThrow(
      'Unsupported Redis URL protocol'
    );
  });

  it('enqueues with the database job id as BullMQ jobId', async () => {
    const queue = createBullMqJobQueue({
      redisUrl: 'redis://localhost:46379',
      queueName: 'unit-test-queue',
      defaultJobOptions: { attempts: 1 }
    });
    queues.push(queue);
    const addSpy = vi.spyOn(queue.queue, 'add').mockResolvedValue({} as any);

    await queue.enqueue('job_1', 'GENERATE_OUTLINE', { topic: '新能源汽车' });

    expect(addSpy).toHaveBeenCalledWith('GENERATE_OUTLINE', { topic: '新能源汽车' }, {
      jobId: 'job_1'
    });
  });

  it('creates queued jobs and marks failed when BullMQ enqueue fails', async () => {
    const repository: JobRepository = {
      findByIdempotencyKey: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'job_1' }),
      markFailed: vi.fn().mockResolvedValue(undefined)
    };
    const queue = createBullMqJobQueue({
      redisUrl: 'redis://localhost:56379',
      queueName: DEFAULT_JOB_QUEUE_NAME
    });
    queues.push(queue);
    vi.spyOn(queue.queue, 'add').mockRejectedValue(new Error('Redis down'));

    await expect(
      createQueuedJob(
        {
          userId: 'user_1',
          type: 'GENERATE_OUTLINE',
          inputJson: { topic: '新能源汽车' }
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
