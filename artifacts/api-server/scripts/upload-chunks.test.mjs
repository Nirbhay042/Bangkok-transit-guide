import test from "node:test";
import assert from "node:assert/strict";
import {
  getExpectedUploadPartSize,
  getUploadPartCount,
  UPLOAD_CHUNK_SIZE_BYTES,
} from "../src/lib/uploadChunks.ts";

test("three MiB chunks cover the full 100 MiB video limit", () => {
  const totalSize = 100 * 1024 * 1024;
  const count = getUploadPartCount(totalSize);

  assert.equal(count, 34);
  assert.equal(getExpectedUploadPartSize(totalSize, 1), UPLOAD_CHUNK_SIZE_BYTES);
  assert.equal(
    getExpectedUploadPartSize(totalSize, count),
    totalSize - UPLOAD_CHUNK_SIZE_BYTES * (count - 1),
  );
  assert.equal(
    Array.from({ length: count }, (_, index) =>
      getExpectedUploadPartSize(totalSize, index + 1),
    ).reduce((sum, partSize) => sum + partSize, 0),
    totalSize,
  );
});

test("upload chunk sizing rejects invalid sizes and out-of-range part numbers", () => {
  assert.throws(() => getUploadPartCount(0));
  assert.throws(() => getUploadPartCount(Number.MAX_SAFE_INTEGER + 1));
  assert.throws(() => getExpectedUploadPartSize(1024, 0));
  assert.throws(() => getExpectedUploadPartSize(1024, 2));
});
