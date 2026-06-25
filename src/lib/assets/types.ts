export type AssetType = 'IMAGE' | 'DOCUMENT' | 'PRESENTATION' | 'EXPORT';

export type AssetRecord = {
  id: string;
  userId: string;
  projectId: string | null;
  type: AssetType;
  fileName: string;
  mimeType: string;
  size: number;
  storageKey: string;
  url: string;
  checksum?: string;
  createdAt: string;
};

export type DocumentParseRecord = {
  id: string;
  assetId: string;
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
  textStorageKey?: string;
  summaryText?: string;
  charCount?: number;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
};
