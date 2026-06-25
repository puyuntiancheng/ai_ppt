import { describe, expect, it } from 'vitest';
import {
  SLIDE_HEIGHT_IN,
  SLIDE_WIDTH_IN,
  deckSchema,
  type Deck
} from '@/lib/deck/schema';
import { exportPptx } from '@/lib/export/pptx';
import { importPptx } from '@/lib/import/pptx-import';
import { getTemplateById } from '@/lib/templates';

describe('PPTX import', () => {
  it('converts a PPTX package into editable Deck JSON', async () => {
    const sourceDeck = createImportFixtureDeck('project_source');
    const buffer = await exportPptx(sourceDeck);
    const result = await importPptx({
      projectId: 'project_imported',
      title: 'Imported Sample',
      templateId: 'business-report',
      fileName: 'sample.pptx',
      buffer
    });
    const importedText = result.deck.slides
      .flatMap((slide) => slide.elements)
      .filter((element) => element.type === 'text')
      .map((element) => element.text)
      .join('\n');

    expect(result.deck.projectId).toBe('project_imported');
    expect(result.deck.title).toBe('Imported Sample');
    expect(result.deck.slides).toHaveLength(sourceDeck.slides.length);
    expect(result.deck.slides[0].title).toContain('Market Context');
    expect(importedText).toContain('Direct import keeps editable text');
    expect(result.deck.slides.some((slide) => slide.elements.some((element) => element.type === 'image'))).toBe(true);
    expect(result.deck.slides.some((slide) => slide.elements.some((element) => element.type === 'shape'))).toBe(true);
  });
});

function createImportFixtureDeck(projectId: string): Deck {
  const template = getTemplateById('business-report');
  const now = '2026-01-01T00:00:00.000Z';

  return deckSchema.parse({
    id: `deck_${projectId}`,
    projectId,
    title: 'Source PPTX',
    revision: 1,
    schemaVersion: 1,
    size: {
      width: SLIDE_WIDTH_IN,
      height: SLIDE_HEIGHT_IN
    },
    theme: template.theme,
    slides: [
      {
        id: 'slide_1',
        index: 0,
        title: 'Market Context',
        layout: 'title-body',
        background: {
          type: 'solid',
          color: '#FFFFFF'
        },
        elements: [
          {
            id: 'title_1',
            type: 'text',
            role: 'title',
            text: 'Market Context',
            x: 0.8,
            y: 0.6,
            w: 7.8,
            h: 0.7,
            fontSize: 30,
            color: '#0F172A',
            bold: true,
            zIndex: 1
          },
          {
            id: 'body_1',
            type: 'text',
            role: 'body',
            text: 'Direct import keeps editable text',
            x: 0.9,
            y: 1.6,
            w: 5.8,
            h: 1.2,
            fontSize: 18,
            color: '#334155',
            zIndex: 2
          },
          {
            id: 'shape_1',
            type: 'shape',
            shape: 'roundRect',
            fill: '#DBEAFE',
            stroke: '#2563EB',
            strokeWidth: 1,
            x: 7,
            y: 1.45,
            w: 4,
            h: 2,
            zIndex: 3
          }
        ]
      },
      {
        id: 'slide_2',
        index: 1,
        title: 'Visual Evidence',
        layout: 'image-text',
        background: {
          type: 'solid',
          color: '#FFFFFF'
        },
        elements: [
          {
            id: 'title_2',
            type: 'text',
            role: 'title',
            text: 'Visual Evidence',
            x: 0.8,
            y: 0.6,
            w: 7.8,
            h: 0.7,
            fontSize: 30,
            color: '#0F172A',
            bold: true,
            zIndex: 1
          },
          {
            id: 'image_1',
            type: 'image',
            assetId: 'asset_image_1',
            src: PIXEL_PNG_DATA_URL,
            alt: 'pixel.png',
            fit: 'contain',
            x: 0.9,
            y: 1.5,
            w: 3,
            h: 2,
            zIndex: 2
          }
        ]
      }
    ],
    createdAt: now,
    updatedAt: now
  });
}

const PIXEL_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';
