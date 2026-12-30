import { and, eq, isNotNull, isNull, lt, or } from "drizzle-orm";
import {
  db,
  photoUploadsTable,
  r2StorageUploadReservationsTable,
} from "@workspace/db";
import { logger } from "./logger";
import { ObjectNotFoundError, ObjectStorageService } from "./objectStorage";

const CLEANUP_BATCH_SIZE = 200;
const STALE_UPLOAD_CLAIM_MS = 30 * 60_000;
const UNCLAIMED_PHOTO_TTL_MS = 24 * 60 * 60_000;

export async function cleanupExpiredUploadChunks(): Promise<number> {
  const storage = new ObjectStorageService();
  const now = new Date();
  const staleClaimCutoff = new Date(now.getTime() - STALE_UPLOAD_CLAIM_MS);
  const expired = await db.select({
    id: r2StorageUploadReservationsTable.id,
    objectPath: r2StorageUploadReservationsTable.objectPath,
  })
    .from(r2StorageUploadReservationsTable)
    .where(and(
      isNull(r2StorageUploadReservationsTable.uploadedAt),
      or(
        isNotNull(r2StorageUploadReservationsTable.releasedAt),
        and(
          isNull(r2StorageUploadReservationsTable.uploadStartedAt),
          lt(r2StorageUploadReservationsTable.expiresAt, now),
        ),
        and(
          isNotNull(r2StorageUploadReservationsTable.uploadStartedAt),
          lt(r2StorageUploadReservationsTable.uploadStartedAt, staleClaimCutoff),
        ),
      ),
    ))
    .limit(CLEANUP_BATCH_SIZE);

  let cleaned = 0;
  for (const reservation of expired) {
    try {
      await storage.deleteTemporaryUploadChunks(reservation.objectPath);
      try {
        await storage.deleteObjectEntity(reservation.objectPath);
      } catch (error) {
        if (!(error instanceof ObjectNotFoundError)) throw error;
      }
      await db.delete(r2StorageUploadReservationsTable)
        .where(and(
          eq(r2StorageUploadReservationsTable.id, reservation.id),
          isNull(r2StorageUploadReservationsTable.uploadedAt),
        ));
      cleaned += 1;
    } catch (error) {
      logger.warn(
        { err: error, reservationId: reservation.id },
        "Expired R2 upload chunks could not be cleaned",
      );
    }
  }

  const unclaimedCutoff = new Date(now.getTime() - UNCLAIMED_PHOTO_TTL_MS);
  const orphanedPhotos = await db.select({
    id: photoUploadsTable.id,
    objectPath: photoUploadsTable.objectPath,
  })
    .from(photoUploadsTable)
    .where(and(
      isNull(photoUploadsTable.claimedAt),
      lt(photoUploadsTable.createdAt, unclaimedCutoff),
    ))
    .limit(CLEANUP_BATCH_SIZE);
  for (const photo of orphanedPhotos) {
    try {
      await storage.deleteTemporaryUploadChunks(photo.objectPath);
      try {
        await storage.deleteObjectEntity(photo.objectPath);
      } catch (error) {
        if (!(error instanceof ObjectNotFoundError)) throw error;
      }
      await db.delete(photoUploadsTable)
        .where(and(
          eq(photoUploadsTable.id, photo.id),
          isNull(photoUploadsTable.claimedAt),
        ));
      cleaned += 1;
    } catch (error) {
      logger.warn(
        { err: error, photoUploadId: photo.id },
        "Unclaimed review photo upload could not be cleaned",
      );
    }
  }
  if (cleaned > 0) {
    logger.info({ cleaned }, "Expired R2 upload data cleaned");
  }
  return cleaned;
}
