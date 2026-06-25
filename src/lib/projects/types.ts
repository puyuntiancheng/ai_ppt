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
  status: ProjectStatus;
  currentDeckId: string | null;
  createdAt: string;
  updatedAt: string;
};
