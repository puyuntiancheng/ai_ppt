import { z } from 'zod';
import { MockAIProvider } from '@/lib/ai/mock-provider';
import { outlineSchema, pageSpecListSchema, type Outline, type PageSpec } from '@/lib/ai/schemas';
import { deckSchema, type Deck } from '@/lib/deck/schema';
import { createId } from '@/lib/deck/utils';
import type { LayoutWarning } from '@/lib/layout/build-deck';
import { findTemplateByDeckTheme, getTemplateById } from '@/lib/templates';
import type { JobStatus, JobType } from '@/lib/jobs/types';
import {
  ACTIVE_JOB_STATUSES,
  assertActiveJobLimit,
  getActiveJobLimit
} from '@/lib/jobs/concurrency';
import type { ProjectRecord } from '@/lib/projects/types';
import type { AssetRecord, DocumentParseRecord } from '@/lib/assets/types';
import { parseDocumentProcessor } from '@/worker/processors/parse-document';
import { generateOutlineProcessor } from '@/worker/processors/generate-outline';
import { generateDeckProcessor } from '@/worker/processors/generate-deck';
import { generateSlideProcessor } from '@/worker/processors/generate-slide';
import { deckToPageSpecs, slideToPageSpec } from '@/lib/ai/page-spec';
import { exportPptxProcessor } from '@/worker/processors/export-pptx';
import { exportPdfProcessor } from '@/worker/processors/export-pdf';
import { importPptxProcessor } from '@/worker/processors/import-pptx';

export const DEFAULT_DEV_USER_ID = 'dev_user';

export const createProjectInputSchema = z.object({
  title: z.string().min(1),
  templateId: z.string().min(1).default('business-report')
});

export const patchProjectInputSchema = z.object({
  title: z.string().min(1)
});

export const projectOutlineInputSchema = z.object({
  outline: outlineSchema.refine(
    (outline) => outline.slides.length >= 4 && outline.slides.length <= 20,
    'Outline must contain 4 to 20 slides'
  ),
  templateId: z.string().min(1)
});

export const patchDeckInputSchema = z.object({
  baseRevision: z.number().int().positive(),
  deck: deckSchema
});

export const outlineJobInputSchema = z.object({
  projectId: z.string().min(1),
  topic: z.string().min(1),
  audience: z.string().optional(),
  pageCount: z.number().int().min(4).max(20).default(10),
  tone: z.string().optional(),
  language: z.enum(['zh-CN', 'en-US']).default('zh-CN'),
  assetIds: z.array(z.string()).default([])
});

export const deckJobInputSchema = z.object({
  projectId: z.string().min(1),
  templateId: z.string().min(1),
  outline: outlineSchema
});

export const slideJobInputSchema = z.object({
  deckId: z.string().min(1),
  slideId: z.string().min(1),
  baseRevision: z.number().int().positive(),
  operation: z.enum(['rewrite', 'shorten', 'expand', 'relayout']),
  instruction: z.string().trim().max(500).optional(),
  targetLayout: z
    .enum(['title-body', 'summary', 'two-column', 'image-text', 'section', 'cover', 'quote', 'blank'])
    .optional()
}).superRefine((input, context) => {
  if (input.operation === 'relayout' && !input.targetLayout) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['targetLayout'],
      message: 'targetLayout is required for relayout'
    });
  }
});

export const importPptxJobInputSchema = z.object({
  projectId: z.string().min(1),
  assetId: z.string().min(1),
  templateId: z.string().min(1),
  title: z.string().min(1)
});

export const exportPptxJobInputSchema = z.object({
  deckId: z.string().min(1)
});

export const exportPdfJobInputSchema = z.object({
  deckId: z.string().min(1)
});

export const uploadAssetInputSchema = z.object({
  projectId: z.string().optional(),
  type: z.enum(['IMAGE', 'DOCUMENT'])
});

export type JobRecord = {
  id: string;
  userId: string;
  projectId?: string;
  type: JobType;
  status: JobStatus;
  progress: number;
  inputJson: unknown;
  outputJson?: unknown;
  errorCode?: string;
  errorMessage?: string;
  attempts: number;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  finishedAt?: string;
};

