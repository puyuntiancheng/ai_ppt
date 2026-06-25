import type { Deck } from '@/lib/deck/schema';
import { exportPdf, PDF_MIME_TYPE } from '@/lib/export/pdf';

export type ExportPdfProcessorInput = {
  deck: Deck;
  previewUrl?: string;
};

export type ExportPdfProcessorResult = {
  buffer: Buffer;
  mimeType: typeof PDF_MIME_TYPE;
  size: number;
};

export async function exportPdfProcessor(
  input: ExportPdfProcessorInput
): Promise<ExportPdfProcessorResult> {
  const buffer = await exportPdf(input.deck, { previewUrl: input.previewUrl });

  return {
    buffer,
    mimeType: PDF_MIME_TYPE,
    size: buffer.length
  };
}
