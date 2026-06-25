import { describe, expect, it, vi } from 'vitest';
import {
  authorizeCredentials,
  type CredentialAuthClient
} from '@/lib/auth/credentials';
import {
  isUniqueConstraintError,
  registerUser,
  type RegisterClient
} from '@/lib/auth/register';
import { registerInputSchema } from '@/lib/auth/schemas';
import { hashPassword, normalizeEmail, verifyPassword } from '@/lib/auth/password';

describe('auth helpers', () => {
  it('normalizes email and validates password hashes with argon2id', async () => {
    const hash = await hashPassword('correct horse battery staple');

    expect(normalizeEmail('  USER@Example.COM  ')).toBe('user@example.com');
    expect(hash).not.toContain('correct horse battery staple');
    expect(hash).toContain('argon2id');
    await expect(verifyPassword(hash, 'correct horse battery staple')).resolves.toBe(
      true
    );
    await expect(verifyPassword(hash, 'wrong password')).resolves.toBe(false);
  });

  it('authorizes users with normalized email and matching password', async () => {
    const passwordHash = await hashPassword('password-123');
    const client = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'user_1',
          email: 'user@example.com',
          name: 'User',
          role: 'USER',
          passwordHash
        })
      }
    } satisfies CredentialAuthClient;

    const user = await authorizeCredentials(
      { email: ' USER@Example.COM ', password: 'password-123' },
      client
    );

    expect(client.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'user@example.com' }
    });
    expect(user).toEqual({
      id: 'user_1',
      email: 'user@example.com',
      name: 'User',
      role: 'USER'
    });
  });

  it('rejects missing users and invalid passwords', async () => {
    const client = {
      user: {
        findUnique: vi.fn().mockResolvedValue(null)
      }
    } satisfies CredentialAuthClient;

    await expect(
      authorizeCredentials({ email: 'user@example.com', password: 'password-123' }, client)
    ).resolves.toBeNull();

    client.user.findUnique.mockResolvedValue({
      id: 'user_1',
      email: 'user@example.com',
      name: null,
      role: 'USER',
      passwordHash: await hashPassword('password-123')
    });

    await expect(
      authorizeCredentials({ email: 'user@example.com', password: 'wrong-password' }, client)
    ).resolves.toBeNull();
  });

  it('registers users with normalized email and hashed password', async () => {
    const parsed = registerInputSchema.parse({
      email: ' NEW@Example.COM ',
      password: 'password-123',
      name: 'New User'
    });
    let savedPasswordHash = '';
    const client = {
      user: {
        create: vi.fn(async (input) => {
          savedPasswordHash = input.data.passwordHash;
          return {
            id: 'user_new',
            email: input.data.email,
            name: input.data.name ?? null,
            role: 'USER',
            createdAt: new Date('2026-06-24T08:00:00.000Z')
          };
        })
      }
    } satisfies RegisterClient;

    const user = await registerUser(parsed, client);

    expect(client.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'new@example.com',
          name: 'New User'
        })
      })
    );
    expect(savedPasswordHash).not.toBe('password-123');
    await expect(verifyPassword(savedPasswordHash, 'password-123')).resolves.toBe(
      true
    );
    expect(user).toEqual({
      id: 'user_new',
      email: 'new@example.com',
      name: 'New User',
      role: 'USER',
      createdAt: '2026-06-24T08:00:00.000Z'
    });
  });

  it('requires registration passwords to include letters and numbers', () => {
    expect(
      registerInputSchema.safeParse({
        email: 'digits@example.com',
        password: '12345678'
      }).success
    ).toBe(false);
    expect(
      registerInputSchema.safeParse({
        email: 'letters@example.com',
        password: 'password'
      }).success
    ).toBe(false);
    expect(
      registerInputSchema.safeParse({
        email: 'valid@example.com',
        password: 'password-123'
      }).success
    ).toBe(true);
  });

  it('detects Prisma unique constraint errors without coupling tests to Prisma runtime', () => {
    expect(isUniqueConstraintError({ code: 'P2002' })).toBe(true);
    expect(isUniqueConstraintError({ code: 'P2025' })).toBe(false);
    expect(isUniqueConstraintError(new Error('P2002'))).toBe(false);
  });
});
