import type { Deck } from '@/lib/deck/schema';
import { deckSchema } from '@/lib/deck/schema';
import type { ProjectRecord } from '@/lib/projects/types';
import { getTemplateById } from '@/lib/templates';

export type ProjectDeckRow = {
  id: string;
  userId: string;
  title: string;
  status: ProjectRecord['status'];
  currentDeckId: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
};

export type DeckRow = {
  id: string;
  projectId: string;
  revision: number;
  deckJson: unknown;
  createdAt: Date | string;
  updatedAt: Date | string;
};

type PrismaProjectDelegate = {
  create(input: unknown): Promise<ProjectDeckRow>;
  findMany(input: unknown): Promise<ProjectDeckRow[]>;
  findFirst(input: unknown): Promise<ProjectDeckRow | null>;
  update(input: unknown): Promise<ProjectDeckRow>;
};

type PrismaDeckDelegate = {
  findFirst(input: unknown): Promise<DeckRow | null>;
  update(input: unknown): Promise<DeckRow>;
};

type PrismaDeckVersionDelegate = {
  create(input: unknown): Promise<unknown>;
};

export type PrismaProjectDeckTransaction = {
  deck: PrismaDeckDelegate;
  deckVersion: PrismaDeckVersionDelegate;
};

export type PrismaProjectDeckClient = {
  project: PrismaProjectDelegate;
  deck: PrismaDeckDelegate;
  deckVersion: PrismaDeckVersionDelegate;
  $transaction<T>(
    callback: (transaction: PrismaProjectDeckTransaction) => Promise<T>
  ): Promise<T>;
};

export class PrismaRevisionConflictError extends Error {
  constructor(readonly serverRevision: number) {
    super('REVISION_CONFLICT');
  }
}

export function createPrismaProjectDeckRepository(
  client: PrismaProjectDeckClient
) {
  return {
    async createProject(input: {
      userId: string;
      title: string;
      templateId: string;
    }): Promise<ProjectRecord> {
      getTemplateById(input.templateId);
      const row = await client.project.create({
        data: {
          userId: input.userId,
          title: input.title,
          status: 'DRAFT'
        }
      });

      return mapProjectRow(row);
    },

    async listProjects(userId: string): Promise<ProjectRecord[]> {
      const rows = await client.project.findMany({
        where: {
          userId,
          status: { not: 'ARCHIVED' }
        },
        orderBy: { updatedAt: 'desc' }
      });

      return rows.map(mapProjectRow);
    },

    async getProject(projectId: string, userId: string): Promise<ProjectRecord | null> {
      const row = await client.project.findFirst({
        where: {
          id: projectId,
          userId
        }
      });

      return row ? mapProjectRow(row) : null;
    },

    async updateProjectTitle(
      projectId: string,
      userId: string,
      title: string
    ): Promise<ProjectRecord | null> {
      const project = await this.getProject(projectId, userId);

      if (!project) {
        return null;
      }

      const row = await client.project.update({
        where: { id: projectId },
        data: { title }
      });

      return mapProjectRow(row);
    },

    async archiveProject(
      projectId: string,
      userId: string
    ): Promise<ProjectRecord | null> {
      const project = await this.getProject(projectId, userId);

      if (!project) {
        return null;
      }

      const row = await client.project.update({
        where: { id: projectId },
        data: { status: 'ARCHIVED' }
      });

      return mapProjectRow(row);
    },

    async getDeck(deckId: string, userId: string): Promise<Deck | null> {
      const row = await client.deck.findFirst({
        where: {
          id: deckId,
          project: { userId }
        }
      });

      return row ? mapDeckRow(row) : null;
    },

    async patchDeck(input: {
      deckId: string;
      userId: string;
      baseRevision: number;
      deck: Deck;
    }): Promise<{ deckId: string; revision: number; savedAt: string } | null> {
      return client.$transaction(async (transaction) => {
        const current = await transaction.deck.findFirst({
          where: {
            id: input.deckId,
            project: { userId: input.userId }
          }
        });

        if (!current) {
          return null;
        }

        if (current.revision !== input.baseRevision) {
          throw new PrismaRevisionConflictError(current.revision);
        }

        if (
          input.deck.id !== current.id ||
          input.deck.projectId !== current.projectId ||
          input.deck.schemaVersion !== 1
        ) {
          throw new Error('INVALID_DECK_SCHEMA');
        }

        const savedAt = new Date().toISOString();
        const revision = input.baseRevision + 1;
        const deckJson = deckSchema.parse({
          ...input.deck,
          revision,
          updatedAt: savedAt
        });

        await transaction.deck.update({
          where: { id: input.deckId },
          data: {
            revision,
            deckJson
          }
        });
        await transaction.deckVersion.create({
          data: {
            projectId: current.projectId,
            reason: 'manual_save',
            revision,
            deckJson
          }
        });

        return {
          deckId: input.deckId,
          revision,
          savedAt
        };
      });
    }
  };
}

export function mapProjectRow(row: ProjectDeckRow): ProjectRecord {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    status: row.status,
    currentDeckId: row.currentDeckId,
    createdAt: serializeDate(row.createdAt),
    updatedAt: serializeDate(row.updatedAt)
  };
}

export function mapDeckRow(row: DeckRow): Deck {
  const deck = deckSchema.parse({
    ...(row.deckJson as Record<string, unknown>),
    id: row.id,
    projectId: row.projectId,
    revision: row.revision,
    updatedAt: serializeDate(row.updatedAt)
  });

  return deck;
}

function serializeDate(value: Date | string) {
  return value instanceof Date ? value.toISOString() : value;
}
