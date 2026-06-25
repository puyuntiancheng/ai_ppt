import { fail, ok } from '@/lib/api/response';
import { getUserIdFromRequestHeaders } from '@/lib/auth/session';
import {
  patchDeckInputSchema,
  RevisionConflictError
} from '@/lib/runtime/memory-store';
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

  const deck = await getRuntimeStore().getDeck(context.params.id, userId);

  if (!deck) {
    return fail({
      code: 'NOT_FOUND',
      message: 'Deck 不存在',
      status: 404
    });
  }

  return ok({ deck, revision: deck.revision });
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
  const parsed = patchDeckInputSchema.safeParse(body);

  if (!parsed.success) {
    return fail({
      code: 'INVALID_DECK_SCHEMA',
      message: 'Deck JSON 结构不合法',
      status: 400,
      details: parsed.error.flatten()
    });
  }

  try {
    const result = await getRuntimeStore().patchDeck({
      deckId: context.params.id,
      userId,
      baseRevision: parsed.data.baseRevision,
      deck: parsed.data.deck
    });

    if (!result) {
      return fail({
        code: 'NOT_FOUND',
        message: 'Deck 不存在',
        status: 404
      });
    }

    return ok(result);
  } catch (error) {
    if (error instanceof RevisionConflictError) {
      return fail({
        code: 'REVISION_CONFLICT',
        message: '当前页面不是最新版本，请刷新后重试',
        status: 409,
        details: { serverRevision: error.serverRevision }
      });
    }

    return fail({
      code: 'INVALID_DECK_SCHEMA',
      message: 'Deck JSON 结构不合法',
      status: 400
    });
  }
}
