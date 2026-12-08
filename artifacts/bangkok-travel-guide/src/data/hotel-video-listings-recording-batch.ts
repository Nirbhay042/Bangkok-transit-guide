import type { VideoHotelRow } from './hotel-video-listings';
import recordingBatchRows from './hotel-video-listings-recording-batch.json';

export const recordingBatchHotelRows = recordingBatchRows as unknown as VideoHotelRow[];
