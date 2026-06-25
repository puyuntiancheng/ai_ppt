import { fail } from '@/lib/api/response';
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

  const content = await getRuntimeStore().getAssetContent(context.params.id, userId);

  if (!content) {
    return fail({
      code: 'NOT_FOUND',
      message: '资源不存在',
      status: 404
    });
  }

  const disposition = content.asset.type === 'EXPORT' ? 'attachment' : 'inline';

  return new Response(new Uint8Array(content.buffer), {
    headers: {
      'content-type': content.asset.mimeType,
      'content-length': String(content.buffer.length),
      'content-disposition': `${disposition}; filename="${encodeURIComponent(
        content.asset.fileName
      )}"`
    }
  });
}
