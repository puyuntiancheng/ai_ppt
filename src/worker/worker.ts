import { Worker } from 'bullmq';
import { pathToFileURL } from 'node:url';
import { parseEnv } from '@/lib/env';
import { logError, logInfo } from '@/lib/observability/logger';
import {
  getJobQueueRule,
  getQueueWorkerRules,
  getWorkerConcurrency,
  withJobTimeout
} from '@/lib/queue/job-config';
import {
  parseRedisUrl
} from '@/lib/queue/redis';
import { PrismaRuntimeStore } from '@/lib/runtime/prisma-runtime-store';

export function createAiPptWorkers(store = new PrismaRuntimeStore()) {
  const env = parseEnv();
  const connection = parseRedisUrl(env.REDIS_URL);

  return getQueueWorkerRules().map((rule) =>
    new Worker(
      rule.queueName,
      async (job) => {
        const jobId = String(job.id ?? job.data?.jobId ?? '');

        if (!jobId) {
          throw new Error('Missing database job id');
        }

        if (!(await store.hasQueuedJob(jobId))) {
          return;
        }

        const jobRule = getJobQueueRule(String(job.name ?? job.data?.type ?? ''));

        try {
          await withJobTimeout(
            store.processQueuedJob(jobId),
            jobRule.timeoutMs,
            `${jobRule.queue}:${jobId}`
          );
        } catch (error) {
          if (error instanceof Error && error.message.includes('timed out')) {
            await store.markQueuedJobFailed(jobId, 'JOB_TIMEOUT', error);
          }
          throw error;
        }
      },
      {
        connection,
        concurrency: getWorkerConcurrency(rule)
      }
    )
  );
}

export function createAiPptWorker() {
  return createAiPptWorkers()[0];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const store = new PrismaRuntimeStore();
  const recovered = await store.requeueStalePendingJobs();

  if (recovered.requeued > 0) {
    logInfo('stale_jobs_requeued', { count: recovered.requeued });
  }

  const workers = createAiPptWorkers(store);

  workers.forEach((worker) => {
    worker.on('completed', (job) => {
      logInfo('worker_job_completed', {
        queueName: job.queueName,
        bullJobId: job.id,
        jobName: job.name,
        runtimeJobId: job.data?.jobId
      });
    });
    worker.on('failed', (job, error) => {
      logError('worker_job_failed', {
        queueName: job?.queueName ?? 'unknown',
        bullJobId: job?.id ?? 'unknown',
        jobName: job?.name ?? 'unknown',
        runtimeJobId: job?.data?.jobId,
        message: error.message
      });
    });
    logInfo('worker_listening', {
      queueName: worker.name,
      concurrency: worker.opts.concurrency
    });
  });

  const shutdown = async () => {
    await Promise.all(workers.map((worker) => worker.close()));
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}
