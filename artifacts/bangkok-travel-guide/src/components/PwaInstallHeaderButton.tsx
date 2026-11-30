import { Download } from 'lucide-react';
import { requestPwaInstall } from './pwaInstallEvents';

type StandaloneNavigator = Navigator & { standalone?: boolean };

function isRunningInstalled() {
  return window.matchMedia('(display-mode: standalone)').matches
    || window.matchMedia('(display-mode: minimal-ui)').matches
    || (navigator as StandaloneNavigator).standalone === true;
}

export function PwaInstallHeaderButton() {
  if (isRunningInstalled()) return null;

  return (
    <button
      className="pwa-install-header-button"
      type="button"
      onClick={requestPwaInstall}
      aria-label="Install app"
      title="Install app"
      data-testid="button-header-install-app"
    >
      <Download size={17} aria-hidden="true" />
      <span className="sr-only">Install app</span>
    </button>
  );
}
