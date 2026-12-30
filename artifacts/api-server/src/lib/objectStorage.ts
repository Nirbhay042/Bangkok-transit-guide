import { randomUUID } from 'crypto';
import { PassThrough, Readable } from 'stream';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  type GetObjectCommandOutput,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  getExpectedUploadPartSize,
  getUploadPartCount,
  R2UploadChunkError,
} from './uploadChunks.ts';

import {
  canAccessObject,
  getObjectAclPolicy,
  ObjectAclPolicy,
  ObjectStorageFile,
  ObjectStorageMetadata,
  ObjectPermission,
  setObjectAclPolicy,
} from './objectAcl';

interface R2Config {
  accountId: string;
  bucketName: string;
  accessKeyId: string;
  secretAccessKey: string;
}

let r2Client: S3Client | undefined;

function getR2Config(): R2Config | null {
  const values = {
    accountId: process.env.R2_ACCOUNT_ID?.trim(),
    bucketName: process.env.R2_BUCKET_NAME?.trim(),
    accessKeyId: process.env.R2_ACCESS_KEY_ID?.trim(),
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY?.trim(),
  };
  if (!Object.values(values).some(Boolean)) return null;
  if (Object.values(values).some((value) => !value)) {
    throw new Error('Cloudflare R2 configuration is incomplete.');
  }
  return values as R2Config;
}

