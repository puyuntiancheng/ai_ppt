import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  type GetObjectCommandOutput
} from '@aws-sdk/client-s3';
import type { AppEnv } from '@/lib/env';
import type { ObjectStorage, PutObjectInput, StoredObject } from './object-storage';

type S3Sender = {
  send(command: PutObjectCommand | GetObjectCommand | DeleteObjectCommand): Promise<unknown>;
};

export type S3ObjectStorageConfig = {
  bucket: string;
  client: S3Sender;
};

export function createS3ClientFromEnv(env: Pick<
  AppEnv,
  | 'S3_ENDPOINT'
  | 'S3_REGION'
  | 'S3_ACCESS_KEY_ID'
  | 'S3_SECRET_ACCESS_KEY'
  | 'S3_FORCE_PATH_STYLE'
>) {
  return new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY
    }
  });
}

export function createS3ObjectStorage(config: S3ObjectStorageConfig): ObjectStorage {
  return {
    async putObject(input: PutObjectInput) {
      await config.client.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: input.key,
          Body: input.buffer,
          ContentType: input.contentType,
          Metadata: input.metadata
        })
      );

      return { key: input.key };
    },

    async getObject(key: string): Promise<StoredObject> {
      const output = (await config.client.send(
        new GetObjectCommand({
          Bucket: config.bucket,
          Key: key
        })
      )) as GetObjectCommandOutput;

      return {
        key,
        buffer: await readBodyToBuffer(output.Body),
        contentType: output.ContentType,
        contentLength: output.ContentLength
      };
    },

    async deleteObject(key: string) {
      await config.client.send(
        new DeleteObjectCommand({
          Bucket: config.bucket,
          Key: key
        })
      );
    }
  };
}

export function createS3ObjectStorageFromEnv(
  env: Pick<
    AppEnv,
    | 'S3_BUCKET'
    | 'S3_ENDPOINT'
    | 'S3_REGION'
    | 'S3_ACCESS_KEY_ID'
    | 'S3_SECRET_ACCESS_KEY'
    | 'S3_FORCE_PATH_STYLE'
  >
) {
  return createS3ObjectStorage({
    bucket: env.S3_BUCKET,
    client: createS3ClientFromEnv(env)
  });
}

async function readBodyToBuffer(body: GetObjectCommandOutput['Body']) {
  if (!body) {
    return Buffer.alloc(0);
  }

  if (Buffer.isBuffer(body)) {
    return body;
  }

  if (body instanceof Uint8Array) {
    return Buffer.from(body);
  }

  if (typeof body === 'string') {
    return Buffer.from(body);
  }

  if ('transformToByteArray' in body && typeof body.transformToByteArray === 'function') {
    return Buffer.from(await body.transformToByteArray());
  }

  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Buffer | Uint8Array | string>) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return Buffer.concat(chunks);
}
