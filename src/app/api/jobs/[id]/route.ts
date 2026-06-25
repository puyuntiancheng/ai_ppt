import { fail, ok } from '@/lib/api/response';
import { getUserIdFromRequestHeaders } from '@/lib/auth/session';
import { getRuntimeStore } from '@/lib/runtime/store';

export async function GET(
  request: Request,
  context: { params: { id: string } }
) {
  const userId = await getUserIdFromRequestHeaders(request.headers);
  if (!userId) {
    return fail({
      code: 'UNAUTHORIZED',
      message: '请先登录',
      status: 401
    });
  }

  const job = await getRuntimeStore().getJob(context.params.id, userId);

  if (!job) {
    return fail({
      code: 'NOT_FOUND',
      message: '任务不存在',
      status: 404
    });
  }

  return ok({
    job: {
      id: job.id,
      type: job.type,
      status: job.status,
      progress: job.progress,
      output: job.outputJson ?? null,
      error:
        job.errorCode || job.errorMessage
          ? {
              code: job.errorCode,
              message: job.errorMessage
            }
          : null
    }
  });
}
