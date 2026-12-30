export const UPLOAD_CHUNK_SIZE_BYTES = 3 * 1024 * 1024;
export const UPLOAD_RESERVATION_TTL_MS = 2 * 60 * 60_000;

export class R2UploadChunkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "R2UploadChunkError";
  }
}

export function getUploadPartCount(totalSize: number): number {
  if (!Number.isSafeInteger(totalSize) || totalSize < 1) {
    throw new R2UploadChunkError("Upload size must be a positive safe integer.");
  }
  return Math.ceil(totalSize / UPLOAD_CHUNK_SIZE_BYTES);
}

export function getExpectedUploadPartSize(
  totalSize: number,
  partNumber: number,
): number {
  const partCount = getUploadPartCount(totalSize);
  if (!Number.isSafeInteger(partNumber) || partNumber < 1 || partNumber > partCount) {
    throw new R2UploadChunkError("Upload part number is out of range.");
  }
  return Math.min(
    UPLOAD_CHUNK_SIZE_BYTES,
    totalSize - (partNumber - 1) * UPLOAD_CHUNK_SIZE_BYTES,
  );
}
