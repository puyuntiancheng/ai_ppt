import { beforeEach, describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { readFileSync } from 'node:fs';
import * as projectsRoute from '@/app/api/projects/route';
import * as projectRoute from '@/app/api/projects/[id]/route';
import * as projectOutlineRoute from '@/app/api/projects/[id]/outline/route';
import * as outlineRoute from '@/app/api/ai/outline/route';
import * as deckJobRoute from '@/app/api/ai/deck/route';
import * as slideJobRoute from '@/app/api/ai/slide/route';
import * as jobRoute from '@/app/api/jobs/[id]/route';
import * as deckRoute from '@/app/api/decks/[id]/route';
import * as uploadRoute from '@/app/api/assets/upload/route';
import * as assetContentRoute from '@/app/api/assets/[id]/content/route';
import * as exportPptxRoute from '@/app/api/export/pptx/route';
import * as exportPdfRoute from '@/app/api/export/pdf/route';
import * as healthRoute from '@/app/api/health/route';
import * as importPptxRoute from '@/app/api/import/pptx/route';
import {
  SLIDE_HEIGHT_IN,
  SLIDE_WIDTH_IN,
  deckSchema,
  type Deck
} from '@/lib/deck/schema';
import { exportPptx } from '@/lib/export/pptx';
import { getMemoryStore } from '@/lib/runtime/memory-store';
import { getTemplateById } from '@/lib/templates';

const userHeaders = {
  'content-type': 'application/json',
  'x-user-id': 'user_api'
};

process.env.RUNTIME_STORE = 'memory';

function jsonRequest(path: string, body: unknown, headers?: Record<string, string>) {
  return new Request(`http://localhost${path}`, {
    method: 'POST',
    headers: {
      ...userHeaders,
      ...headers
    },
    body: JSON.stringify(body)
  });
}

async function readJson(response: Response) {
  return (await response.json()) as Record<string, any>;
}

describe('API flow route handlers', () => {
  beforeEach(() => {
    getMemoryStore().reset();
  });

  it('keeps health check public', async () => {
    const response = healthRoute.GET();
    const body = await readJson(response);

    expect(response.status).toBe(200);
    expect(body.status).toBe('ok');
  });

  it('creates a project, generates outline and deck, then patches with revision checks', async () => {
    const createProjectResponse = await projectsRoute.POST(
      jsonRequest('/api/projects', {
        title: '新能源汽车行业趋势分析',
        templateId: 'business-report'
      })
    );
    const createProjectBody = await readJson(createProjectResponse);
    const projectId = createProjectBody.project.id as string;

    expect(createProjectResponse.status).toBe(200);
    expect(projectId).toBeTruthy();

    const outlineResponse = await outlineRoute.POST(
      jsonRequest(
        '/api/ai/outline',
        {
          projectId,
          topic: '新能源汽车',
          pageCount: 10,
          language: 'zh-CN',
          assetIds: []
        },
        { 'idempotency-key': 'outline-key' }
      )
    );
    const repeatOutlineResponse = await outlineRoute.POST(
      jsonRequest(
        '/api/ai/outline',
        {
          projectId,
          topic: '新能源汽车',
          pageCount: 10,
          language: 'zh-CN',
          assetIds: []
        },
        { 'idempotency-key': 'outline-key' }
      )
    );
    const outlineBody = await readJson(outlineResponse);
    const repeatOutlineBody = await readJson(repeatOutlineResponse);

    expect(outlineBody.jobId).toBe(repeatOutlineBody.jobId);

    const outlineJobResponse = await jobRoute.GET(
      new Request('http://localhost/api/jobs/job', { headers: userHeaders }),
      { params: { id: outlineBody.jobId as string } }
    );
    const outlineJobBody = await readJson(outlineJobResponse);
    const outline = outlineJobBody.job.output.outline;

    expect(outlineJobBody.job.status).toBe('SUCCEEDED');

    const deckJobResponse = await deckJobRoute.POST(
      jsonRequest('/api/ai/deck', {
        projectId,
        templateId: 'business-report',
        outline
      })
    );
    const deckJobBody = await readJson(deckJobResponse);
    const deckJobReadResponse = await jobRoute.GET(
      new Request('http://localhost/api/jobs/job', { headers: userHeaders }),
      { params: { id: deckJobBody.jobId as string } }
    );
    const deckJobReadBody = await readJson(deckJobReadResponse);
    const deckId = deckJobReadBody.job.output.deckId as string;

    expect(deckJobReadBody.job.status).toBe('SUCCEEDED');

    const deckReadResponse = await deckRoute.GET(
      new Request('http://localhost/api/decks/deck', { headers: userHeaders }),
      { params: { id: deckId } }
    );
    const deckReadBody = await readJson(deckReadResponse);
    const deck = deckReadBody.deck;

    expect(deckReadBody.revision).toBe(1);
    expect(deck.slides.length).toBeGreaterThanOrEqual(8);
    expect(deck.slides.length).toBeLessThanOrEqual(12);

    const editedDeck = {
      ...deck,
      slides: [
        {
          ...deck.slides[0],
          title: '编辑后的标题'
        },
        ...deck.slides.slice(1)
      ]
    };
    const patchResponse = await deckRoute.PATCH(
      jsonRequest('/api/decks/deck', {
        baseRevision: 1,
        deck: editedDeck
      }),
      { params: { id: deckId } }
    );
    const patchBody = await readJson(patchResponse);

    expect(patchBody.revision).toBe(2);

    const conflictResponse = await deckRoute.PATCH(
      jsonRequest('/api/decks/deck', {
        baseRevision: 1,
        deck: editedDeck
      }),
      { params: { id: deckId } }
    );
    const conflictBody = await readJson(conflictResponse);

    expect(conflictResponse.status).toBe(409);
    expect(conflictBody.error.code).toBe('REVISION_CONFLICT');

    const exportResponse = await exportPptxRoute.POST(
      jsonRequest(
        '/api/export/pptx',
        {
          deckId
        },
        { 'idempotency-key': 'export-key' }
      )
    );
    const repeatExportResponse = await exportPptxRoute.POST(
      jsonRequest(
        '/api/export/pptx',
        {
          deckId
        },
        { 'idempotency-key': 'export-key' }
      )
    );
    const exportBody = await readJson(exportResponse);
    const repeatExportBody = await readJson(repeatExportResponse);

    expect(exportResponse.status).toBe(200);
    expect(exportBody.jobId).toBe(repeatExportBody.jobId);

    const exportJobResponse = await jobRoute.GET(
      new Request('http://localhost/api/jobs/job', { headers: userHeaders }),
      { params: { id: exportBody.jobId as string } }
    );
    const exportJobBody = await readJson(exportJobResponse);
    const exportOutput = exportJobBody.job.output;

    expect(exportJobBody.job.status).toBe('SUCCEEDED');
    expect(exportOutput.assetId).toBeTruthy();
    expect(exportOutput.fileName).toContain('.pptx');

    const exportContentResponse = await assetContentRoute.GET(
      new Request('http://localhost/api/assets/asset/content', {
        headers: userHeaders
      }),
      { params: { id: exportOutput.assetId as string } }
    );
    const exportBuffer = Buffer.from(await exportContentResponse.arrayBuffer());

    expect(exportContentResponse.status).toBe(200);
    expect(exportContentResponse.headers.get('content-type')).toBe(
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    );
    expect(exportContentResponse.headers.get('content-disposition')).toContain(
      'attachment'
    );
    expect(exportBuffer.subarray(0, 2).toString()).toBe('PK');
  });

  it('archives deleted projects so they no longer appear in the project list', async () => {
    const createProjectResponse = await projectsRoute.POST(
      jsonRequest('/api/projects', {
        title: '可删除项目',
        templateId: 'business-report'
      })
    );
    const createProjectBody = await readJson(createProjectResponse);
    const projectId = createProjectBody.project.id as string;

    expect(createProjectResponse.status).toBe(200);

    const deleteResponse = await projectRoute.DELETE(
      new Request(`http://localhost/api/projects/${projectId}`, {
        method: 'DELETE',
        headers: userHeaders
      }),
      { params: { id: projectId } }
    );
    const deleteBody = await readJson(deleteResponse);

    expect(deleteResponse.status).toBe(200);
    expect(deleteBody.project.status).toBe('ARCHIVED');

    const listResponse = await projectsRoute.GET(
      new Request('http://localhost/api/projects', { headers: userHeaders })
    );
    const listBody = await readJson(listResponse);

    expect(listBody.items).toEqual(
      expect.not.arrayContaining([expect.objectContaining({ id: projectId })])
    );
  });

  it('imports a PPTX file into an editable deck', async () => {
    const pptxBuffer = await exportPptx(createPptxImportFixtureDeck('project_api_import_source'));
    const formData = new FormData();
    formData.set('title', 'Imported API PPTX');
    formData.set('templateId', 'business-report');
    formData.set(
      'file',
      new Blob([toArrayBuffer(pptxBuffer)], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      }),
      'api-import.pptx'
    );

    const importResponse = await importPptxRoute.POST(
      new Request('http://localhost/api/import/pptx', {
        method: 'POST',
        headers: {
          'idempotency-key': 'import-pptx-key',
          'x-user-id': 'user_api'
        },
        body: formData
      })
    );
    const importBody = await readJson(importResponse);

    expect(importResponse.status).toBe(200);
    expect(importBody.project.id).toBeTruthy();
    expect(importBody.jobId).toBeTruthy();

    const importJobResponse = await jobRoute.GET(
      new Request('http://localhost/api/jobs/job', { headers: userHeaders }),
      { params: { id: importBody.jobId as string } }
    );
    const importJobBody = await readJson(importJobResponse);
    const deckId = importJobBody.job.output.deckId as string;

    expect(importJobBody.job.status).toBe('SUCCEEDED');
    expect(deckId).toBeTruthy();

    const deckReadResponse = await deckRoute.GET(
      new Request('http://localhost/api/decks/deck', { headers: userHeaders }),
      { params: { id: deckId } }
    );
    const deckReadBody = await readJson(deckReadResponse);
    const importedText = deckReadBody.deck.slides
      .flatMap((slide: any) => slide.elements)
      .filter((element: any) => element.type === 'text')
      .map((element: any) => element.text)
      .join('\n');

    expect(deckReadResponse.status).toBe(200);
    expect(deckReadBody.deck.title).toBe('Imported API PPTX');
    expect(deckReadBody.deck.slides).toHaveLength(1);
    expect(importedText).toContain('API import keeps text editable');
  });

  it('returns NOT_FOUND when export targets are unavailable', async () => {
    const pptxResponse = await exportPptxRoute.POST(
      jsonRequest('/api/export/pptx', {
        deckId: 'deck_missing'
      })
    );
    const pptxBody = await readJson(pptxResponse);

    expect(pptxResponse.status).toBe(404);
    expect(pptxBody.error.code).toBe('NOT_FOUND');
    expect(pptxBody.error.message).toBe('Deck does not exist');

    const pdfResponse = await exportPdfRoute.POST(
      jsonRequest('/api/export/pdf', {
        deckId: 'deck_missing'
      })
    );
    const pdfBody = await readJson(pdfResponse);

    expect(pdfResponse.status).toBe(404);
    expect(pdfBody.error.code).toBe('NOT_FOUND');
    expect(pdfBody.error.message).toBe('Deck does not exist');
  });

  it('returns NOT_FOUND when polling an unavailable job', async () => {
    const response = await jobRoute.GET(
      new Request('http://localhost/api/jobs/job_missing', {
        headers: userHeaders
      }),
      { params: { id: 'job_missing' } }
    );
    const body = await readJson(response);

    expect(response.status).toBe(404);
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.error.message).toBe('任务不存在');
  });

  for (const fixture of [
    {
      label: 'TXT',
      name: 'sample.txt',
      mimeType: 'text/plain',
      buffer: () => Buffer.from('这是一份用于生成大纲的 TXT 资料', 'utf8')
    },
    {
      label: 'DOCX',
      name: 'sample.docx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: () => createDocxBuffer('这是一份用于生成大纲的 DOCX 资料')
    },
    {
      label: 'PDF',
      name: 'sample.pdf',
      mimeType: 'application/pdf',
      buffer: () => readFileSync('node_modules/pdf-parse/test/data/01-valid.pdf')
    }
  ]) {
    it(`uploads a ${fixture.label} document and uses it for outline generation`, async () => {
      const createProjectResponse = await projectsRoute.POST(
        jsonRequest('/api/projects', {
          title: `${fixture.label} 资料生成项目`,
          templateId: 'business-report'
        })
      );
      const createProjectBody = await readJson(createProjectResponse);
      const projectId = createProjectBody.project.id as string;
      const formData = new FormData();
      formData.set('projectId', projectId);
      formData.set('type', 'DOCUMENT');
      formData.set(
        'file',
        new Blob([await fixture.buffer()], {
          type: fixture.mimeType
        }),
        fixture.name
      );

      const uploadResponse = await uploadRoute.POST(
        new Request('http://localhost/api/assets/upload', {
          method: 'POST',
          headers: {
            'x-user-id': 'user_api'
          },
          body: formData
        })
      );
      const uploadBody = await readJson(uploadResponse);

      expect(uploadResponse.status).toBe(200);
      expect(uploadBody.asset.type).toBe('DOCUMENT');
      expect(uploadBody.parseJobId).toBeTruthy();

      const assetContentResponse = await assetContentRoute.GET(
        new Request('http://localhost/api/assets/asset/content', {
          headers: {
            'x-user-id': 'user_api'
          }
        }),
        { params: { id: uploadBody.asset.id as string } }
      );

      expect(assetContentResponse.status).toBe(200);

      const outlineResponse = await outlineRoute.POST(
        jsonRequest('/api/ai/outline', {
          projectId,
          topic: '基于资料生成',
          pageCount: 10,
          language: 'zh-CN',
          assetIds: [uploadBody.asset.id]
        })
      );
      const outlineBody = await readJson(outlineResponse);

      expect(outlineResponse.status).toBe(200);
      expect(outlineBody.jobId).toBeTruthy();
    });
  }

  it('rejects unsupported document uploads with a clear validation error', async () => {
    const createProjectResponse = await projectsRoute.POST(
      jsonRequest('/api/projects', {
        title: '不支持格式上传项目',
        templateId: 'business-report'
      })
    );
    const createProjectBody = await readJson(createProjectResponse);
    const formData = new FormData();
    formData.set('projectId', createProjectBody.project.id as string);
    formData.set('type', 'DOCUMENT');
    formData.set(
      'file',
      new Blob([Buffer.from('not supported', 'utf8')], {
        type: 'application/octet-stream'
      }),
      'sample.exe'
    );

    const uploadResponse = await uploadRoute.POST(
      new Request('http://localhost/api/assets/upload', {
        method: 'POST',
        headers: {
          'x-user-id': 'user_api'
        },
        body: formData
      })
    );
    const uploadBody = await readJson(uploadResponse);

    expect(uploadResponse.status).toBe(400);
    expect(uploadBody.error.code).toBe('VALIDATION_ERROR');
    expect(uploadBody.error.message).toContain('Unsupported document type');
  });

  it('rejects oversized uploads with a clear validation error', async () => {
    const formData = new FormData();
    formData.set('type', 'IMAGE');
    formData.set(
      'file',
      new Blob([Buffer.alloc(10 * 1024 * 1024 + 1)], {
        type: 'image/png'
      }),
      'too-large.png'
    );

    const uploadResponse = await uploadRoute.POST(
      new Request('http://localhost/api/assets/upload', {
        method: 'POST',
        headers: {
          'x-user-id': 'user_api'
        },
        body: formData
      })
    );
    const uploadBody = await readJson(uploadResponse);

    expect(uploadResponse.status).toBe(400);
    expect(uploadBody.error.code).toBe('VALIDATION_ERROR');
    expect(uploadBody.error.message).toContain('Image exceeds 10 MB');
  });

  it('marks empty document parsing failed without blocking topic-only outline generation', async () => {
    const createProjectResponse = await projectsRoute.POST(
      jsonRequest('/api/projects', {
        title: '空文档上传项目',
        templateId: 'business-report'
      })
    );
    const createProjectBody = await readJson(createProjectResponse);
    const projectId = createProjectBody.project.id as string;
    const formData = new FormData();
    formData.set('projectId', projectId);
    formData.set('type', 'DOCUMENT');
    formData.set(
      'file',
      new Blob([Buffer.from('', 'utf8')], {
        type: 'text/plain'
      }),
      'empty.txt'
    );

    const uploadResponse = await uploadRoute.POST(
      new Request('http://localhost/api/assets/upload', {
        method: 'POST',
        headers: {
          'x-user-id': 'user_api'
        },
        body: formData
      })
    );
    const uploadBody = await readJson(uploadResponse);

    expect(uploadResponse.status).toBe(200);
    expect(uploadBody.parseJobId).toBeTruthy();

    const parseJobResponse = await jobRoute.GET(
      new Request('http://localhost/api/jobs/job', { headers: userHeaders }),
      { params: { id: uploadBody.parseJobId as string } }
    );
    const parseJobBody = await readJson(parseJobResponse);

    expect(parseJobBody.job.status).toBe('FAILED');
    expect(parseJobBody.job.error.code).toBe('DOCUMENT_PARSE_FAILED');
    expect(parseJobBody.job.error.message).toContain('Document text is empty');

    const withFailedAssetResponse = await outlineRoute.POST(
      jsonRequest('/api/ai/outline', {
        projectId,
        topic: '基于失败资料生成',
        pageCount: 10,
        language: 'zh-CN',
        assetIds: [uploadBody.asset.id]
      })
    );
    const withFailedAssetBody = await readJson(withFailedAssetResponse);

    expect(withFailedAssetResponse.status).toBe(409);
    expect(withFailedAssetBody.error.code).toBe('DOCUMENT_NOT_PARSED');

    const topicOnlyResponse = await outlineRoute.POST(
      jsonRequest('/api/ai/outline', {
        projectId,
        topic: '不依赖失败资料的主题生成',
        pageCount: 10,
        language: 'zh-CN',
        assetIds: []
      })
    );
    const topicOnlyBody = await readJson(topicOnlyResponse);

    expect(topicOnlyResponse.status).toBe(200);
    expect(topicOnlyBody.jobId).toBeTruthy();
  });

  it('returns DOCUMENT_NOT_PARSED when document context is unavailable', async () => {
    const createProjectResponse = await projectsRoute.POST(
      jsonRequest('/api/projects', {
        title: '无效资料项目',
        templateId: 'business-report'
      })
    );
    const createProjectBody = await readJson(createProjectResponse);
    const outlineResponse = await outlineRoute.POST(
      jsonRequest('/api/ai/outline', {
        projectId: createProjectBody.project.id,
        topic: '基于资料生成',
        pageCount: 10,
        language: 'zh-CN',
        assetIds: ['asset_missing']
      })
    );
    const outlineBody = await readJson(outlineResponse);

    expect(outlineResponse.status).toBe(409);
    expect(outlineBody.error.code).toBe('DOCUMENT_NOT_PARSED');
  });

  it('persists a structured outline and regenerates exactly one slide', async () => {
    const createResponse = await projectsRoute.POST(
      jsonRequest('/api/projects', {
        title: 'Quark P0 flow',
        templateId: 'product-proposal'
      })
    );
    const created = await readJson(createResponse);
    const projectId = created.project.id as string;
    const outlineResponse = await outlineRoute.POST(
      jsonRequest('/api/ai/outline', {
        projectId,
        topic: 'P0 workflow',
        pageCount: 4,
        language: 'zh-CN',
        assetIds: []
      })
    );
    const outlineJob = await readJson(
      await jobRoute.GET(
        new Request('http://localhost/api/jobs', { headers: userHeaders }),
        { params: { id: (await readJson(outlineResponse)).jobId } }
      )
    );
    const outline = outlineJob.job.output.outline;
    const saveOutlineResponse = await projectOutlineRoute.PUT(
      jsonRequest(`/api/projects/${projectId}/outline`, {
        outline,
        templateId: 'product-proposal'
      }),
      { params: { id: projectId } }
    );

    expect(saveOutlineResponse.status).toBe(200);
    const deckJobResponse = await deckJobRoute.POST(
      jsonRequest('/api/ai/deck', {
        projectId,
        templateId: 'product-proposal',
        outline
      })
    );
    const deckJob = await readJson(
      await jobRoute.GET(
        new Request('http://localhost/api/jobs', { headers: userHeaders }),
        { params: { id: (await readJson(deckJobResponse)).jobId } }
      )
    );
    const deckId = deckJob.job.output.deckId as string;
    const before = await readJson(
      await deckRoute.GET(
        new Request('http://localhost/api/decks', { headers: userHeaders }),
        { params: { id: deckId } }
      )
    );
    const targetSlide = before.deck.slides[1];
    const slideJobResponse = await slideJobRoute.POST(
      jsonRequest('/api/ai/slide', {
        deckId,
        slideId: targetSlide.id,
        baseRevision: before.deck.revision,
        operation: 'relayout',
        targetLayout: 'summary'
      })
    );
    const slideJob = await readJson(
      await jobRoute.GET(
        new Request('http://localhost/api/jobs', { headers: userHeaders }),
        { params: { id: (await readJson(slideJobResponse)).jobId } }
      )
    );
    const after = await readJson(
      await deckRoute.GET(
        new Request('http://localhost/api/decks', { headers: userHeaders }),
        { params: { id: deckId } }
      )
    );
    const project = await readJson(
      await projectRoute.GET(
        new Request('http://localhost/api/projects', { headers: userHeaders }),
        { params: { id: projectId } }
      )
    );

    expect(slideJob.job.status).toBe('SUCCEEDED');
    expect(after.deck.revision).toBe(before.deck.revision + 1);
    expect(after.deck.slides[1].layout).toBe('summary');
    expect(after.deck.slides[0]).toEqual(before.deck.slides[0]);
    expect(project.project).toMatchObject({ templateId: 'product-proposal', outline });
  });
});

