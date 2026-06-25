import type { JobStatus, JobType } from '@/lib/jobs/types';
import type { CreateJobInput, JobRepository } from '@/lib/jobs/service';

export type JobRow = {
  id: string;
  userId: string;
  projectId: string | null;
  type: JobType;
  status: JobStatus;
  progress: number;
  inputJson: unknown;
  outputJson: unknown | null;
  errorCode: string | null;
  errorMessage: string | null;
  attempts: number;
  idempotencyKey: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  startedAt: Date | string | null;
  finishedAt: Date | string | null;
};

type PrismaJobDelegate = {
  findFirst(input: unknown): Promise<Pick<JobRow, 'id'> | null>;
  findUnique(input: unknown): Promise<JobRow | null>;
  create(input: unknown): Promise<Pick<JobRow, 'id'>>;
  update(input: unknown): Promise<JobRow>;
};

export type PrismaJobClient = {
  job: PrismaJobDelegate;
};

export type RuntimeJobRecord = {
  id: string;
  userId: string;
  projectId?: string;
  type: JobType;
  status: JobStatus;
  progress: number;
  inputJson: unknown;
  outputJson?: unknown;
  errorCode?: string;
  errorMessage?: string;
  attempts: number;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  finishedAt?: string;
};

export function createPrismaJobRepository(client: PrismaJobClient): JobRepository {
  return {
    async findByIdempotencyKey(userId: string, key: string) {
      return client.job.findFirst({
        where: {
          userId,
          idempotencyKey: key
        },
        select: { id: true }
      });
    },

    async create(input: CreateJobInput) {
      return client.job.create({
        data: {
          userId: input.userId,
          projectId: input.projectId,
          type: input.type,
          inputJson: input.inputJson,
          idempotencyKey: input.idempotencyKey,
          status: 'PENDING',
          progress: 0,
          attempts: 0
        },
        select: { id: true }
      });
    },

    async markFailed(jobId: string, errorCode: string, errorMessage: string) {
      await client.job.update({
        where: { id: jobId },
        data: {
          status: 'FAILED',
          errorCode,
          errorMessage,
          finishedAt: new Date()
        }
      });
    }
  };
}

export function createPrismaJobStatusRepository(client: PrismaJobClient) {
  return {
    async getJob(jobId: string, userId: string) {
      const row = await client.job.findUnique({
        where: { id: jobId }
      });

      if (!row || row.userId !== userId) {
        return null;
      }

      return mapJobRow(row);
    },

    async markRunning(jobId: string) {
      const row = await client.job.update({
        where: { id: jobId },
        data: {
          status: 'RUNNING',
          attempts: { increment: 1 },
          progress: 1,
          startedAt: new Date()
        }
      });

      return mapJobRow(row);
    },

    async markSucceeded(jobId: string, outputJson: unknown) {
      const row = await client.job.update({
        where: { id: jobId },
        data: {
          status: 'SUCCEEDED',
          progress: 100,
          outputJson,
          finishedAt: new Date()
        }
      });

      return mapJobRow(row);
    },

    async markFailed(jobId: string, errorCode: string, errorMessage: string) {
      const row = await client.job.update({
        where: { id: jobId },
        data: {
          status: 'FAILED',
          errorCode,
          errorMessage,
          finishedAt: new Date()
        }
      });

      return mapJobRow(row);
    }
  };
}

export function mapJobRow(row: JobRow): RuntimeJobRecord {
  return {
    id: row.id,
    userId: row.userId,
    projectId: row.projectId ?? undefined,
    type: row.type,
    status: row.status,
    progress: row.progress,
    inputJson: row.inputJson,
    outputJson: row.outputJson ?? undefined,
    errorCode: row.errorCode ?? undefined,
    errorMessage: row.errorMessage ?? undefined,
    attempts: row.attempts,
    idempotencyKey: row.idempotencyKey ?? undefined,
    createdAt: serializeDate(row.createdAt),
    updatedAt: serializeDate(row.updatedAt),
    startedAt: row.startedAt ? serializeDate(row.startedAt) : undefined,
    finishedAt: row.finishedAt ? serializeDate(row.finishedAt) : undefined
  };
}

function serializeDate(value: Date | string) {
  return value instanceof Date ? value.toISOString() : value;
}
