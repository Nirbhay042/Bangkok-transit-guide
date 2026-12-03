type R2OperationGroup = {
  sum?: { requests?: unknown };
  dimensions?: { actionType?: unknown };
};

const CLASS_A_ACTIONS = new Set([
  "listbuckets",
  "putbucket",
  "listobjects",
  "putobject",
  "copyobject",
  "completemultipartupload",
  "createmultipartupload",
  "lifecyclestoragetiertransition",
  "listmultipartuploads",
  "uploadpart",
  "uploadpartcopy",
  "listparts",
  "putbucketencryption",
  "putbucketcors",
  "putbucketlifecycleconfiguration",
]);

const CLASS_B_ACTIONS = new Set([
  "headbucket",
  "headobject",
  "getobject",
  "usagesummary",
  "getbucketencryption",
  "getbucketlocation",
  "getbucketcors",
  "getbucketlifecycleconfiguration",
  // Cloudflare's R2 analytics also reports these newer read-only configuration lookups.
  "getbucketnotificationconfiguration",
  "getbucketsippyconfiguration",
]);

const FREE_ACTIONS = new Set(["deleteobject", "deletebucket", "abortmultipartupload"]);

function actionName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return value.split(/[.:/]/).at(-1)?.toLowerCase().replace(/[^a-z0-9]/g, "") ?? null;
}

function safeRequestCount(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

export function classifyR2Operations(rows: R2OperationGroup[]) {
  let classA = 0;
  let classB = 0;
  let unknown = 0;
  const unknownActionTypes = new Set<string>();

  for (const row of rows) {
    const name = actionName(row.dimensions?.actionType);
    const requests = safeRequestCount(row.sum?.requests);
    if (!name || requests === null) {
      unknown += 1;
      continue;
    }
    if (CLASS_A_ACTIONS.has(name)) classA += requests;
    else if (CLASS_B_ACTIONS.has(name)) classB += requests;
    else if (!FREE_ACTIONS.has(name)) {
      unknown += 1;
      unknownActionTypes.add(name);
    }
  }

  return {
    classAOperations: unknown ? null : classA,
    classBOperations: unknown ? null : classB,
    unknownActionGroups: unknown,
    unknownActionTypes: [...unknownActionTypes].slice(0, 10),
  };
}
