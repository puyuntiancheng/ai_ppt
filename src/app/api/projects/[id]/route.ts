import { fail, ok } from '@/lib/api/response';
import { getUserIdFromRequestHeaders } from '@/lib/auth/session';
import { patchProjectInputSchema } from '@/lib/runtime/memory-store';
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

  const project = await getRuntimeStore().getProject(context.params.id, userId);

  if (!project) {
    return fail({
      code: 'NOT_FOUND',
      message: '项目不存在',
      status: 404
    });
  }

  return ok({ project });
}

export async function PATCH(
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

  const body = await request.json().catch(() => null);
  const parsed = patchProjectInputSchema.safeParse(body);

  if (!parsed.success) {
    return fail({
      code: 'VALIDATION_ERROR',
      message: '项目参数不合法',
      status: 400,
      details: parsed.error.flatten()
    });
  }

  try {
    const project = await getRuntimeStore().updateProjectTitle(
      context.params.id,
      userId,
      parsed.data.title
    );

    return ok({ project });
  } catch {
    return fail({
      code: 'NOT_FOUND',
      message: '项目不存在',
      status: 404
    });
  }
}

export async function DELETE(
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

  try {
    const project = await getRuntimeStore().archiveProject(context.params.id, userId);
    return ok({ project });
  } catch {
    return fail({
      code: 'NOT_FOUND',
      message: '项目不存在',
      status: 404
    });
  }
}