export type DeckRecord = {
  id: string;
  projectId: string;
  revision: number;
  deckJson: Deck;
  pageSpecs?: PageSpec[];
  createdAt: string;
  updatedAt: string;
};

export type DeckVersionRecord = {
  id: string;
  projectId: string;
  reason: string;
  revision: number;
  deckJson: Deck;
  pageSpecs?: PageSpec[];
  createdAt: string;
};

export class RevisionConflictError extends Error {
  constructor(readonly serverRevision: number) {
    super('REVISION_CONFLICT');
  }
}

export class DocumentNotParsedError extends Error {
  constructor(readonly assetIds: string[]) {
    super('DOCUMENT_NOT_PARSED');
  }
}

export class MemoryStore {
  private readonly projects = new Map<string, ProjectRecord>();
  private readonly decks = new Map<string, DeckRecord>();
  private readonly jobs = new Map<string, JobRecord>();
  private readonly deckVersions: DeckVersionRecord[] = [];
  private readonly assets = new Map<string, AssetRecord>();
  private readonly documentParses = new Map<string, DocumentParseRecord>();
  private readonly objectStorage = new Map<string, Buffer>();
  private readonly aiProvider = new MockAIProvider();

  createProject(input: {
    userId: string;
    title: string;
    templateId: string;
  }): ProjectRecord {
    getTemplateById(input.templateId);
    const now = new Date().toISOString();
    const project: ProjectRecord = {
      id: createId('project'),
      userId: input.userId,
      title: input.title,
      templateId: input.templateId,
      status: 'DRAFT',
      currentDeckId: null,
      createdAt: now,
      updatedAt: now
    };

    this.projects.set(project.id, project);
    return project;
  }

