import { Prisma } from '@prisma/client';
import { createAIProviderFromEnv } from '@/lib/ai/factory';
import { deckSchema, type Deck } from '@/lib/deck/schema';
import { pageSpecListSchema, type Outline, type PageSpec } from '@/lib/ai/schemas';
import { createId } from '@/lib/deck/utils';
import { prisma } from '@/lib/db/prisma';
import {
  createPrismaProjectDeckRepository,
  PrismaRevisionConflictError
} from '@/lib/db/project-deck-repository';
import {
  createPrismaJobStatusRepository,
  mapJobRow,
  type RuntimeJobRecord
} from '@/lib/db/job-repository';
import { parseEnv } from '@/lib/env';
import { createExportPreviewToken } from '@/lib/export/preview-token';
import { logError } from '@/lib/observability/logger';
import {
  ACTIVE_JOB_STATUSES,
  assertActiveJobLimit,
  getActiveJobLimit
} from '@/lib/jobs/concurrency';
import type { JobType } from '@/lib/jobs/types';
import { getJobQueueOptions, getJobQueueRule } from '@/lib/queue/job-config';
import { parseRedisUrl } from '@/lib/queue/redis';
import { exportPdfProcessor } from '@/worker/processors/export-pdf';
import { exportPptxProcessor } from '@/worker/processors/export-pptx';
import { generateDeckProcessor } from '@/worker/processors/generate-deck';
import { generateSlideProcessor } from '@/worker/processors/generate-slide';
import { generateOutlineProcessor } from '@/worker/processors/generate-outline';
import { slideToPageSpec } from '@/lib/ai/page-spec';
import { importPptxProcessor } from '@/worker/processors/import-pptx';
import { parseDocumentProcessor } from '@/worker/processors/parse-document';
import { buildObjectKey } from '@/lib/storage/object-storage';
import { createS3ObjectStorageFromEnv } from '@/lib/storage/s3';
import { findTemplateByDeckTheme, getTemplateById } from '@/lib/templates';
import {
  deckJobInputSchema,
  exportPdfJobInputSchema,
  exportPptxJobInputSchema,
  importPptxJobInputSchema,
  outlineJobInputSchema,
  slideJobInputSchema,
  DocumentNotParsedError,
  RevisionConflictError
} from './memory-store';
import { z } from 'zod';

const zAssetParseInput = z.object({
  assetId: z.string().min(1)
});

const STALE_PENDING_JOB_MS = 2 * 60 * 1000;

export class PrismaRuntimeStore {
  private readonly projectDeckRepository = createPrismaProjectDeckRepository(prisma);
  private readonly jobStatusRepository = createPrismaJobStatusRepository(prisma);
  private readonly aiProvider = createAIProviderFromEnv();

  async createProject(input: {
    userId: string;
    title: string;
    templateId: string;
  }) {
    return this.projectDeckRepository.createProject(input);
  }

  async listProjects(userId: string) {
    return this.projectDeckRepository.listProjects(userId);
  }

  async getProject(projectId: string, userId: string) {
    return this.projectDeckRepository.getProject(projectId, userId);
  }

  async updateProjectTitle(projectId: string, userId: string, title: string) {
    const project = await this.projectDeckRepository.updateProjectTitle(
      projectId,
      userId,
      title
    );

    if (!project) {
      throw new Error('NOT_FOUND');
    }

    return project;
  }

  async updateProjectOutline(
    projectId: string,
    userId: string,
    outline: Outline,
    templateId: string
  ) {
    const project = await this.projectDeckRepository.updateProjectOutline(
      projectId,
      userId,
      outline,
      templateId
    );
    if (!project) {
      throw new Error('NOT_FOUND');
    }
    return project;
  }

  async archiveProject(projectId: string, userId: string) {
    const project = await this.projectDeckRepository.archiveProject(projectId, userId);

    if (!project) {
      throw new Error('NOT_FOUND');
    }

    return project;
  }

  async getDeck(deckId: string, userId: string) {
    return this.projectDeckRepository.getDeck(deckId, userId);
  }

  async patchDeck(input: {
    deckId: string;
    userId: string;
    baseRevision: number;
    deck: Deck;
  }) {
    try {
      return await this.projectDeckRepository.patchDeck(input);
    } catch (error) {
      if (error instanceof PrismaRevisionConflictError) {
        throw new RevisionConflictError(error.serverRevision);
      }

      throw error;
    }
  }

