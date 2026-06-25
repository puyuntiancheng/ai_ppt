import { fail, ok } from '@/lib/api/response';
import { getUserIdFromRequestHeaders } from '@/lib/auth/session';
import { createProjectInputSchema } from '@/lib/runtime/memory-store';
import { getRuntimeStore } from '@/lib/runtime/store';

export async function GET(request: Request) {
  const userId = await getUserIdFromRequestHeaders(request.headers);
  if (!userId) {
    return fail({
      code: 'UNAUTHORIZED',
      message: '请先登录',
      status: 401
    });
  }

  const projects = await getRuntimeStore().listProjects(userId);

  return ok({
    items: projects,
    page: 1,
    pageSize: projects.length,
    total: projects.length
  });
}

export async function POST(request: Request) {
  const userId = await getUserIdFromRequestHeaders(request.headers);
  if (!userId) {
    return fail({
      code: 'UNAUTHORIZED',
      message: '请先登录',
      status: 401
    });
  }

  const body = await request.json().catch(() => null);
  const parsed = createProjectInputSchema.safeParse(body);

  if (!parsed.success) {
    return fail({
      code: 'VALIDATION_ERROR',
      message: '项目参数不合法',
      status: 400,
      details: parsed.error.flatten()
    });
  }

  try {
    const project = await getRuntimeStore().createProject({
      userId,
      title: parsed.data.title,
      templateId: parsed.data.templateId
    });

    return ok({ project });
  } catch (error) {
    return fail({
      code: 'VALIDATION_ERROR',
      message: error instanceof Error ? error.message : '创建项目失败',
      status: 400
    });
  }
}
