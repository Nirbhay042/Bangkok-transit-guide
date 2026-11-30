export const PWA_DOWNLOAD_REQUEST_EVENT = 'bangkok-guide-download-request';

export function requestDownloadAction() {
  window.dispatchEvent(new Event(PWA_DOWNLOAD_REQUEST_EVENT));
}
