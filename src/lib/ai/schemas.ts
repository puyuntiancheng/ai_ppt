import { z } from 'zod';
import { slideLayoutSchema } from '@/lib/deck/schema';

export const outlineSlideSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(80),
  purpose: z.string().min(1),
  keyPoints: z.array(z.string().min(1)).min(2).max(5),
  layoutHint: slideLayoutSchema
});

export const outlineSchema = z.object({
  title: z.string().min(1),
  audience: z.string().optional(),
  language: z.enum(['zh-CN', 'en-US']),
  slides: z.array(outlineSlideSchema).min(1)
});

export const pageSpecSchema = z.object({
  outlineSlideId: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().optional(),
  bodyPoints: z.array(z.string().min(1)).max(8),
  visualSuggestion: z
    .object({
      type: z.enum(['image', 'chart', 'none']),
      keywords: z.array(z.string()).optional(),
      chartData: z
        .object({
          chartType: z.enum(['bar', 'line', 'pie']),
          categories: z.array(z.string()),
          series: z.array(
            z.object({
              name: z.string(),
              values: z.array(z.number())
            })
          )
        })
        .optional()
    })
    .optional(),
  speakerNotes: z.string().optional(),
  layoutHint: slideLayoutSchema
});

export const pageSpecListSchema = z.array(pageSpecSchema).min(1);

export const generationPlanSchema = z.object({
  templateId: z.string().min(1),
  outline: outlineSchema,
  pageSpecs: pageSpecListSchema
});

export const slideContentSchema = pageSpecSchema;
export const slideContentListSchema = pageSpecListSchema;

export type Outline = z.infer<typeof outlineSchema>;
export type OutlineSlide = z.infer<typeof outlineSlideSchema>;
export type PageSpec = z.infer<typeof pageSpecSchema>;
export type GenerationPlan = z.infer<typeof generationPlanSchema>;
export type SlideContent = PageSpec;
