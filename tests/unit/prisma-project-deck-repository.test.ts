import { describe, expect, it, vi } from 'vitest';
import { MockAIProvider } from '@/lib/ai/mock-provider';
import { slideContentListSchema } from '@/lib/ai/schemas';
import type { Deck } from '@/lib/deck/schema';
import {
  createPrismaProjectDeckRepository,
  mapDeckRow,
  mapProjectRow,
  PrismaRevisionConflictError,
  type DeckRow,
  type PrismaProjectDeckClient,
  type ProjectDeckRow
} from '@/lib/db/project-deck-repository';
import { buildDeck } from '@/lib/layout/build-deck';
import { getTemplateById } from '@/lib/templates';

const now = new Date('2026-06-23T09:00:00.000Z');

function createProjectRow(overrides: Partial<ProjectDeckRow> = {}): ProjectDeckRow {
  return {
    id: 'project_1',
    userId: 'user_1',
    title: '项目 A',
    status: 'DRAFT',
    currentDeckId: null,
    createdAt: now,
    updatedAt: now,
    ...overrides
  };
}

async function createDeckFixture(): Promise<Deck> {
  const provider = new MockAIProvider();
  const slideContent = await provider.generateJson({
    systemPrompt: '',
    userPrompt: '',
    schemaName: 'SlideContentList',
    schema: slideContentListSchema
  });

  return buildDeck({
    projectId: 'project_1',
    title: '项目 A',
    template: getTemplateById('business-report'),
    slides: slideContent
  }).deck;
}

function createDeckRow(deck: Deck, overrides: Partial<DeckRow> = {}): DeckRow {
  return {
    id: deck.id,
    projectId: deck.projectId,
    revision: deck.revision,
    deckJson: deck,
    createdAt: now,
    updatedAt: now,
    ...overrides
  };
}

describe('Prisma project/deck repository', () => {
  it('maps Prisma project and deck rows to runtime records', async () => {
    const project = mapProjectRow(createProjectRow({ currentDeckId: 'deck_1' }));
    const deck = await createDeckFixture();
    const mappedDeck = mapDeckRow(createDeckRow(deck, { revision: 7 }));

    expect(project.createdAt).toBe('2026-06-23T09:00:00.000Z');
    expect(project.currentDeckId).toBe('deck_1');
    expect(mappedDeck.revision).toBe(7);
    expect(mappedDeck.updatedAt).toBe('2026-06-23T09:00:00.000Z');
  });

  it('creates and lists projects through Prisma delegates', async () => {
    const projectRow = createProjectRow();
    const client = {
      project: {
        create: vi.fn().mockResolvedValue(projectRow),
        findMany: vi.fn().mockResolvedValue([projectRow]),
        findFirst: vi.fn(),
        update: vi.fn()
      },
      deck: {},
      deckVersion: {},
      $transaction: vi.fn()
    } as unknown as PrismaProjectDeckClient;
    const repository = createPrismaProjectDeckRepository(client);

    const created = await repository.createProject({
      userId: 'user_1',
      title: '项目 A',
      templateId: 'business-report'
    });
    const listed = await repository.listProjects('user_1');

    expect(created.id).toBe('project_1');
    expect(listed).toHaveLength(1);
    expect(client.project.create).toHaveBeenCalledWith({
      data: {
        userId: 'user_1',
        title: '项目 A',
        templateId: 'business-report',
        status: 'DRAFT'
      }
    });
    expect(client.project.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user_1',
        status: { not: 'ARCHIVED' }
      },
      orderBy: { updatedAt: 'desc' }
    });
  });

  it('patches decks with compare-and-set revision checks', async () => {
    const deck = await createDeckFixture();
    const deckRow = createDeckRow(deck, { revision: 1 });
    const transaction = {
      deck: {
        findFirst: vi.fn().mockResolvedValue(deckRow),
        update: vi.fn().mockResolvedValue({ ...deckRow, revision: 2 })
      },
      deckVersion: {
        create: vi.fn().mockResolvedValue({})
      }
    };
    const client = {
      project: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn()
      },
      deck: transaction.deck,
      deckVersion: transaction.deckVersion,
      $transaction: vi.fn(async (callback) => callback(transaction))
    } as unknown as PrismaProjectDeckClient;
    const repository = createPrismaProjectDeckRepository(client);

    const result = await repository.patchDeck({
      deckId: deck.id,
      userId: 'user_1',
      baseRevision: 1,
      deck
    });

    expect(result?.revision).toBe(2);
    expect(transaction.deck.findFirst).toHaveBeenCalledWith({
      where: {
        id: deck.id,
        project: { userId: 'user_1' }
      }
    });
    expect(transaction.deck.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: deck.id },
        data: expect.objectContaining({
          revision: 2
        })
      })
    );
    expect(transaction.deckVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          projectId: deck.projectId,
          reason: 'manual_save',
          revision: 2
        })
      })
    );
  });

  it('raises a revision conflict when the database revision changed', async () => {
    const deck = await createDeckFixture();
    const transaction = {
      deck: {
        findFirst: vi.fn().mockResolvedValue(createDeckRow(deck, { revision: 3 })),
        update: vi.fn()
      },
      deckVersion: {
        create: vi.fn()
      }
    };
    const client = {
      project: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn()
      },
      deck: transaction.deck,
      deckVersion: transaction.deckVersion,
      $transaction: vi.fn(async (callback) => callback(transaction))
    } as unknown as PrismaProjectDeckClient;
    const repository = createPrismaProjectDeckRepository(client);

    await expect(
      repository.patchDeck({
        deckId: deck.id,
        userId: 'user_1',
        baseRevision: 1,
        deck
      })
    ).rejects.toThrow(PrismaRevisionConflictError);
    expect(transaction.deck.update).not.toHaveBeenCalled();
  });
});
