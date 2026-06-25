import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import { MockAIProvider } from '@/lib/ai/mock-provider';
import { outlineSchema, slideContentListSchema } from '@/lib/ai/schemas';
import { exportPdf } from '@/lib/export/pdf';
import { exportPptx } from '@/lib/export/pptx';
import { buildDeck } from '@/lib/layout/build-deck';
import { getTemplateById } from '@/lib/templates';

const PPTX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const outputRoot =
  process.env.ACCEPTANCE_OUTPUT_DIR ??
  path.join(process.cwd(), 'artifacts', 'acceptance', timestampSlug(new Date()));

const provider = new MockAIProvider();
const outline = await provider.generateJson({
  systemPrompt: '',
  userPrompt: 'Target page count: 10',
  schemaName: 'Outline',
  schema: outlineSchema
});
const slideContent = await provider.generateJson({
  systemPrompt: '',
  userPrompt: JSON.stringify(outline),
  schemaName: 'SlideContentList',
  schema: slideContentListSchema
});
const { deck, warnings } = buildDeck({
  projectId: 'acceptance_project',
  title: 'AI PPT MVP 发布验收样本',
  template: getTemplateById('business-report'),
  slides: slideContent
});

const pptxBuffer = await exportPptx(deck);
const pdfBuffer = await exportPdf(deck);
const pptxSlideCount = await countPptxSlides(pptxBuffer);
const pdfPageCount = countPdfPages(pdfBuffer);

if (pptxSlideCount !== deck.slides.length) {
  throw new Error(
    `PPTX slide count mismatch: expected ${deck.slides.length}, got ${pptxSlideCount}`
  );
}

if (pdfPageCount !== deck.slides.length) {
  throw new Error(
    `PDF page count mismatch: expected ${deck.slides.length}, got ${pdfPageCount}`
  );
}

const pptxFileName = 'ai-ppt-mvp-acceptance.pptx';
const pdfFileName = 'ai-ppt-mvp-acceptance.pdf';
const manifestFileName = 'manifest.json';

await mkdir(outputRoot, { recursive: true });
await writeFile(path.join(outputRoot, pptxFileName), pptxBuffer);
await writeFile(path.join(outputRoot, pdfFileName), pdfBuffer);
await writeFile(
  path.join(outputRoot, manifestFileName),
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      deck: {
        id: deck.id,
        title: deck.title,
        revision: deck.revision,
        slideCount: deck.slides.length,
        template: deck.theme.name,
        size: deck.size
      },
      files: [
        {
          fileName: pptxFileName,
          mimeType: PPTX_MIME_TYPE,
          size: pptxBuffer.length,
          automatedChecks: {
            zipHeader: pptxBuffer.subarray(0, 2).toString('ascii') === 'PK',
            slideCount: pptxSlideCount
          },
          manualAcceptance: [
            'Open in Microsoft PowerPoint without repair prompts.',
            'Open the same file in WPS without repair prompts.',
            'Check title/body/image-placeholder positions across all slides.'
          ]
        },
        {
          fileName: pdfFileName,
          mimeType: 'application/pdf',
          size: pdfBuffer.length,
          automatedChecks: {
            fileHeader: pdfBuffer.subarray(0, 8).toString('ascii'),
            pageCount: pdfPageCount
          },
          manualAcceptance: [
            'Confirm the PDF has the same page count as deck slides.',
            'Check that each page is readable and not blank.'
          ]
        }
      ],
      layoutWarnings: warnings
    },
    null,
    2
  )
);

console.log(`Acceptance samples generated in ${outputRoot}`);
console.log(`- ${pptxFileName} (${pptxBuffer.length} bytes, ${pptxSlideCount} slides)`);
console.log(`- ${pdfFileName} (${pdfBuffer.length} bytes, ${pdfPageCount} pages)`);
console.log(`- ${manifestFileName}`);

function timestampSlug(date: Date) {
  return date.toISOString().replace(/[:.]/g, '-');
}

async function countPptxSlides(buffer: Buffer) {
  const zip = await JSZip.loadAsync(buffer);

  return Object.keys(zip.files).filter((fileName) =>
    /^ppt\/slides\/slide\d+\.xml$/.test(fileName)
  ).length;
}

function countPdfPages(buffer: Buffer) {
  const content = buffer.toString('latin1');

  return content.match(/\/Type\s*\/Page\b/g)?.length ?? 0;
}