function createPptxImportFixtureDeck(projectId: string): Deck {
  const template = getTemplateById('business-report');
  const now = '2026-01-01T00:00:00.000Z';

  return deckSchema.parse({
    id: `deck_${projectId}`,
    projectId,
    title: 'API Import Source',
    revision: 1,
    schemaVersion: 1,
    size: {
      width: SLIDE_WIDTH_IN,
      height: SLIDE_HEIGHT_IN
    },
    theme: template.theme,
    slides: [
      {
        id: 'slide_import_1',
        index: 0,
        title: 'API Import Slide',
        layout: 'title-body',
        background: {
          type: 'solid',
          color: '#FFFFFF'
        },
        elements: [
          {
            id: 'title_import_1',
            type: 'text',
            role: 'title',
            text: 'API Import Slide',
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
            id: 'body_import_1',
            type: 'text',
            role: 'body',
            text: 'API import keeps text editable',
            x: 0.9,
            y: 1.6,
            w: 6.2,
            h: 1.2,
            fontSize: 18,
            color: '#334155',
            zIndex: 2
          }
        ]
      }
    ],
    createdAt: now,
    updatedAt: now
  });
}

function toArrayBuffer(buffer: Buffer) {
  const arrayBuffer = new ArrayBuffer(buffer.byteLength);
  new Uint8Array(arrayBuffer).set(buffer);
  return arrayBuffer;
}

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
