import { fail, ok } from '@/lib/api/response';
import { consumeRateLimit, rateLimitHeaders, RATE_LIMITS } from '@/lib/api/rate-limit';
import { getUserIdFromRequestHeaders } from '@/lib/auth/session';
import { ActiveJobLimitError } from '@/lib/jobs/concurrency';
import {
  DocumentNotParsedError,
  outlineJobInputSchema
} from '@/lib/runtime/memory-store';
import { getRuntimeStore } from '@/lib/runtime/store';

export async function POST(request: Request) {
  const userId = await getUserIdFromRequestHeaders(request.headers);
  if (!userId) {
    return fail({
      code: 'UNAUTHORIZED',
      message: '请先登录',
      status: 401
    });
  }

  const rateLimit = consumeRateLimit(`user:${userId}:ai:outline`, RATE_LIMITS.aiGeneration);
  if (!rateLimit.allowed) {
    return fail({
      code: 'RATE_LIMITED',
      message: 'AI 生成请求过于频繁，请稍后重试',
      status: 429,
      headers: rateLimitHeaders(rateLimit)
    });
  }

  const body = await request.json().catch(() => null);
  const parsed = outlineJobInputSchema.safeParse(body);

  if (!parsed.success) {
    return fail({
      code: 'VALIDATION_ERROR',
      message: '大纲生成参数不合法',
      status: 400,
      details: parsed.error.flatten()
    });
  }

  try {
    const job = await getRuntimeStore().createOutlineJob({
      userId,
      idempotencyKey: request.headers.get('idempotency-key') ?? undefined,
      payload: parsed.data
    });

    return ok({ jobId: job.id });
  } catch (error) {
    if (error instanceof DocumentNotParsedError) {
      return fail({
        code: 'DOCUMENT_NOT_PARSED',
        message: '上传资料尚未解析完成',
        status: 409,
        details: { assetIds: error.assetIds }
      });
    }

    if (error instanceof ActiveJobLimitError) {
      return fail({
        code: 'RATE_LIMITED',
        message: error.limit.message,
        status: 429
      });
    }

    return fail({
      code: 'NOT_FOUND',
      message: '项目不存在',
      status: 404
    });
  }
}
