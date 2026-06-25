import { afterEach, describe, expect, it } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { createPrismaJobRepository } from '@/lib/db/job-repository';
import { createQueuedJob } from '@/lib/jobs/service';
import { createBullMqJobQueue } from '@/lib/queue/bullmq';

const runRealInfraTests = process.env.RUN_REAL_INFRA_TESTS === 'true';
const describeInfra = runRealInfraTests ? describe : describe.skip;
const queueName = `ai-ppt-infra-test-${Date.now()}`;
const queues: Array<ReturnType<typeof createBullMqJobQueue>> = [];

afterEach(async () => {
  for (const queue of queues.splice(0)) {
    await queue.queue.obliterate({ force: true }).catch(() => undefined);
    await queue.close();
  }
});

describeInfra('Prisma + BullMQ infrastructure', () => {
  it('persists a Job and enqueues it with the same BullMQ jobId', async () => {
    const userId = `infra_user_${Date.now()}`;
    await prisma.user.create({
      data: {
        id: userId,
        email: `${userId}@example.local`,
        passwordHash: 'test-only'
      }
    });

    const repository = createPrismaJobRepository(prisma);
    const queue = createBullMqJobQueue({
      redisUrl: process.env.REDIS_URL ?? 'redis://localhost:56379',
      queueName,
      defaultJobOptions: { attempts: 1 }
    });
    queues.push(queue);

    const result = await createQueuedJob(
      {
        userId,
        type: 'GENERATE_OUTLINE',
        inputJson: {
          projectId: 'project_infra',
          topic: '新能源汽车市场',
          pageCount: 8,
          language: 'zh-CN',
          assetIds: []
        }
      },
      repository,
      queue
    );
    const dbJob = await prisma.job.findUniqueOrThrow({
      where: { id: result.id }
    });
    const bullJob = await queue.queue.getJob(result.id);

    expect(result.reused).toBe(false);
    expect(dbJob.status).toBe('PENDING');
    expect(bullJob?.id).toBe(result.id);
    expect(bullJob?.name).toBe('GENERATE_OUTLINE');
    expect(bullJob?.data).toMatchObject({
      topic: '新能源汽车市场'
    });
  });
});
