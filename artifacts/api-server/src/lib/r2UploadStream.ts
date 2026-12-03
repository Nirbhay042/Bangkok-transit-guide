import { Transform } from "node:stream";
import type { Request } from "express";
import type { ObjectStorageService } from "./objectStorage";

export class R2UploadSizeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "R2UploadSizeError";
  }
}

export async function streamRequestToR2(
  request: Request,
  storage: ObjectStorageService,
  objectPath: string,
  contentType: string,
  expectedSize: number,
): Promise<void> {
  const declaredLength = request.get("content-length");
  if (declaredLength !== undefined && Number(declaredLength) !== expectedSize) {
    throw new R2UploadSizeError("Uploaded size does not match the reserved size.");
  }

  let received = 0;
  const sizeGuard = new Transform({
    transform(chunk: Buffer | string, _encoding, callback) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      received += bytes.length;
      if (received > expectedSize) {
        callback(new R2UploadSizeError("Uploaded file is larger than its reserved size."));
        return;
      }
      callback(null, bytes);
    },
    flush(callback) {
      if (received !== expectedSize) {
        callback(new R2UploadSizeError("Uploaded size does not match the reserved size."));
        return;
      }
      callback();
    },
  });

  request.pipe(sizeGuard);
  await storage.uploadObjectEntity(objectPath, sizeGuard, contentType, expectedSize);
}