function getR2Client(): S3Client {
  if (r2Client) return r2Client;
  const config = getR2Config();
  if (!config) throw new Error('Cloudflare R2 is not configured.');
  r2Client = new S3Client({
    region: 'auto',
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
  return r2Client;
}

class R2ObjectFile implements ObjectStorageFile {
  private readonly config: R2Config;
  private readonly client: S3Client;

  constructor(private readonly key: string) {
    const config = getR2Config();
    if (!config) throw new Error('Cloudflare R2 is not configured.');
    this.config = config;
    this.client = getR2Client();
  }

  get name(): string {
    return this.key;
  }

  async exists(): Promise<[boolean]> {
    try {
      await this.getMetadata();
      return [true];
    } catch (error) {
      if (isMissingObject(error)) return [false];
      throw error;
    }
  }

  async getMetadata(): Promise<[ObjectStorageMetadata]> {
    try {
      const result = await this.client.send(new HeadObjectCommand({
        Bucket: this.config.bucketName,
        Key: this.key,
      }));
      const metadata = Object.fromEntries(
        Object.entries(result.Metadata ?? {}).map(([key, value]) => [
          key === 'aclpolicy' ? 'custom:aclPolicy' : key,
          value ?? '',
        ]),
      );
      return [{
        size: result.ContentLength,
        contentType: result.ContentType,
        metadata,
      }];
    } catch (error) {
      if (isMissingObject(error)) throw new ObjectNotFoundError();
      throw error;
    }
  }

  async setMetadata(options: { metadata: Record<string, string> }): Promise<void> {
    const [current] = await this.getMetadata();
    const mergedMetadata = {
      ...(current.metadata ?? {}),
      ...options.metadata,
    };
    const r2Metadata = Object.fromEntries(
      Object.entries(mergedMetadata).map(([key, value]) => [
        key === 'custom:aclPolicy' ? 'aclpolicy' : key.toLowerCase(),
        value,
      ]),
    );
    await this.client.send(new CopyObjectCommand({
      Bucket: this.config.bucketName,
      Key: this.key,
      CopySource: `${this.config.bucketName}/${this.key.split('/').map(encodeURIComponent).join('/')}`,
      MetadataDirective: 'REPLACE',
      Metadata: r2Metadata,
      ContentType: current.contentType,
    }));
  }

  createReadStream(options?: { start?: number; end?: number }): NodeJS.ReadableStream {
    const stream = new PassThrough();
    const range = options?.start !== undefined
      ? `bytes=${options.start}-${options.end ?? ''}`
      : undefined;
    void this.client.send(new GetObjectCommand({
      Bucket: this.config.bucketName,
      Key: this.key,
      Range: range,
    })).then(({ Body }) => {
      if (!Body || typeof (Body as { pipe?: unknown }).pipe !== 'function') {
        stream.destroy(new Error('R2 returned an unreadable object body.'));
        return;
      }
      (Body as NodeJS.ReadableStream).pipe(stream);
    }).catch((error: unknown) => stream.destroy(error as Error));
    return stream;
  }

  delete(): Promise<unknown> {
    return this.client.send(new DeleteObjectCommand({
      Bucket: this.config.bucketName,
      Key: this.key,
    }));
  }
}

function isMissingObject(error: unknown): boolean {
  if (error instanceof ObjectNotFoundError) return true;
  const candidate = error as {
    name?: string;
    Code?: string;
    code?: string | number;
    $metadata?: { httpStatusCode?: number };
  };
  const stringCode = typeof candidate?.code === 'string' ? candidate.code : '';
  return candidate?.$metadata?.httpStatusCode === 404 ||
    candidate?.code === 404 ||
    ['NotFound', 'NoSuchKey', 'NoSuchObject', '404'].includes(
      candidate?.name ?? candidate?.Code ?? stringCode,
    );
}

export class ObjectNotFoundError extends Error {
  constructor() {
    super('Object not found');
    this.name = 'ObjectNotFoundError';
    Object.setPrototypeOf(this, ObjectNotFoundError.prototype);
  }
}

export class ObjectStorageService {
  constructor() {}

  getPublicObjectSearchPaths(): Array<string> {
    const paths = Array.from(new Set(
      (process.env.R2_PUBLIC_PREFIXES ?? '')
        .split(',')
        .map((path) => path.trim().replace(/^\/+|\/+$/g, ''))
        .filter(Boolean),
    ));
    if (paths.length === 0) {
      throw new Error(
        'R2_PUBLIC_PREFIXES must list the public R2 object prefixes to search.',
      );
    }
    if (paths.some((path) =>
      !path.startsWith('public/') ||
      path.split('/').some((segment) => !segment || segment === '.' || segment === '..')
    )) {
      throw new Error('R2_PUBLIC_PREFIXES contains an invalid public object prefix.');
    }
    return paths;
  }

  async searchPublicObject(filePath: string): Promise<ObjectStorageFile | null> {
    const paths = this.getPublicObjectSearchPaths();
    const safePath = this.validateRelativeObjectPath(filePath);
    for (const prefix of paths) {
      const r2File = this.resolvePublicR2ObjectFile(`${prefix}/${safePath}`);
      const [exists] = await r2File.exists();
      if (exists) return r2File;
    }

    return null;
  }

  async uploadPublicObject(
    filePath: string,
    body: Buffer,
    contentType: string,
    searchPathIndex = 0,
  ): Promise<void> {
    const prefixes = this.getPublicObjectSearchPaths();
    const prefix = prefixes[searchPathIndex];
    if (!prefix) throw new Error('The requested public R2 prefix is not configured.');
    const config = getR2Config();
    if (!config) throw new Error('Cloudflare R2 is not configured.');
    await getR2Client().send(new PutObjectCommand({
      Bucket: config.bucketName,
      Key: `${prefix}/${this.validateRelativeObjectPath(filePath)}`,
      Body: body,
      ContentLength: body.length,
      ContentType: contentType,
      CacheControl: 'public, max-age=3600',
    }));
  }

  async downloadObject(
    file: ObjectStorageFile,
    cacheTtlSec: number = 3600,
    suppliedMetadata?: ObjectStorageMetadata,
  ): Promise<Response> {
    const metadata = suppliedMetadata ?? (await file.getMetadata())[0];
    const aclPolicy = await getObjectAclPolicy(file, metadata);
    const isPublic = aclPolicy?.visibility === 'public';

    const nodeStream = file.createReadStream();
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;

    const headers: Record<string, string> = {
      'Content-Type':
        (metadata.contentType as string) || 'application/octet-stream',
      'Cache-Control': `${isPublic ? 'public' : 'private'}, max-age=${cacheTtlSec}`,
    };
    if (metadata.size) {
      headers['Content-Length'] = String(metadata.size);
    }

    return new Response(webStream, { headers });
  }

  createObjectEntityUploadPath(): string {
    return `/objects/uploads/${randomUUID()}`;
  }

  async uploadObjectEntity(
    objectPath: string,
    body: Readable,
    contentType: string,
    contentLength: number,
  ): Promise<void> {
    const config = getR2Config();
    if (!config) throw new Error('Cloudflare R2 is not configured.');
    await getR2Client().send(new PutObjectCommand({
      Bucket: config.bucketName,
      Key: this.getObjectKey(objectPath),
      Body: body,
      ContentLength: contentLength,
      ContentType: contentType,
    }));
  }

  async uploadTemporaryUploadChunk(
    objectPath: string,
    partNumber: number,
    body: Readable,
    contentLength: number,
  ): Promise<void> {
    const config = getR2Config();
    if (!config) throw new Error('Cloudflare R2 is not configured.');
    const key = this.getTemporaryUploadChunkKey(objectPath, partNumber);
    await getR2Client().send(new PutObjectCommand({
      Bucket: config.bucketName,
      Key: key,
      Body: body,
      ContentLength: contentLength,
      ContentType: 'application/octet-stream',
    }));
  }

  async assembleObjectEntityUpload(
    objectPath: string,
    contentType: string,
    totalSize: number,
  ): Promise<void> {
    const config = getR2Config();
    if (!config) throw new Error('Cloudflare R2 is not configured.');
    const client = getR2Client();
    const partCount = getUploadPartCount(totalSize);
    const storage = this;
    const body = Readable.from((async function* () {
      let actualSize = 0;
      for (let partNumber = 1; partNumber <= partCount; partNumber += 1) {
        const expectedSize = getExpectedUploadPartSize(totalSize, partNumber);
        let chunk: GetObjectCommandOutput;
        try {
          chunk = await client.send(new GetObjectCommand({
            Bucket: config.bucketName,
            Key: storage.getTemporaryUploadChunkKey(objectPath, partNumber),
          }));
        } catch {
          throw new R2UploadChunkError(`Upload part ${partNumber} is missing.`);
        }
        if (!chunk.Body || chunk.ContentLength !== expectedSize) {
          throw new R2UploadChunkError(`Upload part ${partNumber} is missing or has an invalid size.`);
        }

        const stream = chunk.Body as NodeJS.ReadableStream & AsyncIterable<Uint8Array>;
        for await (const value of stream) {
          const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value);
          actualSize += bytes.length;
          if (actualSize > totalSize) {
            throw new R2UploadChunkError("Assembled upload is larger than its reservation.");
          }
          yield bytes;
        }
      }
      if (actualSize !== totalSize) {
        throw new R2UploadChunkError("Assembled upload does not match its reservation.");
      }
    })());

    await client.send(new PutObjectCommand({
      Bucket: config.bucketName,
      Key: this.getObjectKey(objectPath),
      Body: body,
      ContentLength: totalSize,
      ContentType: contentType,
    }));
    await this.deleteTemporaryUploadChunks(objectPath, totalSize);
  }

  async deleteTemporaryUploadChunks(
    objectPath: string,
    totalSize?: number,
  ): Promise<void> {
    const config = getR2Config();
    if (!config) throw new Error('Cloudflare R2 is not configured.');
    const client = getR2Client();
    if (totalSize !== undefined) {
      const partCount = getUploadPartCount(totalSize);
      await Promise.all(
        Array.from({ length: partCount }, (_, index) =>
          client.send(new DeleteObjectCommand({
            Bucket: config.bucketName,
            Key: this.getTemporaryUploadChunkKey(objectPath, index + 1),
          })),
        ),
      );
      return;
    }

    const prefix = this.getTemporaryUploadChunkPrefix(objectPath);
    let continuationToken: string | undefined;
    do {
      const page = await client.send(new ListObjectsV2Command({
        Bucket: config.bucketName,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      }));
      const keys = (page.Contents ?? [])
        .map((item) => item.Key)
        .filter((key): key is string => Boolean(key));
      await Promise.all(keys.map((Key) =>
        client.send(new DeleteObjectCommand({ Bucket: config.bucketName, Key })),
      ));
      continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (continuationToken);
  }

  async getObjectEntityFile(objectPath: string): Promise<ObjectStorageFile> {
    const r2File = this.resolveR2ObjectFile(objectPath);
    if (!r2File) throw new Error('Cloudflare R2 is not configured.');
    const [exists] = await r2File.exists();
    if (!exists) throw new ObjectNotFoundError();
    return r2File;
  }

  /** Request-local metadata serves existence, ACL, and response headers together. */
  async getObjectEntityWithMetadata(objectPath: string): Promise<{ file: ObjectStorageFile; metadata: ObjectStorageMetadata }> {
    const r2File = this.resolveR2ObjectFile(objectPath);
    try {
      if (!r2File) throw new Error('Cloudflare R2 is not configured.');
      const [metadata] = await r2File.getMetadata();
      return { file: r2File, metadata };
    } catch (error) {
      if (error instanceof ObjectNotFoundError) throw error;
      if (isMissingObject(error)) throw new ObjectNotFoundError();
      throw error;
    }
  }

  private validateRelativeObjectPath(objectPath: string): string {
    const normalized = objectPath.replace(/^\/+/, '');
    const segments = normalized.split('/');
    if (
      !normalized ||
      segments.some((segment) => !segment || segment === '.' || segment === '..')
    ) {
      throw new ObjectNotFoundError();
    }
    return normalized;
  }

  private getObjectKey(objectPath: string): string {
    if (!objectPath.startsWith('/objects/')) {
      throw new ObjectNotFoundError();
    }

    const parts = objectPath.slice(1).split('/');
    if (parts.length < 2) {
      throw new ObjectNotFoundError();
    }

    return parts.slice(1).join('/');
  }

  private getTemporaryUploadChunkKey(
    objectPath: string,
    partNumber: number,
  ): string {
    return `${this.getTemporaryUploadChunkPrefix(objectPath)}${partNumber}`;
  }

  private getTemporaryUploadChunkPrefix(objectPath: string): string {
    const objectKey = this.getObjectKey(objectPath);
    const match = /^uploads\/([0-9a-f-]{36})$/i.exec(objectKey);
    if (!match) {
      throw new ObjectNotFoundError();
    }
    return `_upload-staging/${match[1]}/`;
  }

  private resolveR2ObjectFile(objectPath: string): R2ObjectFile | null {
    if (!getR2Config()) return null;
    return new R2ObjectFile(this.getObjectKey(objectPath));
  }

  private resolvePublicR2ObjectFile(objectKey: string): R2ObjectFile {
    return new R2ObjectFile(objectKey);
  }

  async deleteObjectEntity(objectPath: string): Promise<void> {
    const r2File = this.resolveR2ObjectFile(objectPath);
    if (!r2File) throw new Error('Cloudflare R2 is not configured.');
    const [exists] = await r2File.exists();
    if (!exists) throw new ObjectNotFoundError();
    await r2File.delete();
  }

  normalizeObjectEntityPath(rawPath: string): string {
    if (rawPath.startsWith('/objects/')) return rawPath;
    const r2Config = getR2Config();
    if (r2Config) {
      try {
        const url = new URL(rawPath);
        const prefix = `/${r2Config.bucketName}/`;
        if (
          url.hostname === `${r2Config.accountId}.r2.cloudflarestorage.com` &&
          url.pathname.startsWith(prefix)
        ) {
          return `/objects/${decodeURIComponent(url.pathname.slice(prefix.length))}`;
        }
      } catch {
        // Non-URL paths continue through the legacy GCS normalization.
      }
    }
    try {
      const url = new URL(rawPath);
      if (url.protocol !== 'https:' || url.hostname !== 'storage.googleapis.com') {
        return rawPath;
      }
      const legacyPrivateDir = process.env.PRIVATE_OBJECT_DIR?.trim();
      if (!legacyPrivateDir) return rawPath;
      let objectEntityDir = legacyPrivateDir.startsWith('/')
        ? legacyPrivateDir
        : `/${legacyPrivateDir}`;
      if (!objectEntityDir.endsWith('/')) objectEntityDir = `${objectEntityDir}/`;
      const rawObjectPath = decodeURIComponent(url.pathname);
      if (!rawObjectPath.startsWith(objectEntityDir)) return rawPath;
      return `/objects/${rawObjectPath.slice(objectEntityDir.length)}`;
    } catch {
      return rawPath;
    }
  }

  async trySetObjectEntityAclPolicy(
    rawPath: string,
    aclPolicy: ObjectAclPolicy,
  ): Promise<string> {
    const normalizedPath = this.normalizeObjectEntityPath(rawPath);
    if (!normalizedPath.startsWith('/')) {
      return normalizedPath;
    }

    const objectFile = await this.getObjectEntityFile(normalizedPath);
    await setObjectAclPolicy(objectFile, aclPolicy);
    return normalizedPath;
  }

  async canAccessObjectEntity({
    userId,
    objectFile,
    requestedPermission,
    metadata,
  }: {
    userId?: string;
    objectFile: ObjectStorageFile;
    requestedPermission?: ObjectPermission;
    metadata?: ObjectStorageMetadata;
  }): Promise<boolean> {
    return canAccessObject({
      userId,
      objectFile,
      requestedPermission: requestedPermission ?? ObjectPermission.READ,
      metadata,
    });
  }
}

