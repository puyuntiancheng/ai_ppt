import { describe, expect, it } from 'vitest';
import {
  SLIDE_HEIGHT_IN,
  SLIDE_WIDTH_IN,
  deckSchema,
  type Deck
} from '@/lib/deck/schema';
import JSZip from 'jszip';
import { exportPptx } from '@/lib/export/pptx';
import { importPptx } from '@/lib/import/pptx-import';
import { getTemplateById } from '@/lib/templates';

describe('PPTX import', () => {
  it('converts a PPTX package into editable Deck JSON', async () => {
    const sourceDeck = createImportFixtureDeck('project_source');
    const buffer = await addCommentsToPptx(await exportPptx(sourceDeck));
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
    expect(result.deck.slides[0].notes).toBe('Present the market evidence before the recommendation.');
    expect(result.deck.slides[0].comments).toMatchObject([
      {
        authorName: 'Review User',
        text: 'Verify the data source before presenting.'
      }
    ]);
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
        ],
        notes: 'Present the market evidence before the recommendation.'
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

async function addCommentsToPptx(buffer: Buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const relationsPath = 'ppt/slides/_rels/slide1.xml.rels';
  const relations = await zip.file(relationsPath)?.async('text');

  if (!relations) {
    throw new Error('Expected exported slide relationships');
  }

  zip.file(
    relationsPath,
    relations.replace(
      '</Relationships>',
      '<Relationship Id="rIdComment" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="../comments/comment1.xml"/></Relationships>'
    )
  );
  zip.file(
    'ppt/commentAuthors.xml',
    '<p:cmAuthorLst xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cmAuthor id="0" name="Review User" initials="RU" lastIdx="1" clrIdx="0"/></p:cmAuthorLst>'
  );
  zip.file(
    'ppt/comments/comment1.xml',
    '<p:cmLst xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cm authorId="0" dt="2026-01-01T12:00:00Z" idx="1"><p:pos x="0" y="0"/><p:text>Verify the data source before presenting.</p:text></p:cm></p:cmLst>'
  );

  return Buffer.from(await zip.generateAsync({ type: 'uint8array' }));
}

const PIXEL_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';
