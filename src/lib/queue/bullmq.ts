import { Queue, type JobsOptions } from 'bullmq';
import type { JobQueue } from '@/lib/jobs/service';
import { DEFAULT_JOB_QUEUE_NAME, parseRedisUrl } from './redis';

export { DEFAULT_JOB_QUEUE_NAME, parseRedisUrl } from './redis';

export type BullMqJobQueueOptions = {
  queueName?: string;
  redisUrl: string;
  defaultJobOptions?: JobsOptions;
};

export function createBullMqJobQueue(options: BullMqJobQueueOptions) {
  const queue = new Queue(options.queueName ?? DEFAULT_JOB_QUEUE_NAME, {
    connection: parseRedisUrl(options.redisUrl),
    defaultJobOptions: {
      attempts: 2,
      backoff: {
        type: 'exponential',
        delay: 1000
      },
      removeOnComplete: {
        age: 24 * 60 * 60,
        count: 1000
      },
      removeOnFail: {
        age: 7 * 24 * 60 * 60
      },
      ...options.defaultJobOptions
    }
  });

  const adapter: JobQueue & {
    queue: Queue;
    close(): Promise<void>;
  } = {
    queue,

    async enqueue(jobId: string, type: string, payload: unknown) {
      await queue.add(type, payload, { jobId });
    },

    async close() {
      await queue.close();
    }
  };

  return adapter;
}
