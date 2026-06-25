import { fail } from '@/lib/api/response';
import { parseEnv } from '@/lib/env';
import { renderDeckPreviewHtml } from '@/lib/export/pdf';
import { verifyExportPreviewToken } from '@/lib/export/preview-token';
import { getRuntimeStore } from '@/lib/runtime/store';

export async function GET(
  request: Request,
  context: { params: { id: string } }
) {
  const url = new URL(request.url);
  const token = url.searchParams.get('exportToken');

  if (!token) {
    return fail({
      code: 'FORBIDDEN',
      message: '导出预览 token 缺失',
      status: 403
    });
  }

  const claims = verifyExportPreviewToken(
    token,
    parseEnv().EXPORT_PREVIEW_TOKEN_SECRET
  );

  if (!claims || claims.deckId !== context.params.id) {
    return fail({
      code: 'FORBIDDEN',
      message: '导出预览 token 无效或已过期',
      status: 403
    });
  }

  const deck = await getRuntimeStore().getDeck(context.params.id, claims.userId);
  if (!deck) {
    return fail({
      code: 'NOT_FOUND',
      message: 'Deck 不存在',
      status: 404
    });
  }

  return new Response(renderDeckPreviewHtml(deck), {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store'
    }
  });
}
