import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { JobType } from '@/lib/jobs/types';

const addMock = vi.hoisted(() => vi.fn());
const closeMock = vi.hoisted(() => vi.fn());
const queueMock = vi.hoisted(() =>
  vi.fn(() => ({
    add: addMock,
    close: closeMock
  }))
);
const prismaMock = vi.hoisted(() => ({
  job: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn()
  }
}));

vi.mock('bullmq', () => ({
  Queue: queueMock,
  Worker: vi.fn()
}));

vi.mock('@/lib/db/prisma', () => ({
  prisma: prismaMock
}));

vi.mock('@/lib/env', () => ({
  parseEnv: () => ({
    REDIS_URL: 'redis://localhost:56379',
    AI_PROVIDER: 'mock'
  })
}));

describe('PrismaRuntimeStore stale job recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    addMock.mockResolvedValue({});
    closeMock.mockResolvedValue(undefined);
  });

  it('requeues pending jobs older than two minutes by job type', async () => {
    const { PrismaRuntimeStore } = await import('@/lib/runtime/prisma-runtime-store');
    const now = new Date('2026-06-24T10:05:00.000Z');
    prismaMock.job.findMany.mockResolvedValue([
      createJobRow({
        id: 'job_outline',
        type: 'GENERATE_OUTLINE',
        createdAt: '2026-06-24T10:01:30.000Z'
      }),
      createJobRow({
        id: 'job_pdf',
        type: 'EXPORT_PDF',
        createdAt: '2026-06-24T10:02:00.000Z'
      }),
      createJobRow({
        id: 'job_parse',
        type: 'PARSE_DOCUMENT',
        createdAt: '2026-06-24T10:02:10.000Z'
      })
    ]);

    const result = await new PrismaRuntimeStore().requeueStalePendingJobs(now);

    expect(prismaMock.job.findMany).toHaveBeenCalledWith({
      where: {
        status: 'PENDING',
        createdAt: {
          lt: new Date('2026-06-24T10:03:00.000Z')
        }
      },
      orderBy: {
        createdAt: 'asc'
      }
    });
    expect(queueMock).toHaveBeenNthCalledWith(
      1,
      'ai-ppt-ai',
      expect.objectContaining({
        defaultJobOptions: expect.objectContaining({ attempts: 2 })
      })
    );
    expect(queueMock).toHaveBeenNthCalledWith(
      2,
      'ai-ppt-export',
      expect.objectContaining({
        defaultJobOptions: expect.objectContaining({ attempts: 1 })
      })
    );
    expect(queueMock).toHaveBeenNthCalledWith(
      3,
      'ai-ppt-document',
      expect.objectContaining({
        defaultJobOptions: expect.objectContaining({ attempts: 2 })
      })
    );
    expect(addMock).toHaveBeenNthCalledWith(
      1,
      'GENERATE_OUTLINE',
      { jobId: 'job_outline', type: 'GENERATE_OUTLINE' },
      expect.objectContaining({ jobId: 'job_outline', attempts: 2 })
    );
    expect(addMock).toHaveBeenNthCalledWith(
      2,
      'EXPORT_PDF',
      { jobId: 'job_pdf', type: 'EXPORT_PDF' },
      expect.objectContaining({ jobId: 'job_pdf', attempts: 1 })
    );
    expect(addMock).toHaveBeenNthCalledWith(
      3,
      'PARSE_DOCUMENT',
      { jobId: 'job_parse', type: 'PARSE_DOCUMENT' },
      expect.objectContaining({ jobId: 'job_parse', attempts: 2 })
    );
    expect(closeMock).toHaveBeenCalledTimes(3);
    expect(result).toEqual({
      scanned: 3,
      requeued: 3
    });
  });

  it('checks whether a queued database job still exists', async () => {
    const { PrismaRuntimeStore } = await import('@/lib/runtime/prisma-runtime-store');
    prismaMock.job.findUnique.mockResolvedValueOnce({ id: 'job_1' });
    prismaMock.job.findUnique.mockResolvedValueOnce(null);
    const store = new PrismaRuntimeStore();

    await expect(store.hasQueuedJob('job_1')).resolves.toBe(true);
    await expect(store.hasQueuedJob('job_missing')).resolves.toBe(false);
    expect(prismaMock.job.findUnique).toHaveBeenNthCalledWith(1, {
      where: { id: 'job_1' },
      select: { id: true }
    });
  });
});

function createJobRow(input: {
  id: string;
  type: JobType;
  createdAt: string;
}) {
  return {
    id: input.id,
    userId: 'user_1',
    projectId: 'project_1',
    type: input.type,
    status: 'PENDING',
    progress: 0,
    inputJson: {},
    outputJson: null,
    errorCode: null,
    errorMessage: null,
    attempts: 0,
    idempotencyKey: null,
    createdAt: new Date(input.createdAt),
    updatedAt: new Date(input.createdAt),
    startedAt: null,
    finishedAt: null
  };
}
