import {
  extractDocumentText,
  summarizeText,
  type ExtractDocumentTextInput
} from '@/lib/documents/extract-text';

export type ParseDocumentProcessorResult = {
  text: string;
  summaryText: string;
  charCount: number;
};

export async function parseDocumentProcessor(
  input: ExtractDocumentTextInput
): Promise<ParseDocumentProcessorResult> {
  const extracted = await extractDocumentText(input);

  return {
    text: extracted.text,
    summaryText: summarizeText(extracted.text),
    charCount: extracted.charCount
  };
}
