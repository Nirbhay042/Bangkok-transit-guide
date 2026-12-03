import test from "node:test";
import assert from "node:assert/strict";
import { classifyR2Operations } from "../src/lib/r2OperationPolicy.ts";

test("new Cloudflare bucket configuration read actions count as Class B", () => {
  assert.deepEqual(classifyR2Operations([
    { dimensions: { actionType: "GetBucketNotificationConfiguration" }, sum: { requests: 12 } },
    { dimensions: { actionType: "GetBucketSippyConfiguration" }, sum: { requests: 3 } },
  ]), {
    classAOperations: 0,
    classBOperations: 15,
    unknownActionGroups: 0,
    unknownActionTypes: [],
  });
});

test("operation labels normalize safely and free operations do not inflate paid classes", () => {
  assert.deepEqual(classifyR2Operations([
    { dimensions: { actionType: "s3:GetObject" }, sum: { requests: "8" } },
    { dimensions: { actionType: "DeleteObject" }, sum: { requests: 4 } },
  ]), {
    classAOperations: 0,
    classBOperations: 8,
    unknownActionGroups: 0,
    unknownActionTypes: [],
  });
});

test("unrecognized operations keep both cost-class totals unavailable", () => {
  assert.deepEqual(classifyR2Operations([
    { dimensions: { actionType: "FutureBucketAction" }, sum: { requests: 1 } },
  ]), {
    classAOperations: null,
    classBOperations: null,
    unknownActionGroups: 1,
    unknownActionTypes: ["futurebucketaction"],
  });
});
