export const PWA_OFFLINE_DOWNLOAD_REQUEST_EVENT = 'bangkok-guide-offline-download-request';

export function requestOfflinePackDownload() {
  window.dispatchEvent(new Event(PWA_OFFLINE_DOWNLOAD_REQUEST_EVENT));
}
