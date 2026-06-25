import { fail, ok } from '@/lib/api/response';
import { consumeRateLimit, rateLimitHeaders, RATE_LIMITS } from '@/lib/api/rate-limit';
import { getUserIdFromRequestHeaders } from '@/lib/auth/session';
import { ActiveJobLimitError } from '@/lib/jobs/concurrency';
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

  const rateLimit = consumeRateLimit(`user:${userId}:import:pptx`, RATE_LIMITS.upload);
  if (!rateLimit.allowed) {
    return fail({
      code: 'RATE_LIMITED',
      message: '上传请求过于频繁，请稍后重试',
      status: 429,
      headers: rateLimitHeaders(rateLimit)
    });
  }

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return fail({
      code: 'VALIDATION_ERROR',
      message: '上传表单不合法',
      status: 400
    });
  }

  const file = formData.get('file');
  if (!isUploadFile(file)) {
    return fail({
      code: 'VALIDATION_ERROR',
      message: '请上传 PPTX 文件',
      status: 400
    });
  }

  const templateId = String(formData.get('templateId') || 'business-report');
  const title = String(formData.get('title') || stripPptxExtension(file.name));

  try {
    const result = await getRuntimeStore().createImportPptxJob({
      userId,
      title,
      templateId,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      buffer: Buffer.from(await file.arrayBuffer()),
      idempotencyKey: request.headers.get('idempotency-key') ?? undefined
    });

    return ok({
      project: result.project,
      jobId: result.job.id
    });
  } catch (error) {
    if (error instanceof ActiveJobLimitError) {
      return fail({
        code: 'RATE_LIMITED',
        message: error.limit.message,
        status: 429
      });
    }

    return fail({
      code: 'VALIDATION_ERROR',
      message: error instanceof Error ? error.message : 'PPTX 导入失败',
      status: 400
    });
  }
}

function isUploadFile(value: FormDataEntryValue | null): value is File {
  return (
    typeof value === 'object' &&
    value !== null &&
    'arrayBuffer' in value &&
    typeof value.arrayBuffer === 'function' &&
    'name' in value &&
    typeof value.name === 'string'
  );
}

function stripPptxExtension(fileName: string) {
  return fileName.replace(/\.pptx$/i, '') || 'Imported PPTX';
}
