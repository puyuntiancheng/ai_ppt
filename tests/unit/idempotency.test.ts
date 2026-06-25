import { describe, expect, it } from 'vitest';
import { createPptxImportIdempotencyKey } from '@/lib/import/idempotency';

describe('idempotency keys', () => {
  it('creates an ASCII-safe PPTX import key for non-English file names', () => {
    const key = createPptxImportIdempotencyKey(
      {
        name: '新能源行业趋势分析.pptx',
        size: 1024,
        lastModified: 123456
      },
      999
    );

    expect(key).toMatch(/^[\x20-\x7E]+$/);
    expect(key).not.toContain('新能源');
    expect(key).toContain('import:pptx:');
  });
});
