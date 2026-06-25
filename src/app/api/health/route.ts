import { ok } from '@/lib/api/response';

export function GET() {
  return ok({
    status: 'ok',
    service: 'ai-ppt-mvp'
  });
}
