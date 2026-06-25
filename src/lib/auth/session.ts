import { getServerSession } from 'next-auth';
import { authOptions } from './options';

export const DEFAULT_DEV_USER_ID = 'dev_user';

export async function getUserIdFromRequestHeaders(headers: Headers) {
  const session = await getServerSession(authOptions).catch(() => null);
  if (session?.user?.id) {
    return session.user.id;
  }

  if (process.env.NODE_ENV !== 'production') {
    return headers.get('x-user-id') ?? DEFAULT_DEV_USER_ID;
  }

  return null;
}
