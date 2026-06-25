import { describe, expect, it } from 'vitest';
import { outlineSchema } from '@/lib/ai/schemas';
import {
  MemoryStore,
  RevisionConflictError,
  type DeckRecord
} from '@/lib/runtime/memory-store';
import type { Deck } from '@/lib/deck/schema';

describe('memory runtime store', () => {
  it('creates projects and lists them by user', () => {
    const store = new MemoryStore();
    const project = store.createProject({
      userId: 'user_1',
      title: '项目 A',
      templateId: 'business-report'
    });

    expect(project.status).toBe('DRAFT');
    expect(store.listProjects('user_1')).toHaveLength(1);
    expect(store.listProjects('user_2')).toHaveLength(0);
  });

  it('creates idempotent outline jobs', async () => {
    const store = new MemoryStore();
    const project = store.createProject({
      userId: 'user_1',
      title: '项目 A',
      templateId: 'business-report'
    });

    const first = await store.createOutlineJob({
      userId: 'user_1',
      idempotencyKey: 'outline-key',
      payload: {
        projectId: project.id,
        topic: '新能源汽车',
        pageCount: 10,
        language: 'zh-CN',
        assetIds: []
      }
    });
    const second = await store.createOutlineJob({
      userId: 'user_1',
      idempotencyKey: 'outline-key',
      payload: {
        projectId: project.id,
        topic: '新能源汽车',
        pageCount: 10,
        language: 'zh-CN',
        assetIds: []
      }
    });

    expect(second.id).toBe(first.id);
    expect(first.status).toBe('SUCCEEDED');
  });

  it('generates a deck job and persists the current deck', async () => {
    const store = new MemoryStore();
    const project = store.createProject({
      userId: 'user_1',
      title: '项目 A',
      templateId: 'business-report'
    });
    const outlineJob = await store.createOutlineJob({
      userId: 'user_1',
      payload: {
        projectId: project.id,
        topic: '新能源汽车',
        pageCount: 10,
        language: 'zh-CN',
        assetIds: []
      }
    });
    const outline = outlineSchema.parse(
      (outlineJob.outputJson as { outline: unknown }).outline
    );
    const deckJob = await store.createDeckJob({
      userId: 'user_1',
      payload: {
        projectId: project.id,
        templateId: 'business-report',
        outline
      }
    });
    const output = deckJob.outputJson as { deckId: string };
    const deck = store.getDeck(output.deckId, 'user_1');
    const updatedProject = store.getProject(project.id, 'user_1');

    expect(deckJob.status).toBe('SUCCEEDED');
    expect(deck?.slides.length).toBeGreaterThanOrEqual(8);
    expect(deck?.slides.length).toBeLessThanOrEqual(12);
    expect(updatedProject?.status).toBe('READY');
    expect(updatedProject?.currentDeckId).toBe(output.deckId);
  });

  it('marks export jobs failed and restores project status after execution errors', async () => {
    const store = new MemoryStore();
    const project = store.createProject({
      userId: 'user_1',
      title: '项目 A',
      templateId: 'business-report'
    });
    const outlineJob = await store.createOutlineJob({
      userId: 'user_1',
      payload: {
        projectId: project.id,
        topic: '新能源汽车',
        pageCount: 10,
        language: 'zh-CN',
        assetIds: []
      }
    });
    const outline = outlineSchema.parse(
      (outlineJob.outputJson as { outline: unknown }).outline
    );
    const deckJob = await store.createDeckJob({
      userId: 'user_1',
      payload: {
        projectId: project.id,
        templateId: 'business-report',
        outline
      }
    });
    const deckId = (deckJob.outputJson as { deckId: string }).deckId;
    const deckRecords = (store as unknown as { decks: Map<string, DeckRecord> })
      .decks;
    const deckRecord = deckRecords.get(deckId);

    expect(deckRecord).toBeTruthy();
    deckRecords.set(deckId, {
      ...deckRecord!,
      deckJson: {
        ...deckRecord!.deckJson,
        schemaVersion: 2 as 1
      }
    });

    const exportJob = await store.createExportPptxJob({
      userId: 'user_1',
      payload: {
        deckId
      }
    });
    const updatedProject = store.getProject(project.id, 'user_1');

    expect(exportJob.status).toBe('FAILED');
    expect(exportJob.errorCode).toBe('EXPORT_FAILED');
    expect(exportJob.errorMessage).toBeTruthy();
    expect(updatedProject?.status).toBe('READY');
  });

  it('uses compare-and-set revision checks when patching decks', async () => {
    const store = new MemoryStore();
    const project = store.createProject({
      userId: 'user_1',
      title: '项目 A',
      templateId: 'business-report'
    });
    const outlineJob = await store.createOutlineJob({
      userId: 'user_1',
      payload: {
        projectId: project.id,
        topic: '新能源汽车',
        pageCount: 10,
        language: 'zh-CN',
        assetIds: []
      }
    });
    const outline = outlineSchema.parse(
      (outlineJob.outputJson as { outline: unknown }).outline
    );
    const deckJob = await store.createDeckJob({
      userId: 'user_1',
      payload: {
        projectId: project.id,
        templateId: 'business-report',
        outline
      }
    });
    const deckId = (deckJob.outputJson as { deckId: string }).deckId;
    const deck = store.getDeck(deckId, 'user_1') as Deck;
    const editedDeck: Deck = {
      ...deck,
      slides: [
        {
          ...deck.slides[0],
          title: '编辑后的页面'
        },
        ...deck.slides.slice(1)
      ]
    };

    const result = store.patchDeck({
      deckId,
      userId: 'user_1',
      baseRevision: 1,
      deck: editedDeck
    });

    expect(result?.revision).toBe(2);
    expect(() =>
      store.patchDeck({
        deckId,
        userId: 'user_1',
        baseRevision: 1,
        deck: editedDeck
      })
    ).toThrow(RevisionConflictError);
  });
});
