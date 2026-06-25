import { normalizeEmail, verifyPassword } from './password';

export type CredentialUserRow = {
  id: string;
  email: string;
  name: string | null;
  role: string;
  passwordHash: string;
};

export type CredentialAuthClient = {
  user: {
    findUnique(input: {
      where: { email: string };
    }): Promise<CredentialUserRow | null>;
  };
};

export async function authorizeCredentials(
  credentials: { email?: string; password?: string } | undefined,
  client: CredentialAuthClient
) {
  const email = normalizeEmail(credentials?.email ?? '');
  const password = credentials?.password ?? '';

  if (!email || !password) {
    return null;
  }

  const user = await client.user.findUnique({
    where: { email }
  });

  if (!user) {
    return null;
  }

  const passwordMatches = await verifyPassword(user.passwordHash, password);
  if (!passwordMatches) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role
  };
}
