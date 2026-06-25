import mammoth from 'mammoth';
import pdfParse from 'pdf-parse/lib/pdf-parse.js';

export type ExtractDocumentTextInput = {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
};

export type ExtractDocumentTextResult = {
  text: string;
  charCount: number;
};

const MAX_DOCUMENT_CHARS = 80000;

export async function extractDocumentText(
  input: ExtractDocumentTextInput
): Promise<ExtractDocumentTextResult> {
  const extension = input.fileName.split('.').pop()?.toLowerCase();
  let text: string;

  if (input.mimeType === 'text/plain' || extension === 'txt') {
    text = decodeText(input.buffer);
  } else if (
    input.mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    extension === 'docx'
  ) {
    const result = await mammoth.extractRawText({ buffer: input.buffer });
    text = result.value;
  } else if (input.mimeType === 'application/pdf' || extension === 'pdf') {
    const result = await pdfParse(input.buffer);
    text = result.text;
  } else {
    throw new Error(`Unsupported document type: ${input.mimeType}`);
  }

  const cleaned = normalizeExtractedText(text).slice(0, MAX_DOCUMENT_CHARS);

  if (!cleaned) {
    throw new Error('Document text is empty');
  }

  return {
    text: cleaned,
    charCount: cleaned.length
  };
}

export function summarizeText(text: string, maxChars = 1200) {
  const normalized = normalizeExtractedText(text);
  return normalized.length > maxChars
    ? `${normalized.slice(0, maxChars - 3)}...`
    : normalized;
}

function decodeText(buffer: Buffer) {
  const utf8 = buffer.toString('utf8').replace(/^\uFEFF/, '');

  if (utf8.includes('\uFFFD')) {
    return buffer.toString('latin1');
  }

  return utf8;
}

function normalizeExtractedText(text: string) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
