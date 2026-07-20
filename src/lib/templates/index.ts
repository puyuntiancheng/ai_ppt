import { z } from 'zod';
import { backgroundSchema, hexColorSchema, slideLayoutSchema, themeSchema } from '@/lib/deck/schema';
import businessReport from './business-report.json';
import educationCourse from './education-course.json';
import productProposal from './product-proposal.json';

export const layoutSlotSchema = z.object({
  role: z.enum(['title', 'subtitle', 'body', 'image', 'chart', 'footer', 'decoration']),
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
  fontSize: z.number().positive().optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
  color: hexColorSchema.optional(),
  bold: z.boolean().optional(),
  useArtwork: z.boolean().optional(),
  decoration: z
    .object({
      shape: z.enum(['rect', 'roundRect', 'ellipse', 'line']),
      fill: hexColorSchema.optional(),
      stroke: hexColorSchema.optional(),
      strokeWidth: z.number().min(0).optional(),
      radius: z.number().min(0).optional(),
      opacity: z.number().min(0).max(1).optional()
    })
    .optional()
});

export const layoutDefinitionSchema = z.object({
  background: backgroundSchema.optional(),
  slots: z.array(layoutSlotSchema)
});

export const deckTemplateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.string().min(1),
  artwork: z
    .object({
      path: z.string().regex(/^\/template-assets\/[a-z0-9-]+\.png$/),
      alt: z.string().min(1)
    })
    .optional(),
  theme: themeSchema,
  layouts: z.record(slideLayoutSchema, layoutDefinitionSchema)
});

export type LayoutSlot = z.infer<typeof layoutSlotSchema>;
export type LayoutDefinition = z.infer<typeof layoutDefinitionSchema>;
export type DeckTemplate = z.infer<typeof deckTemplateSchema>;

export const builtinTemplates: DeckTemplate[] = [
  businessReport,
  productProposal,
  educationCourse
].map((template) => deckTemplateSchema.parse(template));

export function getTemplateById(templateId: string) {
  const template = builtinTemplates.find((item) => item.id === templateId);

  if (!template) {
    throw new Error(`Unknown template: ${templateId}`);
  }

  return template;
}
export function findTemplateByDeckTheme(themeId: string) {
  return builtinTemplates.find((t) => t.theme.id === themeId) ?? builtinTemplates[0];
}
