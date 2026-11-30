export const PWA_INSTALL_REQUEST_EVENT = 'bangkok-guide-install-app-request';

export function requestPwaInstall() {
  window.dispatchEvent(new Event(PWA_INSTALL_REQUEST_EVENT));
}
