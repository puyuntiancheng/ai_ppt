import { fail, ok } from '@/lib/api/response';
import { getUserIdFromRequestHeaders } from '@/lib/auth/session';
import { projectOutlineInputSchema } from '@/lib/runtime/memory-store';
import { getRuntimeStore } from '@/lib/runtime/store';

export async function PUT(
  request: Request,
  context: { params: { id: string } }
) {
  const userId = await getUserIdFromRequestHeaders(request.headers);
  if (!userId) {
    return fail({ code: 'UNAUTHORIZED', message: '请先登录', status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = projectOutlineInputSchema.safeParse(body);
  if (!parsed.success) {
    return fail({
      code: 'VALIDATION_ERROR',
      message: '大纲参数不合法',
      status: 400,
      details: parsed.error.flatten()
    });
  }

  try {
    const project = await getRuntimeStore().updateProjectOutline(
      context.params.id,
      userId,
      parsed.data.outline,
      parsed.data.templateId
    );
    return ok({ project });
  } catch {
    return fail({ code: 'NOT_FOUND', message: '项目不存在', status: 404 });
  }
}
