import { NextResponse } from 'next/server';

export type ApiErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'INVALID_DECK_SCHEMA'
  | 'REVISION_CONFLICT'
  | 'JOB_NOT_FINISHED'
  | 'AI_PROVIDER_ERROR'
  | 'DOCUMENT_NOT_PARSED'
  | 'QUEUE_ENQUEUE_FAILED'
  | 'EXPORT_FAILED'
  | 'RATE_LIMITED';

export function ok<T>(body: T, init?: ResponseInit) {
  return NextResponse.json(body, init);
}

export function fail(input: {
  code: ApiErrorCode;
  message: string;
  status: number;
  details?: unknown;
  headers?: HeadersInit;
}) {
  return NextResponse.json(
    {
      error: {
        code: input.code,
        message: input.message,
        details: input.details ?? {}
      }
    },
    { status: input.status, headers: input.headers }
  );
}
