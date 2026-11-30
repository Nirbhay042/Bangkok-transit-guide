import { Download } from 'lucide-react';
import { requestOfflinePackDownload } from './pwaInstallEvents';

export function PwaInstallHeaderButton() {
  return (
    <button
      className="pwa-install-header-button"
      type="button"
      onClick={requestOfflinePackDownload}
      aria-label="Download"
      title="Download"
      data-testid="button-header-download"
    >
      <Download size={17} aria-hidden="true" />
      <span className="sr-only">Download</span>
    </button>
  );
}
