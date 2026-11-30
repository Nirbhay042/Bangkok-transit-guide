import { Download } from 'lucide-react';
import { requestDownloadAction } from './pwaInstallEvents';

export function PwaInstallHeaderButton() {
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
