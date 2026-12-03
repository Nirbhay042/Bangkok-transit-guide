import { createHash } from "node:crypto";
import { Transform } from "node:stream";
import { Storage } from "@google-cloud/storage";
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const SIDECAR = "http://127.0.0.1:1106";
const COPY_MODE = process.argv.includes("--copy");
const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID?.trim();
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME?.trim();
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID?.trim();
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY?.trim();
const PRIVATE_OBJECT_DIR = process.env.PRIVATE_OBJECT_DIR?.trim();
const PUBLIC_SEARCH_PATHS = (process.env.PUBLIC_OBJECT_SEARCH_PATHS ?? "")
  .split(",")
  .map((path) => path.trim())
  .filter(Boolean);

for (const [name, value] of Object.entries({
  R2_ACCOUNT_ID,
  R2_BUCKET_NAME,
  R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY,
  PRIVATE_OBJECT_DIR,
})) {
  if (!value) throw new Error(`Missing required storage configuration: ${name}`);
}

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  forcePathStyle: true,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
  },
});

const gcs = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${SIDECAR}/token`,
    type: "external_account",
    credential_source: {
      url: `${SIDECAR}/credential`,
      format: {
        type: "json",
        subject_token_field_name: "access_token",
      },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
});

function parseStoragePath(path) {
  const parts = path.replace(/^\/+/, "").split("/").filter(Boolean);
  const bucketName = parts.shift();
  if (!bucketName) throw new Error("A configured Replit storage path is invalid.");
  return { bucketName, prefix: parts.length ? `${parts.join("/")}/` : "" };
}

function missingR2Object(error) {
  return error?.$metadata?.httpStatusCode === 404 ||
    ["NotFound", "NoSuchKey", "NoSuchObject", "404"].includes(
      error?.name ?? error?.Code ?? error?.code ?? "",
    );
}

function targetMetadata(metadata) {
  const custom = Object.fromEntries(
    Object.entries(metadata.metadata ?? {}).map(([key, value]) => [
      key === "custom:aclPolicy" ? "aclpolicy" : key.toLowerCase().replace(/[^a-z0-9_-]/g, "-"),
      String(value),
    ]),
  );
  if (metadata.md5Hash) custom.migrationmd5 = Buffer.from(metadata.md5Hash, "base64").toString("hex");
  return custom;
}

async function* listObjects(sourcePath, destinationPrefix) {
  const { bucketName, prefix } = parseStoragePath(sourcePath);
  const bucket = gcs.bucket(bucketName);
  for await (const file of bucket.getFilesStream({ prefix })) {
    if (!file.name || file.name.endsWith("/")) continue;
    const relativeKey = file.name.startsWith(prefix) ? file.name.slice(prefix.length) : "";
    if (!relativeKey) continue;
    yield {
      file,
      destinationKey: `${destinationPrefix}${relativeKey}`,
    };
  }
}

async function* getMigrationObjects() {
  const privatePath = parseStoragePath(PRIVATE_OBJECT_DIR);
  const privateRoot = `/${privatePath.bucketName}/${privatePath.prefix}`;
  yield* listObjects(privateRoot, "");

  for (const [index, searchPath] of PUBLIC_SEARCH_PATHS.entries()) {
    const parsed = parseStoragePath(searchPath);
    const sourceRoot = `/${parsed.bucketName}/${parsed.prefix}`;
    yield* listObjects(sourceRoot, `public/${index}/`);
  }
}

async function getCurrentObjectMetadata(file) {
  const [metadata] = await file.getMetadata();
  return {
    size: Number(metadata.size ?? 0),
    contentType: metadata.contentType ?? "application/octet-stream",
    cacheControl: metadata.cacheControl,
    custom: targetMetadata(metadata),
    sourceMd5: metadata.md5Hash
      ? Buffer.from(metadata.md5Hash, "base64").toString("hex")
      : undefined,
  };
}

async function assertNoConflictingDestination(key, source) {
  try {
    const existing = await r2.send(new HeadObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: key,
    }));
    const same = Number(existing.ContentLength ?? -1) === source.size &&
      (existing.ContentType ?? "application/octet-stream") === source.contentType &&
      Boolean(source.sourceMd5) &&
      existing.Metadata?.migrationmd5 === source.sourceMd5;
    if (same) {
      const copiedMd5 = await getR2ObjectMd5(key);
      if (copiedMd5 !== source.sourceMd5) {
        throw new Error("An existing R2 copy failed its content verification.");
      }
      return "already-copied";
    }
    throw new Error("An R2 object already exists at a different or unverified destination; copy stopped to avoid overwriting it.");
  } catch (error) {
    if (missingR2Object(error)) return "missing";
    throw error;
  }
}

async function getR2ObjectMd5(key) {
  const { Body } = await r2.send(new GetObjectCommand({
    Bucket: R2_BUCKET_NAME,
    Key: key,
  }));
  if (!Body) throw new Error("R2 returned an empty object body during verification.");
  const hash = createHash("md5");
  for await (const chunk of Body) hash.update(chunk);
  return hash.digest("hex");
}

async function copyOne(file, key, source) {
  if (source.size > 5 * 1024 * 1024 * 1024) {
    throw new Error("A source file exceeds the single-request copy limit; no files were removed.");
  }

  if (!source.sourceMd5) {
    const sourceHash = createHash("md5");
    for await (const chunk of file.createReadStream()) sourceHash.update(chunk);
    source.sourceMd5 = sourceHash.digest("hex");
  }

  const destinationState = await assertNoConflictingDestination(key, source);
  if (destinationState === "already-copied") return "already-copied";

  const hash = createHash("md5");
  const sourceStream = file.createReadStream();
  const hashingStream = new Transform({
    transform(chunk, encoding, callback) {
      hash.update(chunk);
      callback(null, chunk);
    },
  });
  hashingStream.setMaxListeners(0);
  const body = sourceStream.pipe(hashingStream);
  const metadata = { ...source.custom };
  delete metadata.migrationmd5;

  await r2.send(new PutObjectCommand({
    Bucket: R2_BUCKET_NAME,
    Key: key,
    Body: body,
    ContentLength: source.size,
    ContentType: source.contentType,
    ...(source.cacheControl ? { CacheControl: source.cacheControl } : {}),
    Metadata: {
      ...metadata,
      migrationmd5: source.sourceMd5,
    },
  }));

  const copiedMd5 = hash.digest("hex");
  if (copiedMd5 !== source.sourceMd5) {
    throw new Error("A source object checksum did not match during copying.");
  }
  const head = await r2.send(new HeadObjectCommand({
    Bucket: R2_BUCKET_NAME,
    Key: key,
  }));
  if (
    Number(head.ContentLength ?? -1) !== source.size ||
    head.ContentType !== source.contentType ||
    head.Metadata?.migrationmd5 !== source.sourceMd5
  ) {
    throw new Error("An R2 copy did not pass metadata verification.");
  }
  if (await getR2ObjectMd5(key) !== copiedMd5) {
    throw new Error("An R2 copy did not pass content verification.");
  }
  return "copied";
}

try {
  let objectCount = 0;
  let totalBytes = 0;
  let copiedCount = 0;
  let alreadyCopiedCount = 0;
  for await (const object of getMigrationObjects()) {
    const source = await getCurrentObjectMetadata(object.file);
    objectCount += 1;
    totalBytes += source.size;
    if (!COPY_MODE) continue;
    const result = await copyOne(object.file, object.destinationKey, source);
    if (result === "copied") copiedCount += 1;
    else alreadyCopiedCount += 1;
    if ((copiedCount + alreadyCopiedCount) % 25 === 0) {
      console.log(`Verified ${copiedCount + alreadyCopiedCount} of ${objectCount} listed objects.`);
    }
  }
  console.log(JSON.stringify({
    mode: COPY_MODE ? "copy-and-verify" : "dry-run",
    objectCount,
    totalBytes,
    copiedCount,
    alreadyCopiedCount,
    sourcesKept: true,
  }));
} finally {
  r2.destroy();
}
