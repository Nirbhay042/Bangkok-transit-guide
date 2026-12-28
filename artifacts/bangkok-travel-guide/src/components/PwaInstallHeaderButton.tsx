import { Download } from 'lucide-react';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';
import { requestDownloadAction } from './pwaInstallEvents';
import { usePwaInstalledState } from './usePwaInstalledState';

export function PwaInstallHeaderButton() {
  const { locale } = useLanguage();
  const { runningInstalled, checkComplete } = usePwaInstalledState();

  if (runningInstalled || !checkComplete) return null;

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
