import { createHmac, timingSafeEqual } from 'node:crypto';

export type ExportPreviewTokenClaims = {
  deckId: string;
  userId: string;
  expiresAt: number;
};

export function createExportPreviewToken(
  claims: ExportPreviewTokenClaims,
  secret: string
) {
  const payload = base64UrlEncode(JSON.stringify(claims));
  const signature = sign(payload, secret);

  return `${payload}.${signature}`;
}

export function verifyExportPreviewToken(
  token: string,
  secret: string,
  now = Date.now()
): ExportPreviewTokenClaims | null {
  const [payload, signature] = token.split('.');

  if (!payload || !signature || token.split('.').length !== 2) {
    return null;
  }

  const expectedSignature = sign(payload, secret);
  if (!safeEqual(signature, expectedSignature)) {
    return null;
  }

  try {
    const claims = JSON.parse(base64UrlDecode(payload)) as ExportPreviewTokenClaims;

    if (
      !claims.deckId ||
      !claims.userId ||
      !Number.isFinite(claims.expiresAt) ||
      claims.expiresAt <= now
    ) {
      return null;
    }

    return claims;
  } catch {
    return null;
  }
}

function sign(payload: string, secret: string) {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function base64UrlEncode(value: string) {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function base64UrlDecode(value: string) {
  return Buffer.from(value, 'base64url').toString('utf8');
}
