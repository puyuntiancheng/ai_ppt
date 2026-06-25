export type CreateJobInput = {
  userId: string;
  projectId?: string;
  type: string;
  idempotencyKey?: string;
  inputJson: unknown;
};

export type CreatedJob = {
  id: string;
  reused: boolean;
};

export interface JobRepository {
  findByIdempotencyKey(userId: string, key: string): Promise<{ id: string } | null>;
  create(input: CreateJobInput): Promise<{ id: string }>;
  markFailed(jobId: string, errorCode: string, errorMessage: string): Promise<void>;
}

export interface JobQueue {
  enqueue(jobId: string, type: string, payload: unknown): Promise<void>;
}

export async function createQueuedJob(
  input: CreateJobInput,
  repository: JobRepository,
  queue: JobQueue
): Promise<CreatedJob> {
  if (input.idempotencyKey) {
    const existing = await repository.findByIdempotencyKey(
      input.userId,
      input.idempotencyKey
    );

    if (existing) {
      return { id: existing.id, reused: true };
    }
  }

  const job = await repository.create(input);

  try {
    await queue.enqueue(job.id, input.type, input.inputJson);
  } catch (error) {
    await repository.markFailed(
      job.id,
      'QUEUE_ENQUEUE_FAILED',
      error instanceof Error ? error.message : 'Queue enqueue failed'
    );
    throw error;
  }

  return { id: job.id, reused: false };
}