  async createOutlineJob(input: {
    userId: string;
    idempotencyKey?: string;
    payload: z.infer<typeof outlineJobInputSchema>;
  }) {
    const existing = await this.findExistingJob(input.userId, input.idempotencyKey);
    if (existing) {
      return existing;
    }

    const project = await this.requireProject(input.payload.projectId, input.userId);
    const documentContext = await this.buildDocumentContext(
      input.payload.assetIds,
      input.userId,
      project.id
    );
    await this.assertUserActiveJobLimit(input.userId, 'GENERATE_OUTLINE');
    await this.setProjectStatus(project.id, 'GENERATING');

    const job = await this.createJob({
      userId: input.userId,
      projectId: project.id,
      type: 'GENERATE_OUTLINE',
      inputJson: input.payload,
      idempotencyKey: input.idempotencyKey
    });

    if (this.shouldQueueJobs()) {
      await this.enqueueJob(job);
      return job;
    }

    return this.runOutlineJob(job.id, input.userId, project, input.payload, documentContext);
  }

  private async runOutlineJob(
    jobId: string,
    userId: string,
    project: { id: string; currentDeckId: string | null; templateId: string },
    payload: z.infer<typeof outlineJobInputSchema>,
    documentContext?: string
  ) {
    try {
      if (!(await this.markJobRunningForWork(jobId))) {
        return this.requireJob(jobId);
      }
      const outline = await generateOutlineProcessor({
        aiProvider: this.aiProvider,
        topic: payload.topic,
        audience: payload.audience,
        pageCount: payload.pageCount,
        tone: payload.tone,
        language: payload.language,
        documentContext
      });
      await this.projectDeckRepository.updateProjectOutline(
        project.id,
        userId,
        outline,
        project.templateId
      );
      return this.jobStatusRepository.markSucceeded(jobId, { outline });
    } catch (error) {
      await this.markJobFailed(jobId, 'AI_PROVIDER_ERROR', error);
      await this.setProjectStatus(project.id, project.currentDeckId ? 'READY' : 'FAILED');
      return this.requireJob(jobId);
    }
  }

  async createDeckJob(input: {
    userId: string;
    idempotencyKey?: string;
    payload: z.infer<typeof deckJobInputSchema>;
  }) {
    const existing = await this.findExistingJob(input.userId, input.idempotencyKey);
    if (existing) {
      return existing;
    }

    const project = await this.requireProject(input.payload.projectId, input.userId);
    getTemplateById(input.payload.templateId);
    await this.assertUserActiveJobLimit(input.userId, 'GENERATE_DECK');
    await this.setProjectStatus(project.id, 'GENERATING');

    const job = await this.createJob({
      userId: input.userId,
      projectId: project.id,
      type: 'GENERATE_DECK',
      inputJson: input.payload,
      idempotencyKey: input.idempotencyKey
    });

    if (this.shouldQueueJobs()) {
      await this.enqueueJob(job);
      return job;
    }

    return this.runDeckJob(job.id, project, input.payload);
  }

  async createSlideJob(input: {
    userId: string;
    idempotencyKey?: string;
    payload: z.infer<typeof slideJobInputSchema>;
  }) {
    const existing = await this.findExistingJob(input.userId, input.idempotencyKey);
    if (existing) {
      return existing;
    }

    const row = await prisma.deck.findFirst({
      where: { id: input.payload.deckId, project: { userId: input.userId } },
      select: { id: true, projectId: true }
    });
    if (!row) {
      throw new Error('NOT_FOUND');
    }

    await this.assertUserActiveJobLimit(input.userId, 'GENERATE_SLIDE');
    const job = await this.createJob({
      userId: input.userId,
      projectId: row.projectId,
      type: 'GENERATE_SLIDE',
      inputJson: input.payload,
      idempotencyKey: input.idempotencyKey
    });

    if (this.shouldQueueJobs()) {
      await this.enqueueJob(job);
      return job;
    }

    return this.runSlideJob(job.id, input.userId, input.payload);
  }

