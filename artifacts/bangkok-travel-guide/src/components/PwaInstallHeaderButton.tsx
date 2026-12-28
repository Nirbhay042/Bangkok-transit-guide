import { Download } from 'lucide-react';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';
import { requestDownloadAction } from './pwaInstallEvents';
import { usePwaInstalledState } from './usePwaInstalledState';
import {
  getAndroidApkDownloadUrl,
  isAndroidBrowser,
  isBundledAndroidApp,
} from '../lib/pwa-display-mode';

export function PwaInstallHeaderButton() {
  const { locale } = useLanguage();
  const { runningInstalled, checkComplete } = usePwaInstalledState();

  if (runningInstalled || !checkComplete || isBundledAndroidApp()) return null;

  if (isAndroidBrowser()) {
    return (
      <a
        className="pwa-install-header-button"
        href={getAndroidApkDownloadUrl()}
        download="BangkokTransitGuide.apk"
        type="application/vnd.android.package-archive"
        aria-label={getStaticTranslation(locale, 'Download as app')}
        title={getStaticTranslation(locale, 'Download as app')}
        data-testid="button-header-download"
      >
        <Download size={17} aria-hidden="true" />
        <span className="sr-only">{getStaticTranslation(locale, 'Download as app')}</span>
      </a>
    );
  }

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
