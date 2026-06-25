import { describe, expect, it } from 'vitest';
import {
  createExportPreviewToken,
  verifyExportPreviewToken
} from '@/lib/export/preview-token';

describe('export preview token', () => {
  it('round-trips valid deck preview claims', () => {
    const token = createExportPreviewToken(
      {
        deckId: 'deck_1',
        userId: 'user_1',
        expiresAt: 2_000
      },
      'secret'
    );

    expect(verifyExportPreviewToken(token, 'secret', 1_000)).toEqual({
      deckId: 'deck_1',
      userId: 'user_1',
      expiresAt: 2_000
    });
  });

  it('rejects tampered tokens', () => {
    const token = createExportPreviewToken(
      {
        deckId: 'deck_1',
        userId: 'user_1',
        expiresAt: 2_000
      },
      'secret'
    );
    const [payload] = token.split('.');

    expect(verifyExportPreviewToken(`${payload}.bad-signature`, 'secret', 1_000)).toBeNull();
    expect(verifyExportPreviewToken(token, 'other-secret', 1_000)).toBeNull();
  });

  it('rejects expired tokens', () => {
    const token = createExportPreviewToken(
      {
        deckId: 'deck_1',
        userId: 'user_1',
        expiresAt: 2_000
      },
      'secret'
    );

    expect(verifyExportPreviewToken(token, 'secret', 2_000)).toBeNull();
    expect(verifyExportPreviewToken(token, 'secret', 2_001)).toBeNull();
  });
});
