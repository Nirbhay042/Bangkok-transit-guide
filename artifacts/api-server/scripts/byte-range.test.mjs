import test from "node:test";
import assert from "node:assert/strict";
import { parseSingleByteRange } from "../src/lib/byteRange.ts";

test("parses bounded and open-ended byte ranges", () => {
  assert.deepEqual(parseSingleByteRange("bytes=5-9", 20), { start: 5, end: 9 });
  assert.deepEqual(parseSingleByteRange("bytes=5-", 20), { start: 5, end: 19 });
  assert.deepEqual(parseSingleByteRange("bytes=-5", 20), { start: 15, end: 19 });
});

test("clamps ranges at the end of the media file", () => {
  assert.deepEqual(parseSingleByteRange("bytes=18-30", 20), { start: 18, end: 19 });
  assert.deepEqual(parseSingleByteRange("bytes=-50", 20), { start: 0, end: 19 });
});

test("rejects malformed, multi-part and unsatisfiable ranges", () => {
  assert.equal(parseSingleByteRange("bytes=20-", 20), null);
  assert.equal(parseSingleByteRange("bytes=8-3", 20), null);
  assert.equal(parseSingleByteRange("bytes=-0", 20), null);
  assert.equal(parseSingleByteRange("bytes=1-2,4-5", 20), null);
  assert.equal(parseSingleByteRange("items=1-2", 20), null);
});
