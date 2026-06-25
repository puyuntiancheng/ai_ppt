import { fail, ok } from '@/lib/api/response';
import { consumeRateLimit, rateLimitHeaders, RATE_LIMITS } from '@/lib/api/rate-limit';
import { getUserIdFromRequestHeaders } from '@/lib/auth/session';
import { uploadAssetInputSchema } from '@/lib/runtime/memory-store';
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

  const rateLimit = consumeRateLimit(`user:${userId}:upload`, RATE_LIMITS.upload);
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
  const parsed = uploadAssetInputSchema.safeParse({
    projectId: formData.get('projectId') || undefined,
    type: formData.get('type')
  });

  if (!parsed.success || !isUploadFile(file)) {
    return fail({
      code: 'VALIDATION_ERROR',
      message: '上传参数不合法',
      status: 400,
      details: parsed.success ? {} : parsed.error.flatten()
    });
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await getRuntimeStore().uploadAsset({
      userId,
      projectId: parsed.data.projectId,
      type: parsed.data.type,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      buffer
    });

    return ok({
      asset: {
        id: result.asset.id,
        type: result.asset.type,
        fileName: result.asset.fileName,
        mimeType: result.asset.mimeType,
        size: result.asset.size,
        url: result.asset.url
      },
      parseJobId: result.parseJob?.id ?? null
    });
  } catch (error) {
    return fail({
      code: 'VALIDATION_ERROR',
      message: error instanceof Error ? error.message : '上传失败',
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
