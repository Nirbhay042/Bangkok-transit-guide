import { customFetch } from "@workspace/api-client-react";

type UploadPartResponse = {
  partNumber: number;
  received: boolean;
};

type UploadFileInChunksInput = {
  file: File;
  uploadUrl: string;
  chunkSizeBytes: number;
};

export async function uploadFileInChunks({
  file,
  uploadUrl,
  chunkSizeBytes,
}: UploadFileInChunksInput): Promise<void> {
  if (
    !Number.isSafeInteger(chunkSizeBytes)
    || chunkSizeBytes < 1
    || chunkSizeBytes > 3 * 1024 * 1024
    || file.size < 1
  ) {
    throw new Error("The upload size or chunk size is invalid.");
  }

  const partCount = Math.ceil(file.size / chunkSizeBytes);
  const chunkUrl = new URL(uploadUrl, window.location.origin);
  for (let partNumber = 1; partNumber <= partCount; partNumber += 1) {
    chunkUrl.searchParams.set("partNumber", String(partNumber));
    const start = (partNumber - 1) * chunkSizeBytes;
    const end = Math.min(file.size, start + chunkSizeBytes);
    const result = await customFetch<UploadPartResponse>(chunkUrl, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file.slice(start, end),
      credentials: "include",
      responseType: "json",
    });
    if (result.partNumber !== partNumber || !result.received) {
      throw new Error(`Upload part ${partNumber} was not accepted.`);
    }
  }
}

export async function completeReviewPhotoUpload(objectPath: string): Promise<void> {
  await customFetch<{ uploaded: boolean }>("/api/storage/uploads/complete", {
    method: "POST",
    body: JSON.stringify({ objectPath }),
    credentials: "include",
    responseType: "json",
  });
}
