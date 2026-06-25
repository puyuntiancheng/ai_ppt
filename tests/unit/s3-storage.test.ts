import { describe, expect, it, vi } from 'vitest';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand
} from '@aws-sdk/client-s3';
import { buildObjectKey } from '@/lib/storage/object-storage';
import { createS3ObjectStorage } from '@/lib/storage/s3';

describe('S3 object storage', () => {
  it('builds safe object keys', () => {
    expect(buildObjectKey('assets', 'user 1', 'asset/01', '演示 文档.txt')).toBe(
      'assets/user-1/asset/01/-.txt'
    );
    expect(buildObjectKey(' exports ', 'user\\deck', 'report.pptx')).toBe(
      'exports/user/deck/report.pptx'
    );
  });

  it('puts, gets, and deletes objects through S3 commands', async () => {
    const send = vi.fn(async (command) => {
      if (command instanceof GetObjectCommand) {
        return {
          Body: Buffer.from('hello'),
          ContentType: 'text/plain',
          ContentLength: 5
        };
      }

      return {};
    });
    const storage = createS3ObjectStorage({
      bucket: 'ai-ppt',
      client: { send }
    });

    await storage.putObject({
      key: 'assets/user/file.txt',
      buffer: Buffer.from('hello'),
      contentType: 'text/plain',
      metadata: { assetId: 'asset_1' }
    });
    const object = await storage.getObject('assets/user/file.txt');
    await storage.deleteObject('assets/user/file.txt');

    expect(send.mock.calls[0][0]).toBeInstanceOf(PutObjectCommand);
    expect(send.mock.calls[0][0].input).toMatchObject({
      Bucket: 'ai-ppt',
      Key: 'assets/user/file.txt',
      ContentType: 'text/plain',
      Metadata: { assetId: 'asset_1' }
    });
    expect(object.buffer.toString()).toBe('hello');
    expect(object.contentType).toBe('text/plain');
    expect(send.mock.calls[2][0]).toBeInstanceOf(DeleteObjectCommand);
  });
});
