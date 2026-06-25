import type { Deck } from '@/lib/deck/schema';
import { exportPptx } from '@/lib/export/pptx';

export const PPTX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.presentationml.presentation';

export type ExportPptxProcessorInput = {
  deck: Deck;
};

export type ExportPptxProcessorResult = {
  buffer: Buffer;
  mimeType: typeof PPTX_MIME_TYPE;
  size: number;
};

export async function exportPptxProcessor(
  input: ExportPptxProcessorInput
): Promise<ExportPptxProcessorResult> {
  const buffer = await exportPptx(input.deck);

  return {
    buffer,
    mimeType: PPTX_MIME_TYPE,
    size: buffer.length
  };
}
