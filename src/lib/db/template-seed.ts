import type { PrismaClient, Prisma } from '@prisma/client';
import { builtinTemplates, type DeckTemplate } from '@/lib/templates';

export type TemplateSeedRecord = {
  id: string;
  name: string;
  category: string;
  themeJson: Prisma.InputJsonValue;
  layoutsJson: Prisma.InputJsonValue;
  isPublic: boolean;
};

export function buildTemplateSeedData(
  templates: DeckTemplate[] = builtinTemplates
): TemplateSeedRecord[] {
  return templates.map((template) => ({
    id: template.id,
    name: template.name,
    category: template.category,
    themeJson: template.theme as Prisma.InputJsonValue,
    layoutsJson: template.layouts as Prisma.InputJsonValue,
    isPublic: true
  }));
}

export async function seedTemplates(
  client: Pick<PrismaClient, 'template'>,
  templates: DeckTemplate[] = builtinTemplates
) {
  const records = buildTemplateSeedData(templates);

  for (const record of records) {
    await client.template.upsert({
      where: { id: record.id },
      update: {
        name: record.name,
        category: record.category,
        themeJson: record.themeJson,
        layoutsJson: record.layoutsJson,
        isPublic: record.isPublic
      },
      create: record
    });
  }

  return records.length;
}
