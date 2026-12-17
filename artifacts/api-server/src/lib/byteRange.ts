export type ByteRange = { start: number; end: number };

export function parseSingleByteRange(header: string, totalSize: number): ByteRange | null {
  if (!Number.isSafeInteger(totalSize) || totalSize < 1) return null;
  const match = header.trim().match(/^bytes=(\d*)-(\d*)$/);
  if (!match) return null;

  const first = match[1] ? Number(match[1]) : null;
  const last = match[2] ? Number(match[2]) : null;
  const start = first === null
    ? (last && last > 0 ? Math.max(totalSize - last, 0) : -1)
    : first;
  const end = first === null
    ? totalSize - 1
    : last === null
      ? totalSize - 1
      : Math.min(last, totalSize - 1);

  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    start >= totalSize ||
    end < start
  ) {
    return null;
  }
  return { start, end };
}
