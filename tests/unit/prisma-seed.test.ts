import { describe, expect, it, vi } from 'vitest';
import { builtinTemplates } from '@/lib/templates';
import { buildTemplateSeedData, seedTemplates } from '@/lib/db/template-seed';

describe('Prisma template seed', () => {
  it('builds seed records from builtin templates', () => {
    const records = buildTemplateSeedData();

    expect(records).toHaveLength(builtinTemplates.length);
    expect(records.map((record) => record.id)).toEqual(
      builtinTemplates.map((template) => template.id)
    );
    expect(records[0].themeJson).toEqual(builtinTemplates[0].theme);
    expect(records[0].layoutsJson).toEqual(builtinTemplates[0].layouts);
    expect(records.every((record) => record.isPublic)).toBe(true);
  });

  it('upserts builtin templates', async () => {
    const upsert = vi.fn().mockResolvedValue({});
    const count = await seedTemplates({
      template: { upsert }
    } as any);

    expect(count).toBe(builtinTemplates.length);
    expect(upsert).toHaveBeenCalledTimes(builtinTemplates.length);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: builtinTemplates[0].id },
        create: expect.objectContaining({
          id: builtinTemplates[0].id,
          name: builtinTemplates[0].name
        }),
        update: expect.objectContaining({
          name: builtinTemplates[0].name,
          isPublic: true
        })
      })
    );
  });
});
