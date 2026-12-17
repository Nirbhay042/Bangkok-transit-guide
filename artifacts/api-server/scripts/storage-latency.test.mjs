import assert from "node:assert/strict";
import test from "node:test";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";
import { build } from "esbuild";

// Bundle local TS helpers in memory; keep the real SDK external, with no network calls.
const filename = fileURLToPath(new URL("./storage-latency.cjs", import.meta.url));
const output = await build({
  entryPoints: [fileURLToPath(new URL("../src/lib/objectStorage.ts", import.meta.url))],
  bundle: true, write: false, format: "cjs", platform: "node", packages: "external",
});
const bundled = new Module(filename);
bundled.filename = filename;
bundled.paths = createRequire(import.meta.url).resolve.paths("@aws-sdk/client-s3");
bundled._compile(output.outputFiles[0].text, filename);
const { ObjectStorageService, ObjectNotFoundError } = bundled.exports;

function fixture(visibility = "public") {
  const calls = { metadata: 0, exists: 0, streams: 0 };
  let policy = { owner: "owner", visibility };
  const file = {
    async exists() { calls.exists++; return [true]; },
    async getMetadata() {
      calls.metadata++;
      return [{ contentType: "image/jpeg", size: 5, metadata: { "custom:aclPolicy": JSON.stringify(policy) } }];
    },
    createReadStream() { calls.streams++; return Readable.from([Buffer.from("image")]); },
  };
  const service = new ObjectStorageService();
  service.resolveR2ObjectFile = () => file;
  return { calls, file, service, setPolicy: (value) => { policy = value; } };
}

test("R2 content delivery uses one metadata request and correct headers", async () => {
  const { calls, service } = fixture();
  const { file, metadata } = await service.getObjectEntityWithMetadata("/objects/uploads/test");
  assert.equal(await service.canAccessObjectEntity({ objectFile: file, metadata }), true);
  const response = await service.downloadObject(file, 3600, metadata);
  assert.equal(await response.text(), "image");
  assert.equal(response.headers.get("Content-Type"), "image/jpeg");
  assert.equal(response.headers.get("Content-Length"), "5");
  assert.equal(response.headers.get("Cache-Control"), "public, max-age=3600");
  assert.deepEqual(calls, { metadata: 1, exists: 0, streams: 1 });
});

test("private R2 photos deny guests and other users; later requests recheck current ACL", async () => {
  const { service, calls, setPolicy } = fixture("private");
  let snapshot = await service.getObjectEntityWithMetadata("/objects/uploads/test");
  for (const userId of [undefined, "other"]) {
    assert.equal(await service.canAccessObjectEntity({ objectFile: snapshot.file, metadata: snapshot.metadata, userId }), false);
  }
  assert.equal(await service.canAccessObjectEntity({ objectFile: snapshot.file, metadata: snapshot.metadata, userId: "owner" }), true);
  setPolicy({ owner: "other", visibility: "public" });
  snapshot = await service.getObjectEntityWithMetadata("/objects/uploads/test");
  assert.equal(await service.canAccessObjectEntity({ objectFile: snapshot.file, metadata: snapshot.metadata }), true);
  assert.equal(calls.metadata, 2);
  assert.equal(calls.streams, 0);
});

test("public object lookup uses R2 prefixes and rejects path traversal", async () => {
  const { file, service } = fixture();
  const keys = [];
  service.getPublicObjectSearchPaths = () => ["public/0", "public/1"];
  service.resolvePublicR2ObjectFile = (key) => {
    keys.push(key);
    return file;
  };

  assert.equal(await service.searchPublicObject("hotel-photos/hotel.webp"), file);
  assert.deepEqual(keys, ["public/0/hotel-photos/hotel.webp"]);
  await assert.rejects(service.searchPublicObject("../private/photo.webp"), /Object not found/);
});

test("R2 metadata 404s become not-found while storage failures propagate", async () => {
  const { service, file } = fixture();
  file.getMetadata = async () => { throw { code: 404 }; };
  await assert.rejects(service.getObjectEntityWithMetadata("/objects/uploads/test"), ObjectNotFoundError);
  file.getMetadata = async () => { throw new Error("storage unavailable"); };
  await assert.rejects(service.getObjectEntityWithMetadata("/objects/uploads/test"), /storage unavailable/);
});
