import { hashPassword } from './password';
import type { RegisterInput } from './schemas';

export type RegisterUserRow = {
  id: string;
  email: string;
  name: string | null;
  role: string;
  createdAt: Date;
};

export type RegisterClient = {
  user: {
    create(input: {
      data: {
        email: string;
        name?: string;
        passwordHash: string;
      };
      select: {
        id: true;
        email: true;
        name: true;
        role: true;
        createdAt: true;
      };
    }): Promise<RegisterUserRow>;
  };
};

export async function registerUser(input: RegisterInput, client: RegisterClient) {
  const user = await client.user.create({
    data: {
      email: input.email,
      name: input.name,
      passwordHash: await hashPassword(input.password)
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      createdAt: true
    }
  });

  return {
    ...user,
    createdAt: user.createdAt.toISOString()
  };
}

export function isUniqueConstraintError(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2002'
  );
}
