import { randomUUID } from 'crypto';
import { PassThrough, Readable } from 'stream';
import { File, Storage } from '@google-cloud/storage';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

import {
  canAccessObject,
  getObjectAclPolicy,
  ObjectAclPolicy,
  ObjectStorageFile,
  ObjectStorageMetadata,
  ObjectPermission,
  setObjectAclPolicy,
} from './objectAcl';

const REPLIT_SIDECAR_ENDPOINT = 'http://127.0.0.1:1106';

export const objectStorageClient = new Storage({
  credentials: {
    audience: 'replit',
    subject_token_type: 'access_token',
    token_url: `${REPLIT_SIDECAR_ENDPOINT}/token`,
    type: 'external_account',
    credential_source: {
      url: `${REPLIT_SIDECAR_ENDPOINT}/credential`,
      format: {
        type: 'json',
        subject_token_field_name: 'access_token',
      },
    },
    universe_domain: 'googleapis.com',
  },
  projectId: '',
});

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

class GcsObjectFile implements ObjectStorageFile {
  constructor(readonly file: File) {}

  get name(): string {
    return this.file.name;
  }

  exists(): Promise<[boolean]> {
    return this.file.exists();
  }

  async getMetadata(): Promise<[ObjectStorageMetadata]> {
    const [metadata] = await this.file.getMetadata();
    const customMetadata = Object.fromEntries(
      Object.entries(metadata.metadata ?? {}).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    );
    return [{
      size: metadata.size,
      contentType: metadata.contentType,
      metadata: customMetadata,
    }];
  }

  setMetadata(options: { metadata: Record<string, string> }): Promise<unknown> {
    return this.file.setMetadata({ metadata: options.metadata });
  }

  createReadStream(options?: { start?: number; end?: number }): NodeJS.ReadableStream {
    return this.file.createReadStream(options);
  }

  delete(options?: { ignoreNotFound?: boolean }): Promise<unknown> {
    return this.file.delete(options);
  }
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
    code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return candidate?.$metadata?.httpStatusCode === 404 ||
    ['NotFound', 'NoSuchKey', 'NoSuchObject', '404'].includes(
      candidate?.name ?? candidate?.Code ?? candidate?.code ?? '',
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
    const pathsStr = process.env.PUBLIC_OBJECT_SEARCH_PATHS || '';
    const paths = Array.from(
      new Set(
        pathsStr
          .split(',')
          .map((path) => path.trim())
          .filter((path) => path.length > 0),
      ),
    );
    if (paths.length === 0) {
      throw new Error(
        "PUBLIC_OBJECT_SEARCH_PATHS not set. Create a bucket in 'Object Storage' " +
          'tool and set PUBLIC_OBJECT_SEARCH_PATHS env var (comma-separated paths).',
      );
    }
    return paths;
  }

  getPrivateObjectDir(): string {
    const dir = process.env.PRIVATE_OBJECT_DIR || '';
    if (!dir) {
      throw new Error(
        "PRIVATE_OBJECT_DIR not set. Create a bucket in 'Object Storage' " +
          'tool and set PRIVATE_OBJECT_DIR env var.',
      );
    }
    return dir;
  }

  async searchPublicObject(filePath: string): Promise<ObjectStorageFile | null> {
    const paths = this.getPublicObjectSearchPaths();
    for (const [index, searchPath] of paths.entries()) {
      if (getR2Config()) {
        const r2File = new R2ObjectFile(`public/${index}/${filePath}`);
        const [r2Exists] = await r2File.exists();
        if (r2Exists) return r2File;
      }
      const fullPath = `${searchPath}/${filePath}`;

      const { bucketName, objectName } = parseObjectPath(fullPath);
      const bucket = objectStorageClient.bucket(bucketName);
      const file = bucket.file(objectName);

      const [exists] = await file.exists();
      if (exists) {
        return new GcsObjectFile(file);
      }
    }

    return null;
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

  async getObjectEntityFile(objectPath: string): Promise<ObjectStorageFile> {
    const r2File = this.resolveR2ObjectFile(objectPath);
    if (r2File) {
      const [r2Exists] = await r2File.exists();
      if (r2Exists) return r2File;
    }
    const gcsFile = this.resolveGcsObjectFile(objectPath);
    const [gcsExists] = await gcsFile.exists();
    if (!gcsExists) throw new ObjectNotFoundError();
    return gcsFile;
  }

  /** Request-local metadata serves existence, ACL, and response headers together. */
  async getObjectEntityWithMetadata(objectPath: string): Promise<{ file: ObjectStorageFile; metadata: ObjectStorageMetadata }> {
    const r2File = this.resolveR2ObjectFile(objectPath);
    if (r2File) {
      try {
        const [metadata] = await r2File.getMetadata();
        return { file: r2File, metadata };
      } catch (error) {
        if (!(error instanceof ObjectNotFoundError)) throw error;
      }
    }

    const gcsFile = this.resolveGcsObjectFile(objectPath);
    try {
      const [metadata] = await gcsFile.getMetadata();
      return { file: gcsFile, metadata };
    } catch (error) {
      if ((error as { code?: number }).code === 404) throw new ObjectNotFoundError();
      throw error;
    }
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

  private resolveR2ObjectFile(objectPath: string): R2ObjectFile | null {
    if (!getR2Config()) return null;
    return new R2ObjectFile(this.getObjectKey(objectPath));
  }

  private resolveGcsObjectFile(objectPath: string): GcsObjectFile {
    const entityId = this.getObjectKey(objectPath);
    let entityDir = this.getPrivateObjectDir();
    if (!entityDir.endsWith('/')) {
      entityDir = `${entityDir}/`;
    }
    const objectEntityPath = `${entityDir}${entityId}`;
    const { bucketName, objectName } = parseObjectPath(objectEntityPath);
    const bucket = objectStorageClient.bucket(bucketName);
    return new GcsObjectFile(bucket.file(objectName));
  }

  async deleteObjectEntity(objectPath: string): Promise<void> {
    const r2File = this.resolveR2ObjectFile(objectPath);
    const gcsFile = this.resolveGcsObjectFile(objectPath);
    const [r2Exists] = r2File ? await r2File.exists() : [false];
    const [gcsExists] = await gcsFile.exists();
    if (!r2Exists && !gcsExists) throw new ObjectNotFoundError();
    if (r2Exists && r2File) await r2File.delete();
    if (gcsExists) await gcsFile.delete({ ignoreNotFound: true });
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
    if (!rawPath.startsWith('https://storage.googleapis.com/')) {
      return rawPath;
    }

    const url = new URL(rawPath);
    const rawObjectPath = url.pathname;

    let objectEntityDir = this.getPrivateObjectDir();
    if (!objectEntityDir.endsWith('/')) {
      objectEntityDir = `${objectEntityDir}/`;
    }

    if (!rawObjectPath.startsWith(objectEntityDir)) {
      return rawObjectPath;
    }

    const entityId = rawObjectPath.slice(objectEntityDir.length);
    return `/objects/${entityId}`;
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

function parseObjectPath(path: string): {
  bucketName: string;
  objectName: string;
} {
  if (!path.startsWith('/')) {
    path = `/${path}`;
  }
  const pathParts = path.split('/');
  if (pathParts.length < 3) {
    throw new Error('Invalid path: must contain at least a bucket name');
  }

  const bucketName = pathParts[1];
  const objectName = pathParts.slice(2).join('/');

  return {
    bucketName,
    objectName,
  };
}

