import argon2 from 'argon2';

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export async function hashPassword(password: string) {
  return argon2.hash(password, {
    type: argon2.argon2id
  });
}

export async function verifyPassword(hash: string, password: string) {
  return argon2.verify(hash, password);
}
