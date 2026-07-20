export type ProjectStatus =
  | 'DRAFT'
  | 'GENERATING'
  | 'READY'
  | 'EXPORTING'
  | 'FAILED'
  | 'ARCHIVED';

export type ProjectRecord = {
  id: string;
  userId: string;
  title: string;
  templateId: string;
  outline?: import('@/lib/ai/schemas').Outline;
  status: ProjectStatus;
  currentDeckId: string | null;
  createdAt: string;
  updatedAt: string;
};
