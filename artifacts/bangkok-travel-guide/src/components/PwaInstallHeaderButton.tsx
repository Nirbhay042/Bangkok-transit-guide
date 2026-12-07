import { Download } from 'lucide-react';
import { requestDownloadAction } from './pwaInstallEvents';
import { usePwaInstalledState } from './usePwaInstalledState';

export function PwaInstallHeaderButton() {
  const { installed, checkComplete } = usePwaInstalledState();
  if (installed || !checkComplete) return null;

  return (
    <button
      className="pwa-install-header-button"
      type="button"
      onClick={requestDownloadAction}
      aria-label="Download"
      title="Download"
      data-testid="button-header-download"
    >
      <Download size={17} aria-hidden="true" />
      <span className="sr-only">Download</span>
    </button>
  );
}