  listProjects(userId: string) {
    return [...this.projects.values()]
      .filter((project) => project.userId === userId && project.status !== 'ARCHIVED')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getProject(projectId: string, userId: string) {
    const project = this.projects.get(projectId);

    if (!project || project.userId !== userId) {
      return null;
    }

    return project;
  }

  updateProjectTitle(projectId: string, userId: string, title: string) {
    const project = this.requireProject(projectId, userId);
    const updated = {
      ...project,
      title,
      updatedAt: new Date().toISOString()
    };
    this.projects.set(projectId, updated);
    return updated;
  }

  updateProjectOutline(projectId: string, userId: string, outline: Outline, templateId: string) {
    getTemplateById(templateId);
    const project = this.requireProject(projectId, userId);
    const updated = {
      ...project,
      templateId,
      outline: outlineSchema.parse(outline),
      updatedAt: new Date().toISOString()
    };
    this.projects.set(projectId, updated);
    return updated;
  }

  archiveProject(projectId: string, userId: string) {
    const project = this.requireProject(projectId, userId);
    const archived = {
      ...project,
      status: 'ARCHIVED' as const,
      updatedAt: new Date().toISOString()
    };
    this.projects.set(projectId, archived);
    return archived;
  }

  getDeck(deckId: string, userId: string) {
    const deck = this.decks.get(deckId);

    if (!deck) {
      return null;
    }

    const project = this.projects.get(deck.projectId);
    if (!project || project.userId !== userId) {
      return null;
    }

    return {
      ...deck.deckJson,
      revision: deck.revision
    };
  }

  patchDeck(input: { deckId: string; userId: string; baseRevision: number; deck: Deck }) {
    const current = this.decks.get(input.deckId);

    if (!current) {
      return null;
    }

    const project = this.projects.get(current.projectId);
    if (!project || project.userId !== input.userId) {
      return null;
    }

    if (current.revision !== input.baseRevision) {
      throw new RevisionConflictError(current.revision);
    }

    if (
      input.deck.id !== current.id ||
      input.deck.projectId !== current.projectId ||
      input.deck.schemaVersion !== 1
    ) {
      throw new Error('INVALID_DECK_SCHEMA');
    }

    const now = new Date().toISOString();
    const revision = input.baseRevision + 1;
    const deckJson = deckSchema.parse({
      ...input.deck,
      revision,
      updatedAt: now
    });
    const updated: DeckRecord = {
      ...current,
      revision,
      deckJson,
      pageSpecs: deckToPageSpecs(deckJson, current.pageSpecs),
      updatedAt: now
    };

    this.decks.set(current.id, updated);
    return {
      deckId: current.id,
      revision,
      savedAt: now
    };
  }

  async createOutlineJob(input: {
    userId: string;
    idempotencyKey?: string;
    payload: z.infer<typeof outlineJobInputSchema>;
  }) {
    const existing = this.findExistingJob(input.userId, input.idempotencyKey);
    if (existing) {
      return existing;
    }

    const project = this.requireProject(input.payload.projectId, input.userId);
    this.assertDocumentsParsed(input.payload.assetIds, input.userId, project.id);
    this.assertUserActiveJobLimit(input.userId, 'GENERATE_OUTLINE');
    this.setProjectStatus(project.id, 'GENERATING');

    const job = this.createJob({
      userId: input.userId,
      projectId: project.id,
      type: 'GENERATE_OUTLINE',
      inputJson: input.payload,
      idempotencyKey: input.idempotencyKey
    });

    try {
      this.markJobRunning(job.id);
      const outline = await generateOutlineProcessor({
        aiProvider: this.aiProvider,
        topic: input.payload.topic,
        audience: input.payload.audience,
        pageCount: input.payload.pageCount,
        tone: input.payload.tone,
        language: input.payload.language,
        documentContext: this.buildDocumentContext(input.payload.assetIds)
      });
      this.updateProjectOutline(project.id, project.userId, outline, project.templateId);
      this.markJobSucceeded(job.id, { outline });
      return this.jobs.get(job.id)!;
    } catch (error) {
      this.markJobFailed(job.id, 'AI_PROVIDER_ERROR', error);
      this.setProjectStatus(project.id, project.currentDeckId ? 'READY' : 'FAILED');
      return this.jobs.get(job.id)!;
    }
  }

  async createDeckJob(input: {
    userId: string;
    idempotencyKey?: string;
    payload: z.infer<typeof deckJobInputSchema>;
  }) {
    const existing = this.findExistingJob(input.userId, input.idempotencyKey);
    if (existing) {
      return existing;
    }

    const project = this.requireProject(input.payload.projectId, input.userId);
    const template = getTemplateById(input.payload.templateId);
    this.assertUserActiveJobLimit(input.userId, 'GENERATE_DECK');
    this.setProjectStatus(project.id, 'GENERATING');

    const job = this.createJob({
      userId: input.userId,
      projectId: project.id,
      type: 'GENERATE_DECK',
      inputJson: input.payload,
      idempotencyKey: input.idempotencyKey
    });

    try {
      this.markJobRunning(job.id);
      const result = await generateDeckProcessor({
        aiProvider: this.aiProvider,
        projectId: project.id,
        template,
        outline: input.payload.outline
      });
      const deck = this.persistGeneratedDeck(
        project.id,
        result.deck,
        result.warnings,
        'ai_generate',
        result.slideContent
      );
      this.markJobSucceeded(job.id, {
        deckId: deck.id,
        warnings: result.warnings
      });
      return this.jobs.get(job.id)!;
    } catch (error) {
      this.markJobFailed(job.id, 'AI_PROVIDER_ERROR', error);
      this.setProjectStatus(project.id, project.currentDeckId ? 'READY' : 'FAILED');
      return this.jobs.get(job.id)!;
    }
  }

  async createSlideJob(input: {
    userId: string;
    idempotencyKey?: string;
    payload: z.infer<typeof slideJobInputSchema>;
  }) {
    const existing = this.findExistingJob(input.userId, input.idempotencyKey);
    if (existing) {
      return existing;
    }

    const record = this.decks.get(input.payload.deckId);
    if (!record) {
      throw new Error('NOT_FOUND');
    }
    const project = this.requireProject(record.projectId, input.userId);
    const slideIndex = record.deckJson.slides.findIndex(
      (slide) => slide.id === input.payload.slideId
    );
    if (slideIndex < 0) {
      throw new Error('NOT_FOUND');
    }

    this.assertUserActiveJobLimit(input.userId, 'GENERATE_SLIDE');
    const job = this.createJob({
      userId: input.userId,
      projectId: project.id,
      type: 'GENERATE_SLIDE',
      inputJson: input.payload,
      idempotencyKey: input.idempotencyKey
    });

    try {
      this.markJobRunning(job.id);
      if (record.revision !== input.payload.baseRevision) {
        throw new RevisionConflictError(record.revision);
      }
      const pageSpecs = record.pageSpecs ?? record.deckJson.slides.map(slideToPageSpec);
      const result = await generateSlideProcessor({
        aiProvider: this.aiProvider,
        projectId: project.id,
        template: findTemplateByDeckTheme(record.deckJson.theme.id),
        currentSlide: record.deckJson.slides[slideIndex],
        currentPageSpec: pageSpecs[slideIndex],
        operation: input.payload.operation,
        instruction: input.payload.instruction,
        targetLayout: input.payload.targetLayout
      });
      const current = this.decks.get(record.id);
      if (!current || current.revision !== input.payload.baseRevision) {
        throw new RevisionConflictError(current?.revision ?? record.revision);
      }

      const now = new Date().toISOString();
      const revision = current.revision + 1;
      const deckJson = deckSchema.parse({
        ...current.deckJson,
        revision,
        updatedAt: now,
        slides: current.deckJson.slides.map((slide, index) =>
          index === slideIndex ? result.slide : slide
        )
      });
      const nextPageSpecs = pageSpecs.map((spec, index) =>
        index === slideIndex ? result.pageSpec : spec
      );
      this.decks.set(current.id, {
        ...current,
        revision,
        deckJson,
        pageSpecs: nextPageSpecs,
        updatedAt: now
      });
      this.deckVersions.push({
        id: createId('deck_version'),
        projectId: project.id,
        reason: `ai_slide_${input.payload.operation}`,
        revision,
        deckJson,
        pageSpecs: nextPageSpecs,
        createdAt: now
      });
      this.markJobSucceeded(job.id, {
        deckId: current.id,
        slideId: input.payload.slideId,
        revision,
        warnings: result.warnings
      });
    } catch (error) {
      this.markJobFailed(
        job.id,
        error instanceof RevisionConflictError ? 'REVISION_CONFLICT' : 'AI_PROVIDER_ERROR',
        error
      );
    }

    return this.jobs.get(job.id)!;
  }

  async createImportPptxJob(input: {
    userId: string;
    title: string;
    templateId: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
    idempotencyKey?: string;
  }) {
    const existing = this.findExistingJob(input.userId, input.idempotencyKey);
    if (existing) {
      const project = existing.projectId
        ? this.requireProject(existing.projectId, input.userId)
        : null;
      return { project, job: existing };
    }

    getTemplateById(input.templateId);
    validatePresentationInput(input);

    const project = this.createProject({
      userId: input.userId,
      title: input.title,
      templateId: input.templateId
    });
    const now = new Date().toISOString();
    const assetId = createId('asset');
    const storageKey = `presentations/${input.userId}/${assetId}/${input.fileName}`;
    const asset: AssetRecord = {
      id: assetId,
      userId: input.userId,
      projectId: project.id,
      type: 'PRESENTATION',
      fileName: input.fileName,
      mimeType: input.mimeType,
      size: input.buffer.length,
      storageKey,
      url: `/api/assets/${assetId}/content`,
      createdAt: now
    };

    this.objectStorage.set(storageKey, input.buffer);
    this.assets.set(asset.id, asset);
    this.assertUserActiveJobLimit(input.userId, 'IMPORT_PPTX');
    this.setProjectStatus(project.id, 'GENERATING');

    const job = this.createJob({
      userId: input.userId,
      projectId: project.id,
      type: 'IMPORT_PPTX',
      inputJson: {
        projectId: project.id,
        assetId: asset.id,
        templateId: input.templateId,
        title: input.title
      },
      idempotencyKey: input.idempotencyKey
    });

    await this.runImportPptxJob(job.id, asset, input.buffer);

    return { project: this.requireProject(project.id, input.userId), job: this.jobs.get(job.id)! };
  }

  async createExportPptxJob(input: {
    userId: string;
    idempotencyKey?: string;
    payload: z.infer<typeof exportPptxJobInputSchema>;
  }) {
    const existing = this.findExistingJob(input.userId, input.idempotencyKey);
    if (existing) {
      return existing;
    }

    const deckRecord = this.requireDeckRecord(input.payload.deckId, input.userId);
    const project = this.requireProject(deckRecord.projectId, input.userId);
    this.assertUserActiveJobLimit(input.userId, 'EXPORT_PPTX');
    this.setProjectStatus(project.id, 'EXPORTING');

    const job = this.createJob({
      userId: input.userId,
      projectId: project.id,
      type: 'EXPORT_PPTX',
      inputJson: input.payload,
      idempotencyKey: input.idempotencyKey
    });

    try {
      this.markJobRunning(job.id);
      const deck = deckSchema.parse({
        ...deckRecord.deckJson,
        revision: deckRecord.revision
      });
      const exported = await exportPptxProcessor({ deck });
      const asset = this.persistExportAsset({
        userId: input.userId,
        projectId: project.id,
        fileName: `${makeSafeFileName(deck.title)}-r${deck.revision}.pptx`,
        mimeType: exported.mimeType,
        buffer: exported.buffer
      });

      this.markJobSucceeded(job.id, {
        deckId: deck.id,
        revision: deck.revision,
        assetId: asset.id,
        fileName: asset.fileName,
        mimeType: asset.mimeType,
        size: asset.size,
        url: asset.url
      });
      this.setProjectStatus(project.id, 'READY');
      return this.jobs.get(job.id)!;
    } catch (error) {
      this.markJobFailed(job.id, 'EXPORT_FAILED', error);
      this.setProjectStatus(project.id, 'READY');
      return this.jobs.get(job.id)!;
    }
  }

  async createExportPdfJob(input: {
    userId: string;
    idempotencyKey?: string;
    payload: z.infer<typeof exportPdfJobInputSchema>;
  }) {
    const existing = this.findExistingJob(input.userId, input.idempotencyKey);
    if (existing) {
      return existing;
    }

    const deckRecord = this.requireDeckRecord(input.payload.deckId, input.userId);
    const project = this.requireProject(deckRecord.projectId, input.userId);
    this.assertUserActiveJobLimit(input.userId, 'EXPORT_PDF');
    this.setProjectStatus(project.id, 'EXPORTING');

    const job = this.createJob({
      userId: input.userId,
      projectId: project.id,
      type: 'EXPORT_PDF',
      inputJson: input.payload,
      idempotencyKey: input.idempotencyKey
    });

    try {
      this.markJobRunning(job.id);
      const deck = deckSchema.parse({
        ...deckRecord.deckJson,
        revision: deckRecord.revision
      });
      const exported = await exportPdfProcessor({ deck });
      const asset = this.persistExportAsset({
        userId: input.userId,
        projectId: project.id,
        fileName: `${makeSafeFileName(deck.title)}-r${deck.revision}.pdf`,
        mimeType: exported.mimeType,
        buffer: exported.buffer
      });

      this.markJobSucceeded(job.id, {
        deckId: deck.id,
        revision: deck.revision,
        assetId: asset.id,
        fileName: asset.fileName,
        mimeType: asset.mimeType,
        size: asset.size,
        url: asset.url
      });
      this.setProjectStatus(project.id, 'READY');
      return this.jobs.get(job.id)!;
    } catch (error) {
      this.markJobFailed(job.id, 'EXPORT_FAILED', error);
      this.setProjectStatus(project.id, 'READY');
      return this.jobs.get(job.id)!;
    }
  }

  getJob(jobId: string, userId: string) {
    const job = this.jobs.get(jobId);

    if (!job || job.userId !== userId) {
      return null;
    }

    return job;
  }

  async uploadAsset(input: {
    userId: string;
    projectId?: string;
    type: 'IMAGE' | 'DOCUMENT';
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }) {
    if (input.projectId) {
      this.requireProject(input.projectId, input.userId);
    }

    validateAssetInput(input);

    const now = new Date().toISOString();
    const assetId = createId('asset');
    const storageKey = `assets/${input.userId}/${assetId}/${input.fileName}`;
    const asset: AssetRecord = {
      id: assetId,
      userId: input.userId,
      projectId: input.projectId ?? null,
      type: input.type,
      fileName: input.fileName,
      mimeType: input.mimeType,
      size: input.buffer.length,
      storageKey,
      url: `/api/assets/${assetId}/content`,
      createdAt: now
    };

    this.objectStorage.set(storageKey, input.buffer);
    this.assets.set(asset.id, asset);

    if (input.type === 'IMAGE') {
      return { asset, parseJob: null };
    }

    const parseRecord: DocumentParseRecord = {
      id: createId('document_parse'),
      assetId: asset.id,
      status: 'PENDING',
      createdAt: now,
      updatedAt: now
    };
    this.documentParses.set(asset.id, parseRecord);

    const parseJob = this.createJob({
      userId: input.userId,
      projectId: input.projectId,
      type: 'PARSE_DOCUMENT',
      inputJson: { assetId: asset.id },
      idempotencyKey: `parse:${asset.id}`
    });

    await this.runParseDocumentJob(parseJob.id, asset, input.buffer);

    return { asset, parseJob: this.jobs.get(parseJob.id)! };
  }

  getAsset(assetId: string, userId: string) {
    const asset = this.assets.get(assetId);

    if (!asset || asset.userId !== userId) {
      return null;
    }

    return asset;
  }

  getAssetContent(assetId: string, userId: string) {
    const asset = this.getAsset(assetId, userId);

    if (!asset) {
      return null;
    }

    const buffer = this.objectStorage.get(asset.storageKey);

    if (!buffer) {
      return null;
    }

    return { asset, buffer };
  }

  private async runImportPptxJob(
    jobId: string,
    asset: AssetRecord,
    buffer: Buffer
  ) {
    this.markJobRunning(jobId);
    const job = this.jobs.get(jobId);

    if (!job) {
      return;
    }

    try {
      const payload = importPptxJobInputSchema.parse(job.inputJson);
      const result = await importPptxProcessor({
        projectId: payload.projectId,
        title: payload.title,
        templateId: payload.templateId,
        fileName: asset.fileName,
        buffer
      });
      const deck = this.persistGeneratedDeck(
        payload.projectId,
        result.deck,
        result.warnings,
        'pptx_import'
      );
      this.markJobSucceeded(jobId, {
        deckId: deck.id,
        warnings: result.warnings
      });
    } catch (error) {
      this.markJobFailed(jobId, 'PPTX_IMPORT_FAILED', error);
      if (job.projectId) {
        this.setProjectStatus(job.projectId, 'FAILED');
      }
    }
  }

  getDocumentParse(assetId: string, userId: string) {
    const asset = this.getAsset(assetId, userId);
    if (!asset) {
      return null;
    }

    return this.documentParses.get(assetId) ?? null;
  }

  reset() {
    this.projects.clear();
    this.decks.clear();
    this.jobs.clear();
    this.assets.clear();
    this.documentParses.clear();
    this.objectStorage.clear();
    this.deckVersions.splice(0);
  }

  private requireProject(projectId: string, userId: string) {
    const project = this.getProject(projectId, userId);

    if (!project) {
      throw new Error('NOT_FOUND');
    }

    return project;
  }

  private requireDeckRecord(deckId: string, userId: string) {
    const deck = this.decks.get(deckId);

    if (!deck) {
      throw new Error('NOT_FOUND');
    }

    const project = this.projects.get(deck.projectId);
    if (!project || project.userId !== userId) {
      throw new Error('NOT_FOUND');
    }

    return deck;
  }

  private setProjectStatus(projectId: string, status: ProjectRecord['status']) {
    const project = this.projects.get(projectId);
    if (!project) {
      return;
    }

    this.projects.set(projectId, {
      ...project,
      status,
      updatedAt: new Date().toISOString()
    });
  }

  private persistGeneratedDeck(
    projectId: string,
    deck: Deck,
    _warnings: LayoutWarning[] | unknown[],
    reason = 'ai_generate',
    pageSpecs?: PageSpec[]
  ) {
    const now = new Date().toISOString();
    const deckJson = deckSchema.parse({
      ...deck,
      revision: 1,
      updatedAt: now
    });
    const record: DeckRecord = {
      id: deck.id,
      projectId,
      revision: 1,
      deckJson,
      pageSpecs: pageSpecs ? pageSpecListSchema.parse(pageSpecs) : undefined,
      createdAt: deck.createdAt,
      updatedAt: now
    };
    const project = this.projects.get(projectId);

    if (!project) {
      throw new Error('NOT_FOUND');
    }

    this.decks.set(record.id, record);
    this.projects.set(projectId, {
      ...project,
      currentDeckId: record.id,
      status: 'READY',
      updatedAt: now
    });
    this.deckVersions.push({
      id: createId('deck_version'),
      projectId,
      reason,
      revision: 1,
      deckJson,
      pageSpecs: record.pageSpecs,
      createdAt: now
    });

    return record;
  }

  private persistExportAsset(input: {
    userId: string;
    projectId: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }) {
    const now = new Date().toISOString();
    const assetId = createId('asset');
    const storageKey = `exports/${input.userId}/${assetId}/${input.fileName}`;
    const asset: AssetRecord = {
      id: assetId,
      userId: input.userId,
      projectId: input.projectId,
      type: 'EXPORT',
      fileName: input.fileName,
      mimeType: input.mimeType,
      size: input.buffer.length,
      storageKey,
      url: `/api/assets/${assetId}/content`,
      createdAt: now
    };

    this.objectStorage.set(storageKey, input.buffer);
    this.assets.set(asset.id, asset);
    return asset;
  }

  private findExistingJob(userId: string, idempotencyKey?: string) {
    if (!idempotencyKey) {
      return null;
    }

    return (
      [...this.jobs.values()].find(
        (job) => job.userId === userId && job.idempotencyKey === idempotencyKey
      ) ?? null
    );
  }

  private createJob(input: {
    userId: string;
    projectId?: string;
    type: JobType;
    inputJson: unknown;
    idempotencyKey?: string;
  }) {
    const now = new Date().toISOString();
    const job: JobRecord = {
      id: createId('job'),
      userId: input.userId,
      projectId: input.projectId,
      type: input.type,
      status: 'PENDING',
      progress: 0,
      inputJson: input.inputJson,
      attempts: 0,
      idempotencyKey: input.idempotencyKey,
      createdAt: now,
      updatedAt: now
    };
    this.jobs.set(job.id, job);
    return job;
  }

  private async runParseDocumentJob(
    jobId: string,
    asset: AssetRecord,
    buffer: Buffer
  ) {
    this.markJobRunning(jobId);
    const now = new Date().toISOString();
    const parseRecord = this.documentParses.get(asset.id);

    if (parseRecord) {
      this.documentParses.set(asset.id, {
        ...parseRecord,
        status: 'RUNNING',
        updatedAt: now
      });
    }

    try {
      const parsed = await parseDocumentProcessor({
        fileName: asset.fileName,
        mimeType: asset.mimeType,
        buffer
      });
      const textStorageKey = `parsed/${asset.userId}/${asset.id}.txt`;
      this.objectStorage.set(textStorageKey, Buffer.from(parsed.text, 'utf8'));
      this.documentParses.set(asset.id, {
        ...(this.documentParses.get(asset.id) as DocumentParseRecord),
        status: 'SUCCEEDED',
        textStorageKey,
        summaryText: parsed.summaryText,
        charCount: parsed.charCount,
        updatedAt: new Date().toISOString()
      });
      this.markJobSucceeded(jobId, {
        assetId: asset.id,
        textStorageKey,
        charCount: parsed.charCount
      });
    } catch (error) {
      this.documentParses.set(asset.id, {
        ...(this.documentParses.get(asset.id) as DocumentParseRecord),
        status: 'FAILED',
        errorMessage: error instanceof Error ? error.message : String(error),
        updatedAt: new Date().toISOString()
      });
      this.markJobFailed(jobId, 'DOCUMENT_PARSE_FAILED', error);
    }
  }

  private assertDocumentsParsed(
    assetIds: string[],
    userId: string,
    projectId: string
  ) {
    const notReady: string[] = [];

    for (const assetId of assetIds) {
      const asset = this.assets.get(assetId);
      const parseRecord = this.documentParses.get(assetId);
      const belongsToProject =
        asset?.projectId === null || asset?.projectId === projectId;

      if (
        !asset ||
        asset.userId !== userId ||
        asset.type !== 'DOCUMENT' ||
        !belongsToProject ||
        parseRecord?.status !== 'SUCCEEDED'
      ) {
        notReady.push(assetId);
      }
    }

    if (notReady.length > 0) {
      throw new DocumentNotParsedError(notReady);
    }
  }

  private assertUserActiveJobLimit(userId: string, type: JobType) {
    const limit = getActiveJobLimit(type);
    if (!limit) {
      return;
    }

    const activeCount = [...this.jobs.values()].filter(
      (job) =>
        job.userId === userId &&
        limit.jobTypes.includes(job.type) &&
        ACTIVE_JOB_STATUSES.includes(job.status as (typeof ACTIVE_JOB_STATUSES)[number])
    ).length;

    assertActiveJobLimit(type, activeCount);
  }

  private buildDocumentContext(assetIds: string[]) {
    const summaries = assetIds
      .map((assetId) => {
        const asset = this.assets.get(assetId);
        const parse = this.documentParses.get(assetId);

        if (!asset || parse?.status !== 'SUCCEEDED' || !parse.summaryText) {
          return null;
        }

        return `${asset.fileName}:\n${parse.summaryText}`;
      })
      .filter((summary): summary is string => Boolean(summary));

    return summaries.length > 0 ? summaries.join('\n\n') : undefined;
  }

  private markJobRunning(jobId: string) {
    const job = this.jobs.get(jobId);
    if (!job || job.status !== 'PENDING') {
      return;
    }

    const now = new Date().toISOString();
    this.jobs.set(jobId, {
      ...job,
      status: 'RUNNING',
      attempts: job.attempts + 1,
      progress: 1,
      startedAt: now,
      updatedAt: now
    });
  }

  private markJobSucceeded(jobId: string, outputJson: unknown) {
    const job = this.jobs.get(jobId);
    if (!job) {
      return;
    }

    const now = new Date().toISOString();
    this.jobs.set(jobId, {
      ...job,
      status: 'SUCCEEDED',
      progress: 100,
      outputJson,
      finishedAt: now,
      updatedAt: now
    });
  }

  private markJobFailed(jobId: string, errorCode: string, error: unknown) {
    const job = this.jobs.get(jobId);
    if (!job) {
      return;
    }

    const now = new Date().toISOString();
    this.jobs.set(jobId, {
      ...job,
      status: 'FAILED',
      errorCode,
      errorMessage: error instanceof Error ? error.message : String(error),
      finishedAt: now,
      updatedAt: now
    });
  }
}

function validateAssetInput(input: {
  type: 'IMAGE' | 'DOCUMENT';
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}) {
  const extension = input.fileName.split('.').pop()?.toLowerCase();
  const imageTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
  const imageExtensions = new Set(['png', 'jpg', 'jpeg', 'webp']);
  const documentTypes = new Set([
    'text/plain',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]);
  const documentExtensions = new Set(['txt', 'pdf', 'docx']);

  if (input.type === 'IMAGE') {
    if (
      !imageTypes.has(input.mimeType) ||
      !extension ||
      !imageExtensions.has(extension)
    ) {
      throw new Error('Unsupported image type');
    }
    if (input.buffer.length > 10 * 1024 * 1024) {
      throw new Error('Image exceeds 10 MB');
    }
    return;
  }

  if (
    !documentTypes.has(input.mimeType) ||
    !extension ||
    !documentExtensions.has(extension)
  ) {
    throw new Error('Unsupported document type');
  }
  if (input.buffer.length > 30 * 1024 * 1024) {
    throw new Error('Document exceeds 30 MB');
  }
}

function validatePresentationInput(input: {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}) {
  const extension = input.fileName.split('.').pop()?.toLowerCase();
  const allowedTypes = new Set([
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/octet-stream'
  ]);

  if (!extension || extension !== 'pptx' || !allowedTypes.has(input.mimeType)) {
    throw new Error('Unsupported presentation type');
  }
  if (input.buffer.length > 50 * 1024 * 1024) {
    throw new Error('Presentation exceeds 50 MB');
  }
}

const globalStore = globalThis as typeof globalThis & {
  __aiPptMemoryStore?: MemoryStore;
};

export function getMemoryStore() {
  globalStore.__aiPptMemoryStore ??= new MemoryStore();
  return globalStore.__aiPptMemoryStore;
}

export function getUserIdFromHeaders(headers: Headers) {
  return headers.get('x-user-id') ?? DEFAULT_DEV_USER_ID;
}

function makeSafeFileName(title: string) {
  const normalized = title
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .replace(/-+/g, '-')
    .slice(0, 80);

  return normalized || 'presentation';
}
