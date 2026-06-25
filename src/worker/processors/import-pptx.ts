import {
  importPptx,
  type ImportPptxResult
} from '@/lib/import/pptx-import';

export type ImportPptxProcessorInput = {
  projectId: string;
  title: string;
  templateId: string;
  fileName: string;
  buffer: Buffer;
};

export async function importPptxProcessor(
  input: ImportPptxProcessorInput
): Promise<ImportPptxResult> {
  return importPptx(input);
}
