import type { JobRecord, JobStatus } from './types';

const terminalStatuses: JobStatus[] = ['SUCCEEDED', 'FAILED', 'CANCELLED'];

export function isTerminalJobStatus(status: JobStatus) {
  return terminalStatuses.includes(status);
}

export function canTransitionJobStatus(from: JobStatus, to: JobStatus) {
  if (from === to) {
    return true;
  }

  if (isTerminalJobStatus(from)) {
    return false;
  }

  if (from === 'PENDING') {
    return to === 'RUNNING' || to === 'CANCELLED' || to === 'FAILED';
  }

  if (from === 'RUNNING') {
    return to === 'SUCCEEDED' || to === 'FAILED' || to === 'CANCELLED';
  }

  return false;
}

export function startJob(job: JobRecord): JobRecord {
  if (job.status !== 'PENDING') {
    throw new Error(`Cannot start job from ${job.status}`);
  }

  return {
    ...job,
    status: 'RUNNING',
    progress: Math.max(job.progress, 1),
    attempts: job.attempts + 1
  };
}

export function completeJob(job: JobRecord): JobRecord {
  if (job.status !== 'RUNNING') {
    throw new Error(`Cannot complete job from ${job.status}`);
  }

  return {
    ...job,
    status: 'SUCCEEDED',
    progress: 100
  };
}
