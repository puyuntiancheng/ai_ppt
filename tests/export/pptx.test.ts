import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { MockAIProvider } from '@/lib/ai/mock-provider';
import { slideContentListSchema } from '@/lib/ai/schemas';
import type { Deck } from '@/lib/deck/schema';
import { exportPdf, renderDeckPreviewHtml } from '@/lib/export/pdf';
import { exportPptx } from '@/lib/export/pptx';
import { buildDeck } from '@/lib/layout/build-deck';
import { getTemplateById } from '@/lib/templates';

describe('PPTX export', () => {
  it('generates a valid PPTX package with slides', async () => {
    const deck = await createExportFixtureDeck();

    const buffer = await exportPptx(deck);
    const zip = await JSZip.loadAsync(buffer);
    const slideFiles = Object.keys(zip.files).filter((fileName) =>
      /^ppt\/slides\/slide\d+\.xml$/.test(fileName)
    );
    const firstSlideXml = await zip.file('ppt/slides/slide1.xml')?.async('text');
    const notesFiles = Object.keys(zip.files).filter((fileName) =>
      /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(fileName)
    );

    expect(buffer.length).toBeGreaterThan(1000);
    expect(buffer.subarray(0, 2).toString()).toBe('PK');
    expect(zip.file('ppt/presentation.xml')).toBeTruthy();
    expect(deck.slides).toHaveLength(10);
    expect(slideFiles).toHaveLength(deck.slides.length);
    expect(firstSlideXml).toContain(deck.slides[0].title);
    expect(notesFiles.length).toBeGreaterThan(0);
  });

  it('embeds data URL image elements as PPTX media', async () => {
    const deck = await createImageFixtureDeck();
    const buffer = await exportPptx(deck);
    const zip = await JSZip.loadAsync(buffer);
    const mediaFiles = Object.keys(zip.files).filter((fileName) =>
      fileName.startsWith('ppt/media/')
    );

    expect(mediaFiles.length).toBeGreaterThan(0);
  });
});

describe('PDF preview export', () => {
  it('renders a printable HTML preview from Deck JSON', async () => {
    const deck = await createExportFixtureDeck();
    const html = renderDeckPreviewHtml(deck);

    expect(html).toContain('@page { size: 13.333in 7.5in; margin: 0; }');
    expect(deck.slides).toHaveLength(10);
    expect(html.match(/class="slide"/g)).toHaveLength(deck.slides.length);
    expect(html).toContain(deck.slides[0].title);
    expect(html).toContain('left:');
    expect(html).toContain('page-break-after: always');
    expect(html).toContain('• ');
    expect(html).toContain("font-family:'Microsoft YaHei', Arial, sans-serif");
    expect(html).not.toContain('font-family:"Microsoft YaHei"');
  });

  it('renders data URL image elements in the printable HTML preview', async () => {
    const deck = await createImageFixtureDeck();
    const html = renderDeckPreviewHtml(deck);

    expect(html).toContain('class="element image-element"');
    expect(html).toContain(PIXEL_PNG_DATA_URL);
    expect(html).toContain('object-fit:contain');
  });

  it('generates a PDF buffer when Playwright Chromium is installed', async () => {
    const deck = await createExportFixtureDeck();
    const buffer = await exportPdf(deck).catch((error: unknown) => {
      if (isMissingPlaywrightBrowser(error)) {
        console.warn('Skipping PDF binary assertion because Playwright Chromium is not installed.');
        return null;
      }

      throw error;
    });

    if (!buffer) {
      return;
    }

    expect(buffer.length).toBeGreaterThan(1000);
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('generates a PDF buffer from a protected preview URL', async () => {
    const deck = await createExportFixtureDeck();
    const previewUrl = `data:text/html;charset=utf-8,${encodeURIComponent(
      renderDeckPreviewHtml(deck)
    )}`;
    const buffer = await exportPdf(deck, { previewUrl }).catch((error: unknown) => {
      if (isMissingPlaywrightBrowser(error)) {
        console.warn('Skipping PDF preview URL assertion because Playwright Chromium is not installed.');
        return null;
      }

      throw error;
    });

    if (!buffer) {
      return;
    }

    expect(buffer.length).toBeGreaterThan(1000);
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
  });
});

async function createExportFixtureDeck(): Promise<Deck> {
  const provider = new MockAIProvider();
  const slideContent = await provider.generateJson({
    systemPrompt: '',
    userPrompt: '',
    schemaName: 'SlideContentList',
    schema: slideContentListSchema
  });
  const { deck } = buildDeck({
    projectId: 'project_export',
    title: '新能源汽车行业趋势分析',
    template: getTemplateById('business-report'),
    slides: slideContent
  });

  return deck;
}

async function createImageFixtureDeck(): Promise<Deck> {
  const deck = await createExportFixtureDeck();
  const firstSlide = deck.slides[0];
  const source = firstSlide.elements[0];

  return {
    ...deck,
    slides: [
      {
        ...firstSlide,
        elements: [
          {
            id: 'image_1',
            type: 'image',
            assetId: 'asset_image_1',
            src: PIXEL_PNG_DATA_URL,
            alt: 'uploaded.png',
            fit: 'contain',
            x: source.x,
            y: source.y,
            w: source.w,
            h: source.h,
            zIndex: source.zIndex
          },
          ...firstSlide.elements.slice(1)
        ]
      },
      ...deck.slides.slice(1)
    ]
  };
}

const PIXEL_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';

function isMissingPlaywrightBrowser(error: unknown) {
  return (
    error instanceof Error &&
    error.message.includes('Executable doesn\'t exist')
  );
}
