import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';
import {
  getOfflinePackComplete,
  PWA_OFFLINE_PACK_STATUS_EVENT,
  requestDownloadAction,
} from './pwaInstallEvents';
import { usePwaInstalledState } from './usePwaInstalledState';

export function PwaInstallHeaderButton() {
  const { locale } = useLanguage();
  const { installed, checkComplete } = usePwaInstalledState();
  const [offlinePackComplete, setOfflinePackComplete] = useState(getOfflinePackComplete);

  useEffect(() => {
    const syncOfflinePackStatus = () => setOfflinePackComplete(getOfflinePackComplete());
    window.addEventListener(PWA_OFFLINE_PACK_STATUS_EVENT, syncOfflinePackStatus);
    return () => window.removeEventListener(PWA_OFFLINE_PACK_STATUS_EVENT, syncOfflinePackStatus);
  }, []);

  if (installed || !checkComplete || offlinePackComplete) return null;

  return (
    <button
      className="pwa-install-header-button"
      type="button"
      onClick={requestDownloadAction}
      aria-label={getStaticTranslation(locale, 'Download as app')}
      title={getStaticTranslation(locale, 'Download as app')}
      data-testid="button-header-download"
    >
      <Download size={17} aria-hidden="true" />
      <span className="sr-only">{getStaticTranslation(locale, 'Download as app')}</span>
    </button>
  );
}
