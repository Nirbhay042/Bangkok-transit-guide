export const PWA_DOWNLOAD_REQUEST_EVENT = 'bangkok-guide-download-request';
export const PWA_OFFLINE_PACK_START_EVENT = 'bangkok-guide-offline-pack-start';
export const PWA_OFFLINE_PACK_STATUS_EVENT = 'bangkok-guide-offline-pack-status';

let offlinePackComplete = false;

export function getOfflinePackComplete() {
  return offlinePackComplete;
}

export function publishOfflinePackStatus(complete: boolean) {
  offlinePackComplete = complete;
  window.dispatchEvent(new Event(PWA_OFFLINE_PACK_STATUS_EVENT));
}

export function requestDownloadAction() {
  window.dispatchEvent(new Event(PWA_DOWNLOAD_REQUEST_EVENT));
}

export function requestOfflinePackDownload() {
  window.dispatchEvent(new Event(PWA_OFFLINE_PACK_START_EVENT));
}
