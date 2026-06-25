import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { readFileSync } from 'node:fs';
import { extractDocumentText } from '@/lib/documents/extract-text';

describe('document text extraction', () => {
  it('extracts TXT content', async () => {
    const result = await extractDocumentText({
      fileName: 'sample.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('第一段内容\n第二段内容', 'utf8')
    });

    expect(result.text).toContain('第一段内容');
    expect(result.charCount).toBeGreaterThan(0);
  });

  it('extracts DOCX content', async () => {
    const buffer = await createDocxBuffer('DOCX 文档内容');
    const result = await extractDocumentText({
      fileName: 'sample.docx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer
    });

    expect(result.text).toContain('DOCX 文档内容');
  });

  it('extracts PDF content', async () => {
    const buffer = readFileSync('node_modules/pdf-parse/test/data/01-valid.pdf');
    const result = await extractDocumentText({
      fileName: 'sample.pdf',
      mimeType: 'application/pdf',
      buffer
    });

    expect(result.text).toContain('Trace-based Just-in-Time');
  });
});

async function createDocxBuffer(text: string) {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
    </Types>`
  );
  zip.folder('_rels')?.file(
    '.rels',
    `<?xml version="1.0" encoding="UTF-8"?>
    <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
    </Relationships>`
  );
  zip.folder('word')?.file(
    'document.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p><w:r><w:t>${escapeXml(text)}</w:t></w:r></w:p>
      </w:body>
    </w:document>`
  );

  return Buffer.from(await zip.generateAsync({ type: 'uint8array' }));
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
