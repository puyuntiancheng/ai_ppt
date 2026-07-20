import { z } from 'zod';

export const SLIDE_WIDTH_IN = 13.333;
export const SLIDE_HEIGHT_IN = 7.5;
export const PX_PER_INCH = 96;

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Expected a #RRGGBB color');

export const slideSizeSchema = z.object({
  width: z.literal(SLIDE_WIDTH_IN),
  height: z.literal(SLIDE_HEIGHT_IN)
});

export const themeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  fontFamily: z.string().min(1),
  fallbackFonts: z.array(z.string().min(1)),
  titleColor: hexColorSchema,
  bodyColor: hexColorSchema,
  primaryColor: hexColorSchema,
  backgroundColor: hexColorSchema
});

export const slideLayoutSchema = z.enum([
  'cover',
  'section',
  'title-body',
  'two-column',
  'image-text',
  'quote',
  'summary',
  'blank'
]);

export const backgroundSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('solid'),
    color: hexColorSchema
  }),
  z.object({
    type: z.literal('image'),
    assetId: z.string().min(1),
    fit: z.enum(['cover', 'contain']),
    opacity: z.number().min(0).max(1).optional()
  })
]);

const baseElementSchema = z.object({
  id: z.string().min(1),
  x: z.number().finite().min(0),
  y: z.number().finite().min(0),
  w: z.number().finite().positive(),
  h: z.number().finite().positive(),
  rotation: z.number().finite().optional(),
  opacity: z.number().min(0).max(1).optional(),
  zIndex: z.number().int(),
  locked: z.boolean().optional()
});

export const textElementSchema = baseElementSchema.extend({
  type: z.literal('text'),
  role: z.enum(['title', 'subtitle', 'body', 'caption', 'footer']).optional(),
  text: z.string(),
  fontSize: z.number().finite().positive(),
  fontFamily: z.string().min(1).optional(),
  color: hexColorSchema,
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
  verticalAlign: z.enum(['top', 'middle', 'bottom']).optional(),
  lineHeight: z.number().finite().positive().optional(),
  bullet: z.boolean().optional()
});

export const imageElementSchema = baseElementSchema.extend({
  type: z.literal('image'),
  assetId: z.string().min(1),
  src: z.string().min(1),
  alt: z.string().optional(),
  fit: z.enum(['cover', 'contain']),
  crop: z
    .object({
      x: z.number().finite().min(0),
      y: z.number().finite().min(0),
      w: z.number().finite().positive(),
      h: z.number().finite().positive()
    })
    .optional()
});

export const shapeElementSchema = baseElementSchema.extend({
  type: z.literal('shape'),
  shape: z.enum(['rect', 'roundRect', 'ellipse', 'line']),
  fill: hexColorSchema.optional(),
  stroke: hexColorSchema.optional(),
  strokeWidth: z.number().finite().min(0).optional(),
  radius: z.number().finite().min(0).optional()
});

export const elementSchema = z.discriminatedUnion('type', [
  textElementSchema,
  imageElementSchema,
  shapeElementSchema
]);

export const slideCommentSchema = z.object({
  id: z.string().min(1),
  authorId: z.string().min(1).optional(),
  authorName: z.string().min(1),
  text: z.string().min(1).max(2000),
  createdAt: z.string().datetime(),
  resolvedAt: z.string().datetime().optional()
});

export const slideSchema = z.object({
  id: z.string().min(1),
  index: z.number().int().min(0),
  title: z.string().optional(),
  layout: slideLayoutSchema,
  background: backgroundSchema,
  elements: z.array(elementSchema),
  notes: z.string().optional(),
  comments: z.array(slideCommentSchema).optional()
});

export const deckSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  title: z.string().min(1),
  revision: z.number().int().positive(),
  schemaVersion: z.literal(1),
  size: slideSizeSchema,
  theme: themeSchema,
  slides: z.array(slideSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
});

export type HexColor = z.infer<typeof hexColorSchema>;
export type SlideSize = z.infer<typeof slideSizeSchema>;
export type Theme = z.infer<typeof themeSchema>;
export type SlideLayout = z.infer<typeof slideLayoutSchema>;
export type Background = z.infer<typeof backgroundSchema>;
export type TextElement = z.infer<typeof textElementSchema>;
export type ImageElement = z.infer<typeof imageElementSchema>;
export type ShapeElement = z.infer<typeof shapeElementSchema>;
export type DeckElement = z.infer<typeof elementSchema>;
export type SlideComment = z.infer<typeof slideCommentSchema>;
export type Slide = z.infer<typeof slideSchema>;
export type Deck = z.infer<typeof deckSchema>;
