import { describe, expect, it, vi } from 'vitest';
import {
  createPrismaJobRepository,
  createPrismaJobStatusRepository,
  mapJobRow,
  type JobRow,
  type PrismaJobClient
} from '@/lib/db/job-repository';

const now = new Date('2026-06-23T09:00:00.000Z');

function createJobRow(overrides: Partial<JobRow> = {}): JobRow {
  return {
    id: 'job_1',
    userId: 'user_1',
    projectId: 'project_1',
    type: 'GENERATE_OUTLINE',
    status: 'PENDING',
    progress: 0,
    inputJson: { topic: '新能源汽车' },
    outputJson: null,
    errorCode: null,
    errorMessage: null,
    attempts: 0,
    idempotencyKey: 'idem_1',
    createdAt: now,
    updatedAt: now,
    startedAt: null,
    finishedAt: null,
    ...overrides
  };
}

describe('Prisma job repository', () => {
  it('creates jobs and finds idempotent jobs', async () => {
    const client = {
      job: {
        findFirst: vi.fn().mockResolvedValue({ id: 'job_existing' }),
        findUnique: vi.fn(),
        create: vi.fn().mockResolvedValue({ id: 'job_1' }),
        update: vi.fn()
      }
    } as unknown as PrismaJobClient;
    const repository = createPrismaJobRepository(client);

    const existing = await repository.findByIdempotencyKey('user_1', 'idem_1');
    const created = await repository.create({
      userId: 'user_1',
      projectId: 'project_1',
      type: 'GENERATE_OUTLINE',
      idempotencyKey: 'idem_2',
      inputJson: { topic: '新能源汽车' }
    });

    expect(existing?.id).toBe('job_existing');
    expect(created.id).toBe('job_1');
    expect(client.job.findFirst).toHaveBeenCalledWith({
      where: {
        userId: 'user_1',
        idempotencyKey: 'idem_1'
      },
      select: { id: true }
    });
    expect(client.job.create).toHaveBeenCalledWith({
      data: {
        userId: 'user_1',
        projectId: 'project_1',
        type: 'GENERATE_OUTLINE',
        inputJson: { topic: '新能源汽车' },
        idempotencyKey: 'idem_2',
        status: 'PENDING',
        progress: 0,
        attempts: 0
      },
      select: { id: true }
    });
  });

  it('marks jobs failed after enqueue errors', async () => {
    const client = {
      job: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn().mockResolvedValue(createJobRow({ status: 'FAILED' }))
      }
    } as unknown as PrismaJobClient;
    const repository = createPrismaJobRepository(client);

    await repository.markFailed('job_1', 'QUEUE_ENQUEUE_FAILED', 'Redis down');

    expect(client.job.update).toHaveBeenCalledWith({
      where: { id: 'job_1' },
      data: expect.objectContaining({
        status: 'FAILED',
        errorCode: 'QUEUE_ENQUEUE_FAILED',
        errorMessage: 'Redis down'
      })
    });
  });

  it('maps and updates runtime job status records', async () => {
    const client = {
      job: {
        findFirst: vi.fn(),
        findUnique: vi.fn().mockResolvedValue(createJobRow()),
        create: vi.fn(),
        update: vi.fn().mockResolvedValue(
          createJobRow({
            status: 'SUCCEEDED',
            progress: 100,
            outputJson: { deckId: 'deck_1' },
            finishedAt: now
          })
        )
      }
    } as unknown as PrismaJobClient;
    const repository = createPrismaJobStatusRepository(client);
    const job = await repository.getJob('job_1', 'user_1');
    const completed = await repository.markSucceeded('job_1', { deckId: 'deck_1' });

    expect(job?.createdAt).toBe('2026-06-23T09:00:00.000Z');
    expect(completed.status).toBe('SUCCEEDED');
    expect(completed.outputJson).toEqual({ deckId: 'deck_1' });
    expect(client.job.update).toHaveBeenCalledWith({
      where: { id: 'job_1' },
      data: expect.objectContaining({
        status: 'SUCCEEDED',
        progress: 100,
        outputJson: { deckId: 'deck_1' }
      })
    });
  });

  it('does not expose jobs owned by another user', async () => {
    const client = {
      job: {
        findFirst: vi.fn(),
        findUnique: vi.fn().mockResolvedValue(createJobRow({ userId: 'user_2' })),
        create: vi.fn(),
        update: vi.fn()
      }
    } as unknown as PrismaJobClient;
    const repository = createPrismaJobStatusRepository(client);

    await expect(repository.getJob('job_1', 'user_1')).resolves.toBeNull();
  });

  it('maps nullable fields to omitted runtime fields', () => {
    const mapped = mapJobRow(createJobRow({ projectId: null, idempotencyKey: null }));

    expect(mapped.projectId).toBeUndefined();
    expect(mapped.idempotencyKey).toBeUndefined();
  });
});
