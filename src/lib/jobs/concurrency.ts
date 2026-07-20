import type { JobType } from './types';

export const ACTIVE_AI_JOB_LIMIT = 2;
export const ACTIVE_PDF_EXPORT_JOB_LIMIT = 1;
export const ACTIVE_JOB_STATUSES = ['PENDING', 'RUNNING'] as const;

export type ActiveJobLimit = {
  code: 'AI_CONCURRENCY_LIMIT' | 'PDF_EXPORT_CONCURRENCY_LIMIT';
  jobTypes: JobType[];
  limit: number;
  message: string;
};

export class ActiveJobLimitError extends Error {
  constructor(readonly limit: ActiveJobLimit) {
    super(limit.code);
  }
}

export function getActiveJobLimit(type: JobType): ActiveJobLimit | null {
  if (
    type === 'GENERATE_OUTLINE' ||
    type === 'GENERATE_DECK' ||
    type === 'GENERATE_SLIDE'
  ) {
    return {
      code: 'AI_CONCURRENCY_LIMIT',
      jobTypes: ['GENERATE_OUTLINE', 'GENERATE_DECK', 'GENERATE_SLIDE'],
      limit: ACTIVE_AI_JOB_LIMIT,
      message: 'AI 任务正在排队或运行，请稍后再试'
    };
  }

  if (type === 'EXPORT_PDF') {
    return {
      code: 'PDF_EXPORT_CONCURRENCY_LIMIT',
      jobTypes: ['EXPORT_PDF'],
      limit: ACTIVE_PDF_EXPORT_JOB_LIMIT,
      message: 'PDF 导出任务正在排队或运行，请稍后再试'
    };
  }

  return null;
}

export function assertActiveJobLimit(type: JobType, activeCount: number) {
  const limit = getActiveJobLimit(type);

  if (limit && activeCount >= limit.limit) {
    throw new ActiveJobLimitError(limit);
  }
}
