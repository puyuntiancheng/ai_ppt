export type JobType =
  | 'PARSE_DOCUMENT'
  | 'IMPORT_PPTX'
  | 'GENERATE_OUTLINE'
  | 'GENERATE_DECK'
  | 'EXPORT_PPTX'
  | 'EXPORT_PDF';

export type JobStatus =
  | 'PENDING'
  | 'RUNNING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'CANCELLED';

export type JobRecord = {
  id: string;
  type: JobType;
  status: JobStatus;
  progress: number;
  attempts: number;
};