  private async runSlideJob(
    jobId: string,
    userId: string,
    payload: z.infer<typeof slideJobInputSchema>
  ) {
    try {
      if (!(await this.markJobRunningForWork(jobId))) {
        return this.requireJob(jobId);
      }
      const row = await prisma.deck.findFirst({
        where: { id: payload.deckId, project: { userId } },
        include: { project: true }
      });
      if (!row) {
        throw new Error('NOT_FOUND');
      }
      if (row.revision !== payload.baseRevision) {
        throw new RevisionConflictError(row.revision);
      }

      const deck = deckSchema.parse({
        ...(row.deckJson as Record<string, unknown>),
        id: row.id,
        projectId: row.projectId,
        revision: row.revision,
        updatedAt: row.updatedAt.toISOString()
      });
      const slideIndex = deck.slides.findIndex((slide) => slide.id === payload.slideId);
      if (slideIndex < 0) {
        throw new Error('NOT_FOUND');
      }
      const pageSpecs = row.pageSpecsJson
        ? pageSpecListSchema.parse(row.pageSpecsJson)
        : deck.slides.map(slideToPageSpec);
      const result = await generateSlideProcessor({
        aiProvider: this.aiProvider,
        projectId: row.projectId,
        template: findTemplateByDeckTheme(deck.theme.id),
        currentSlide: deck.slides[slideIndex],
        currentPageSpec: pageSpecs[slideIndex],
        operation: payload.operation,
        instruction: payload.instruction,
        targetLayout: payload.targetLayout
      });
      const now = new Date();
      const revision = payload.baseRevision + 1;
      const deckJson = deckSchema.parse({
        ...deck,
        revision,
        updatedAt: now.toISOString(),
        slides: deck.slides.map((slide, index) =>
          index === slideIndex ? result.slide : slide
        )
      });
      const nextPageSpecs = pageSpecs.map((spec, index) =>
        index === slideIndex ? result.pageSpec : spec
      );

      await prisma.$transaction(async (transaction) => {
        const latest = await transaction.deck.findUnique({ where: { id: row.id } });
        if (!latest || latest.revision !== payload.baseRevision) {
          throw new RevisionConflictError(latest?.revision ?? payload.baseRevision);
        }
        await transaction.deck.update({
          where: { id: row.id },
          data: {
            revision,
            deckJson: deckJson as unknown as Prisma.InputJsonValue,
            pageSpecsJson: nextPageSpecs as unknown as Prisma.InputJsonValue
          }
        });
        await transaction.deckVersion.create({
          data: {
            projectId: row.projectId,
            reason: `ai_slide_${payload.operation}`,
            revision,
            deckJson: deckJson as unknown as Prisma.InputJsonValue,
            pageSpecsJson: nextPageSpecs as unknown as Prisma.InputJsonValue
          }
        });
      });

      return this.jobStatusRepository.markSucceeded(jobId, {
        deckId: row.id,
        slideId: payload.slideId,
        revision,
        warnings: result.warnings
      });
    } catch (error) {
      await this.markJobFailed(
        jobId,
        error instanceof RevisionConflictError ? 'REVISION_CONFLICT' : 'AI_PROVIDER_ERROR',
        error
      );
      return this.requireJob(jobId);
    }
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
    const existing = await this.findExistingJob(input.userId, input.idempotencyKey);
    if (existing) {
      const project = existing.projectId
        ? await this.requireProject(existing.projectId, input.userId)
        : null;
      return { project, job: existing };
    }

    getTemplateById(input.templateId);
    validatePresentationInput(input);

    const project = await this.projectDeckRepository.createProject({
      userId: input.userId,
      title: input.title,
      templateId: input.templateId
    });
    const asset = await this.persistPresentationAsset({
      userId: input.userId,
      projectId: project.id,
      fileName: input.fileName,
      mimeType: input.mimeType,
      buffer: input.buffer
    });

    await this.assertUserActiveJobLimit(input.userId, 'IMPORT_PPTX');
    await this.setProjectStatus(project.id, 'GENERATING');

    const job = await this.createJob({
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

    if (this.shouldQueueJobs()) {
      await this.enqueueJob(job);
      return { project, job };
    }

    const completed = await this.runImportPptxJob(
      job.id,
      input.userId,
      project,
      asset,
      input.buffer
    );

    return {
      project: await this.requireProject(project.id, input.userId),
      job: completed
    };
  }

  private async runDeckJob(
    jobId: string,
    project: { id: string; currentDeckId: string | null },
    payload: z.infer<typeof deckJobInputSchema>
  ) {
    const template = getTemplateById(payload.templateId);

    try {
      if (!(await this.markJobRunningForWork(jobId))) {
        return this.requireJob(jobId);
      }
      const result = await generateDeckProcessor({
        aiProvider: this.aiProvider,
        projectId: project.id,
        template,
        outline: payload.outline
      });
      const deck = await this.persistGeneratedDeck(
        project.id,
        result.deck,
        'ai_generate',
        result.slideContent
      );
      return this.jobStatusRepository.markSucceeded(jobId, {
        deckId: deck.id,
        warnings: result.warnings
      });
    } catch (error) {
      await this.markJobFailed(jobId, 'AI_PROVIDER_ERROR', error);
      await this.setProjectStatus(project.id, project.currentDeckId ? 'READY' : 'FAILED');
      return this.requireJob(jobId);
    }
  }

  async createExportPptxJob(input: {
    userId: string;
    idempotencyKey?: string;
    payload: z.infer<typeof exportPptxJobInputSchema>;
  }) {
    return this.createExportJob({
      userId: input.userId,
      idempotencyKey: input.idempotencyKey,
      deckId: input.payload.deckId,
      type: 'EXPORT_PPTX',
      extension: 'pptx'
    });
  }

  async createExportPdfJob(input: {
    userId: string;
    idempotencyKey?: string;
    payload: z.infer<typeof exportPdfJobInputSchema>;
  }) {
    return this.createExportJob({
      userId: input.userId,
      idempotencyKey: input.idempotencyKey,
      deckId: input.payload.deckId,
      type: 'EXPORT_PDF',
      extension: 'pdf'
    });
  }

  async getJob(jobId: string, userId: string) {
    return this.jobStatusRepository.getJob(jobId, userId);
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
      await this.requireProject(input.projectId, input.userId);
    }

    validateAssetInput(input);

    const storage = createS3ObjectStorageFromEnv(parseEnv());
    const assetId = createId('asset');
    const storageKey = buildObjectKey(
      'assets',
      input.userId,
      assetId,
      input.fileName
    );

    await storage.putObject({
      key: storageKey,
      buffer: input.buffer,
      contentType: input.mimeType
    });

    try {
      const asset = await prisma.asset.create({
        data: {
          id: assetId,
          userId: input.userId,
          projectId: input.projectId,
          type: input.type,
          fileName: input.fileName,
          mimeType: input.mimeType,
          size: input.buffer.length,
          storageKey,
          url: `/api/assets/${assetId}/content`
        }
      });

      if (input.type === 'IMAGE') {
        return { asset: mapAssetRow(asset), parseJob: null };
      }

      await prisma.documentParse.create({
        data: {
          assetId: asset.id,
          status: 'PENDING'
        }
      });

      const parseJob = await this.createJob({
        userId: input.userId,
        projectId: input.projectId,
        type: 'PARSE_DOCUMENT',
        inputJson: { assetId: asset.id },
        idempotencyKey: `parse:${asset.id}`
      });

      if (this.shouldQueueJobs()) {
        await this.enqueueJob(parseJob);
        return {
          asset: mapAssetRow(asset),
          parseJob
        };
      }

      await this.runParseDocumentJob(parseJob.id, asset, input.buffer);

      return {
        asset: mapAssetRow(asset),
        parseJob: await this.requireJob(parseJob.id)
      };
    } catch (error) {
      await storage.deleteObject(storageKey).catch((deleteError) => {
        logError('orphan_storage_object', {
          storageKey,
          assetId,
          userId: input.userId,
          message: deleteError instanceof Error ? deleteError.message : String(deleteError)
        });
      });
      throw error;
    }
  }

  async getAssetContent(assetId: string, userId: string) {
    const asset = await prisma.asset.findFirst({
      where: {
        id: assetId,
        userId
      }
    });

    if (!asset) {
      return null;
    }

    const storage = createS3ObjectStorageFromEnv(parseEnv());
    const object = await storage.getObject(asset.storageKey);

    return {
      asset: mapAssetRow(asset),
      buffer: object.buffer
    };
  }

  async processQueuedJob(jobId: string) {
    const job = await this.requireJob(jobId);

    if (job.status === 'SUCCEEDED' || job.status === 'CANCELLED') {
      return job;
    }

    let result: RuntimeJobRecord;

    switch (job.type) {
      case 'PARSE_DOCUMENT':
        result = await this.processParseDocumentJob(job.id);
        break;
      case 'IMPORT_PPTX':
        result = await this.processImportPptxJob(job.id);
        break;
      case 'GENERATE_OUTLINE': {
        const payload = outlineJobInputSchema.parse(job.inputJson);
        const project = await this.requireProject(payload.projectId, job.userId);
        const documentContext = await this.buildDocumentContext(
          payload.assetIds,
          job.userId,
          project.id
        );
        result = await this.runOutlineJob(
          job.id,
          job.userId,
          project,
          payload,
          documentContext
        );
        break;
      }
      case 'GENERATE_DECK': {
        const payload = deckJobInputSchema.parse(job.inputJson);
        const project = await this.requireProject(payload.projectId, job.userId);
        result = await this.runDeckJob(job.id, project, payload);
        break;
      }
      case 'GENERATE_SLIDE': {
        const payload = slideJobInputSchema.parse(job.inputJson);
        result = await this.runSlideJob(job.id, job.userId, payload);
        break;
      }
      case 'EXPORT_PPTX':
      case 'EXPORT_PDF': {
        const payload =
          job.type === 'EXPORT_PPTX'
            ? exportPptxJobInputSchema.parse(job.inputJson)
            : exportPdfJobInputSchema.parse(job.inputJson);
        const deck = await this.projectDeckRepository.getDeck(
          payload.deckId,
          job.userId
        );

        if (!deck) {
          await this.markJobFailed(job.id, 'EXPORT_FAILED', new Error('Deck not found'));
          return this.requireJob(job.id);
        }

        const project = await this.requireProject(deck.projectId, job.userId);
        result = await this.runExportJob(
          job.id,
          job.userId,
          deck,
          project,
          job.type === 'EXPORT_PPTX' ? 'pptx' : 'pdf'
        );
        break;
      }
      default:
        await this.markJobFailed(job.id, 'QUEUE_ENQUEUE_FAILED', new Error('Unknown job type'));
        result = await this.requireJob(job.id);
    }

    if (result.status === 'FAILED') {
      throw new Error(result.errorMessage ?? result.errorCode ?? 'Queued job failed');
    }

    return result;
  }

  async hasQueuedJob(jobId: string) {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      select: { id: true }
    });

