import type { VideoHotelRow } from './hotel-video-listings';
import recordingBatchRows from './hotel-video-listings-recording-batch.json';
import recordingBatchTwoRows from './hotel-video-listings-recording-batch-two.json';
import recordingBatchThreeRows from './hotel-video-listings-recording-batch-three.json';

export const recordingBatchHotelRows = recordingBatchRows as unknown as VideoHotelRow[];
export const recordingBatchTwoHotelRows = recordingBatchTwoRows as unknown as VideoHotelRow[];
export const recordingBatchThreeHotelRows = recordingBatchThreeRows as unknown as VideoHotelRow[];
