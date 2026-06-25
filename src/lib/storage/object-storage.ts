export type PutObjectInput = {
  key: string;
  buffer: Buffer;
  contentType: string;
  metadata?: Record<string, string>;
};

export type StoredObject = {
  key: string;
  buffer: Buffer;
  contentType?: string;
  contentLength?: number;
};

export interface ObjectStorage {
  putObject(input: PutObjectInput): Promise<{ key: string }>;
  getObject(key: string): Promise<StoredObject>;
  deleteObject(key: string): Promise<void>;
}

export function buildObjectKey(...parts: string[]) {
  return parts
    .map((part) =>
      part
        .trim()
        .replace(/\\/g, '/')
        .split('/')
        .map(sanitizeObjectKeySegment)
        .filter(Boolean)
        .join('/')
    )
    .filter(Boolean)
    .join('/');
}

function sanitizeObjectKeySegment(segment: string) {
  return segment
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .replace(/-+/g, '-')
    .slice(0, 120);
}
