import { fail, ok } from '@/lib/api/response';
import { isUniqueConstraintError, registerUser } from '@/lib/auth/register';
import { registerInputSchema } from '@/lib/auth/schemas';
import { prisma } from '@/lib/db/prisma';

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = registerInputSchema.safeParse(body);

  if (!parsed.success) {
    return fail({
      code: 'VALIDATION_ERROR',
      message: '注册参数不合法',
      status: 400,
      details: parsed.error.flatten()
    });
  }

  try {
    const user = await registerUser(parsed.data, prisma);
    return ok({ user }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return fail({
        code: 'VALIDATION_ERROR',
        message: '邮箱已注册',
        status: 409
      });
    }

    throw error;
  }
}