    return Boolean(job);
  }

  async requeueStalePendingJobs(now = new Date()) {
    const cutoff = new Date(now.getTime() - STALE_PENDING_JOB_MS);
    const rows = await prisma.job.findMany({
      where: {
        status: 'PENDING',
        createdAt: {
          lt: cutoff
        }
      },
      orderBy: {
        createdAt: 'asc'
      }
    });

    let requeued = 0;

    for (const row of rows) {
      await this.enqueueJob(mapJobRow(row));
      requeued += 1;
    }

    return {
      scanned: rows.length,
      requeued
    };
  }

  private async createExportJob(input: {
    userId: string;
    idempotencyKey?: string;
    deckId: string;
    type: 'EXPORT_PPTX' | 'EXPORT_PDF';
    extension: 'pptx' | 'pdf';
  }) {
    const existing = await this.findExistingJob(input.userId, input.idempotencyKey);
    if (existing) {
      return existing;
    }

    const deck = await this.projectDeckRepository.getDeck(input.deckId, input.userId);
    if (!deck) {
      throw new Error('NOT_FOUND');
    }

    const project = await this.requireProject(deck.projectId, input.userId);
    await this.assertUserActiveJobLimit(input.userId, input.type);
    await this.setProjectStatus(project.id, 'EXPORTING');

    const job = await this.createJob({
      userId: input.userId,
      projectId: project.id,
      type: input.type,
      inputJson: { deckId: input.deckId },
      idempotencyKey: input.idempotencyKey
    });

    if (this.shouldQueueJobs()) {
      await this.enqueueJob(job);
      return job;
    }

    return this.runExportJob(job.id, input.userId, deck, project, input.extension);
  }

  private async runExportJob(
    jobId: string,
    userId: string,
    deck: Deck,
    project: { id: string },
    extension: 'pptx' | 'pdf'
  ) {
    try {
      if (!(await this.markJobRunningForWork(jobId))) {
        return this.requireJob(jobId);
      }
      const exported =
        extension === 'pptx'
          ? await exportPptxProcessor({ deck })
          : await exportPdfProcessor({
              deck,
              previewUrl: this.createExportPreviewUrl(deck.id, userId)
            });
      const asset = await this.persistExportAsset({
        userId,
        projectId: project.id,
        deck,
        extension,
        mimeType: exported.mimeType,
        buffer: exported.buffer
      });

      await this.setProjectStatus(project.id, 'READY');
      return this.jobStatusRepository.markSucceeded(jobId, {
        deckId: deck.id,
        revision: deck.revision,
        assetId: asset.id,
        fileName: asset.fileName,
        mimeType: asset.mimeType,
        size: asset.size,
        url: asset.url
      });
    } catch (error) {
      await this.markJobFailed(jobId, 'EXPORT_FAILED', error);
      await this.setProjectStatus(project.id, 'READY');
      return this.requireJob(jobId);
    }
  }

  private async runImportPptxJob(
    jobId: string,
    userId: string,
    project: { id: string },
    asset: { id: string; fileName: string },
    buffer: Buffer
  ) {
    try {
      if (!(await this.markJobRunningForWork(jobId))) {
        return this.requireJob(jobId);
      }
      const job = await this.requireJob(jobId);
      const payload = importPptxJobInputSchema.parse(job.inputJson);
      const result = await importPptxProcessor({
        projectId: project.id,
        title: payload.title,
        templateId: payload.templateId,
        fileName: asset.fileName,
        buffer
      });
      const deck = await this.persistGeneratedDeck(project.id, result.deck, 'pptx_import');

      return this.jobStatusRepository.markSucceeded(jobId, {
        deckId: deck.id,
        warnings: result.warnings
      });
    } catch (error) {
      await this.markJobFailed(jobId, 'PPTX_IMPORT_FAILED', error);
      await this.setProjectStatus(project.id, 'FAILED');
      return this.requireJob(jobId);
    }
  }

  private async persistGeneratedDeck(
    projectId: string,
    deck: Deck,
    reason = 'ai_generate',
    pageSpecs?: PageSpec[]
  ) {
    const now = new Date().toISOString();
    const deckJson = deckSchema.parse({
      ...deck,
      revision: 1,
      updatedAt: now
    });

    await prisma.$transaction(async (transaction) => {
      await transaction.deck.create({
        data: {
          id: deckJson.id,
          projectId,
          revision: 1,
          deckJson: deckJson as unknown as Prisma.InputJsonValue,
          pageSpecsJson: pageSpecs
            ? (pageSpecListSchema.parse(pageSpecs) as unknown as Prisma.InputJsonValue)
            : undefined
        }
      });
      await transaction.deckVersion.create({
        data: {
          projectId,
          reason,
          revision: 1,
          deckJson: deckJson as unknown as Prisma.InputJsonValue,
          pageSpecsJson: pageSpecs
            ? (pageSpecListSchema.parse(pageSpecs) as unknown as Prisma.InputJsonValue)
            : undefined
        }
      });
      await transaction.project.update({
        where: { id: projectId },
        data: {
          currentDeckId: deckJson.id,
          status: 'READY'
        }
      });
    });

    return deckJson;
  }

  private createExportPreviewUrl(deckId: string, userId: string) {
    const env = parseEnv();
    const token = createExportPreviewToken(
      {
        deckId,
        userId,
        expiresAt: Date.now() + 10 * 60 * 1000
      },
      env.EXPORT_PREVIEW_TOKEN_SECRET
    );
    const url = new URL(`/preview/decks/${deckId}`, env.INTERNAL_APP_URL);

    url.searchParams.set('exportToken', token);
    return url.toString();
  }

  private async persistExportAsset(input: {
    userId: string;
    projectId: string;
    deck: Deck;
    extension: 'pptx' | 'pdf';
    mimeType: string;
    buffer: Buffer;
  }) {
    const storage = createS3ObjectStorageFromEnv(parseEnv());
    const assetId = createId('asset');
    const fileName = `${makeSafeFileName(input.deck.title)}-r${input.deck.revision}.${input.extension}`;
    const storageKey = buildObjectKey('exports', input.userId, assetId, fileName);

    await storage.putObject({
      key: storageKey,
      buffer: input.buffer,
      contentType: input.mimeType
    });

    try {
      const asset = await prisma.asset.create({
        data: {
          id: assetId,
          userId: input.userId,
          projectId: input.projectId,
          type: 'EXPORT',
          fileName,
          mimeType: input.mimeType,
          size: input.buffer.length,
          storageKey,
          url: `/api/assets/${assetId}/content`
        }
      });

      return mapAssetRow(asset);
    } catch (error) {
      await storage.deleteObject(storageKey).catch(() => undefined);
      throw error;
    }
  }

  private async persistPresentationAsset(input: {
    userId: string;
    projectId: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }) {
    const storage = createS3ObjectStorageFromEnv(parseEnv());
    const assetId = createId('asset');
    const storageKey = buildObjectKey(
      'presentations',
      input.userId,
      assetId,
      input.fileName
    );

    await storage.putObject({
      key: storageKey,
      buffer: input.buffer,
      contentType: input.mimeType
    });

    try {
      const asset = await prisma.asset.create({
        data: {
          id: assetId,
          userId: input.userId,
          projectId: input.projectId,
          type: 'PRESENTATION',
          fileName: input.fileName,
          mimeType: input.mimeType,
          size: input.buffer.length,
          storageKey,
          url: `/api/assets/${assetId}/content`
        }
      });

      return mapAssetRow(asset);
    } catch (error) {
      await storage.deleteObject(storageKey).catch(() => undefined);
      throw error;
    }
  }

  private async runParseDocumentJob(
    jobId: string,
    asset: { id: string; userId: string; fileName: string; mimeType: string },
    buffer: Buffer
  ) {
    if (!(await this.markJobRunningForWork(jobId))) {
      return;
    }
    await prisma.documentParse.update({
      where: { assetId: asset.id },
      data: { status: 'RUNNING' }
    });

    try {
      const parsed = await parseDocumentProcessor({
        fileName: asset.fileName,
        mimeType: asset.mimeType,
        buffer
      });
      const textStorageKey = buildObjectKey('parsed', asset.userId, `${asset.id}.txt`);
      const storage = createS3ObjectStorageFromEnv(parseEnv());
      await storage.putObject({
        key: textStorageKey,
        buffer: Buffer.from(parsed.text, 'utf8'),
        contentType: 'text/plain; charset=utf-8'
      });
      await prisma.documentParse.update({
        where: { assetId: asset.id },
        data: {
          status: 'SUCCEEDED',
          textStorageKey,
          summaryText: parsed.summaryText,
          charCount: parsed.charCount
        }
      });
      await this.jobStatusRepository.markSucceeded(jobId, {
        assetId: asset.id,
        textStorageKey,
        charCount: parsed.charCount
      });
    } catch (error) {
      await prisma.documentParse.update({
        where: { assetId: asset.id },
        data: {
          status: 'FAILED',
          errorMessage: error instanceof Error ? error.message : String(error)
        }
      });
      await this.markJobFailed(jobId, 'DOCUMENT_PARSE_FAILED', error);
    }
  }

  private async processParseDocumentJob(jobId: string) {
    const job = await this.requireJob(jobId);
    const parsedInput = zAssetParseInput.parse(job.inputJson);
    const asset = await prisma.asset.findFirst({
      where: {
        id: parsedInput.assetId,
        userId: job.userId,
        type: 'DOCUMENT'
      }
    });

    if (!asset) {
      await this.markJobFailed(jobId, 'DOCUMENT_PARSE_FAILED', new Error('Asset not found'));
      return this.requireJob(jobId);
    }

    const storage = createS3ObjectStorageFromEnv(parseEnv());
    const object = await storage.getObject(asset.storageKey);

    await this.runParseDocumentJob(jobId, asset, object.buffer);
    return this.requireJob(jobId);
  }

  private async processImportPptxJob(jobId: string) {
    const job = await this.requireJob(jobId);
    const payload = importPptxJobInputSchema.parse(job.inputJson);
    const asset = await prisma.asset.findFirst({
      where: {
        id: payload.assetId,
        userId: job.userId,
        type: 'PRESENTATION',
        projectId: payload.projectId
      }
    });

    if (!asset) {
      await this.markJobFailed(jobId, 'PPTX_IMPORT_FAILED', new Error('PPTX asset not found'));
      return this.requireJob(jobId);
    }

    const project = await this.requireProject(payload.projectId, job.userId);
    const storage = createS3ObjectStorageFromEnv(parseEnv());
    const object = await storage.getObject(asset.storageKey);

    return this.runImportPptxJob(job.id, job.userId, project, asset, object.buffer);
  }

  private async buildDocumentContext(
    assetIds: string[],
    userId: string,
    projectId: string
  ) {
    if (assetIds.length === 0) {
      return undefined;
    }

    const assets = await prisma.asset.findMany({
      where: {
        id: { in: assetIds },
        userId,
        type: 'DOCUMENT',
        OR: [{ projectId }, { projectId: null }]
      },
      include: { documentParse: true }
    });
    const byId = new Map(assets.map((asset) => [asset.id, asset]));
    const notReady = assetIds.filter((assetId) => {
      const asset = byId.get(assetId);
      return !asset || asset.documentParse?.status !== 'SUCCEEDED';
    });

    if (notReady.length > 0) {
      throw new DocumentNotParsedError(notReady);
    }

    const summaries = assetIds
      .map((assetId) => {
        const asset = byId.get(assetId);
        if (!asset?.documentParse?.summaryText) {
          return null;
        }

        return `${asset.fileName}:\n${asset.documentParse.summaryText}`;
      })
      .filter((summary): summary is string => Boolean(summary));

    return summaries.length > 0 ? summaries.join('\n\n') : undefined;
  }

  private async requireProject(projectId: string, userId: string) {
    const project = await this.projectDeckRepository.getProject(projectId, userId);

    if (!project) {
      throw new Error('NOT_FOUND');
    }

    return project;
  }

  private async setProjectStatus(
    projectId: string,
    status: 'DRAFT' | 'GENERATING' | 'READY' | 'EXPORTING' | 'FAILED' | 'ARCHIVED'
  ) {
    await prisma.project.update({
      where: { id: projectId },
      data: { status }
    });
  }

  private async findExistingJob(userId: string, idempotencyKey?: string) {
    if (!idempotencyKey) {
      return null;
    }

    const row = await prisma.job.findFirst({
      where: {
        userId,
        idempotencyKey
      }
    });

    return row ? mapJobRow(row) : null;
  }

  private async assertUserActiveJobLimit(userId: string, type: JobType) {
    const limit = getActiveJobLimit(type);
    if (!limit) {
      return;
    }

    const activeCount = await prisma.job.count({
      where: {
        userId,
        type: { in: limit.jobTypes },
        status: { in: [...ACTIVE_JOB_STATUSES] }
      }
    });

    assertActiveJobLimit(type, activeCount);
  }

  private async createJob(input: {
    userId: string;
    projectId?: string;
    type: JobType;
    inputJson: unknown;
    idempotencyKey?: string;
  }) {
    const row = await prisma.job.create({
      data: {
        userId: input.userId,
        projectId: input.projectId,
        type: input.type,
        inputJson: input.inputJson as Prisma.InputJsonValue,
        idempotencyKey: input.idempotencyKey,
        status: 'PENDING',
        progress: 0,
        attempts: 0
      }
    });

    return mapJobRow(row);
  }

  private async requireJob(jobId: string): Promise<RuntimeJobRecord> {
    const row = await prisma.job.findUnique({
      where: { id: jobId }
    });

    if (!row) {
      throw new Error('NOT_FOUND');
    }

    return mapJobRow(row);
  }

  private async markJobRunningForWork(jobId: string) {
    const result = await prisma.job.updateMany({
      where: {
        id: jobId,
        status: { in: ['PENDING', 'FAILED'] }
      },
      data: {
        status: 'RUNNING',
        attempts: { increment: 1 },
        progress: 1,
        startedAt: new Date()
      }
    });

    return result.count === 1;
  }

  async markQueuedJobFailed(jobId: string, errorCode: string, error: unknown) {
    await this.markJobFailed(jobId, errorCode, error);
    return this.requireJob(jobId);
  }

  private async markJobFailed(jobId: string, errorCode: string, error: unknown) {
    await this.jobStatusRepository.markFailed(
      jobId,
      errorCode,
      error instanceof Error ? error.message : String(error)
    );
  }

  private shouldQueueJobs() {
    return parseEnv().JOB_EXECUTION_MODE === 'queue';
  }

  private async enqueueJob(job: RuntimeJobRecord) {
    const env = parseEnv();
    const { Queue } = await import('bullmq');
    const rule = getJobQueueRule(job.type);
    const queue = new Queue(rule.queueName, {
      connection: parseRedisUrl(env.REDIS_URL),
      defaultJobOptions: getJobQueueOptions(job.type)
    });

    try {
      await queue.add(job.type, {
        jobId: job.id,
        type: job.type
      }, {
        ...getJobQueueOptions(job.type),
        jobId: job.id
      });
    } catch (error) {
      await this.markJobFailed(job.id, 'QUEUE_ENQUEUE_FAILED', error);
      throw error;
    } finally {
      await queue.close();
    }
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
  const presentationTypes = new Set([
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/octet-stream'
  ]);

  if (
    extension !== 'pptx' ||
    !presentationTypes.has(input.mimeType || 'application/octet-stream')
  ) {
    throw new Error('Unsupported presentation type');
  }
  if (input.buffer.length > 50 * 1024 * 1024) {
    throw new Error('Presentation exceeds 50 MB');
  }
}

function mapAssetRow(asset: {
  id: string;
  userId: string;
  projectId: string | null;
  type: 'IMAGE' | 'DOCUMENT' | 'PRESENTATION' | 'EXPORT';
  fileName: string;
  mimeType: string;
  size: number;
  storageKey: string;
  url: string;
  createdAt: Date | string;
}) {
  return {
    ...asset,
    createdAt:
      asset.createdAt instanceof Date ? asset.createdAt.toISOString() : asset.createdAt
  };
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
