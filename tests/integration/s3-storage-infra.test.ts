import { afterAll, describe, expect, it } from 'vitest';
import { parseEnv } from '@/lib/env';
import { buildObjectKey } from '@/lib/storage/object-storage';
import { createS3ObjectStorageFromEnv } from '@/lib/storage/s3';

const runRealInfraTests = process.env.RUN_REAL_INFRA_TESTS === 'true';
const describeInfra = runRealInfraTests ? describe : describe.skip;
const keysToDelete: string[] = [];

afterAll(async () => {
  if (!runRealInfraTests) {
    return;
  }

  const storage = createS3ObjectStorageFromEnv(parseEnv());
  await Promise.all(keysToDelete.map((key) => storage.deleteObject(key).catch(() => undefined)));
});

describeInfra('S3/MinIO object storage infrastructure', () => {
  it('writes and reads an object from MinIO', async () => {
    const env = parseEnv();
    const storage = createS3ObjectStorageFromEnv(env);
    const key = buildObjectKey('infra-tests', `${Date.now()}.txt`);
    keysToDelete.push(key);

    await storage.putObject({
      key,
      buffer: Buffer.from('hello minio', 'utf8'),
      contentType: 'text/plain',
      metadata: { test: 'true' }
    });
    const object = await storage.getObject(key);

    expect(object.key).toBe(key);
    expect(object.contentType).toBe('text/plain');
    expect(object.buffer.toString('utf8')).toBe('hello minio');
  });
});
