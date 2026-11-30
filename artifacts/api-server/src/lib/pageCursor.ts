// Retain PostgreSQL's microsecond timestamp text: converting the cursor through
// JavaScript Date would truncate it and skip/duplicate rows at page boundaries.
export interface PageCursor {
  time: string;
  id: string;
}

export function encodePageCursor(kind: string, cursor: PageCursor): string {
  return Buffer.from(JSON.stringify({ kind, ...cursor })).toString("base64url");
}

export function decodePageCursor(
  value: string | undefined,
  kind: string,
  photo = false,
): PageCursor | undefined {
  if (value === undefined) return undefined;
  if (!value || value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("Invalid pagination cursor");
  }
  try {
    const cursor = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    const validId = photo
      ? /^(review|memory):[1-9]\d{0,9}$/
      : /^[1-9]\d{0,9}$/;
    if (
      cursor.kind !== kind ||
      typeof cursor.time !== "string" ||
      !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}(?::?\d{2})?)$/.test(cursor.time) ||
      !Number.isFinite(Date.parse(cursor.time)) ||
      typeof cursor.id !== "string" ||
      !validId.test(cursor.id) ||
      Number(cursor.id.split(":").at(-1)) > 2147483647
    ) throw new Error();
    const [year, month, day, hour, minute, second] = cursor.time
      .slice(0, 19).split(/[- T:]/).map(Number);
    if (
      year < 1 || month < 1 || month > 12 || day < 1 ||
      day > new Date(Date.UTC(year, month, 0)).getUTCDate() ||
      hour > 23 || minute > 59 || second > 59
    ) throw new Error();
    return { time: cursor.time, id: cursor.id };
  } catch {
    throw new Error("Invalid pagination cursor");
  }
}

export function pageResult<T extends { cursorTime: string; id: string | number }>(
  rows: T[],
  limit: number,
  kind: string,
): { page: T[]; nextCursor: string | null } {
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    page,
    nextCursor: rows.length > limit && last
      ? encodePageCursor(kind, { time: last.cursorTime, id: String(last.id) })
      : null,
  };
}
