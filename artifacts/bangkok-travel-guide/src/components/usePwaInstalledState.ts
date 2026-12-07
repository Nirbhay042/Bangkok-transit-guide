import { useEffect, useState } from 'react';

type StandaloneNavigator = Navigator & { standalone?: boolean };
type RelatedWebApp = { platform?: string; url?: string };
type RelatedAppsNavigator = Navigator & {
  getInstalledRelatedApps?: () => Promise<RelatedWebApp[]>;
};

export const PWA_INSTALLED_STATE_EVENT = 'bkk-guide-pwa-installed';

export function isPwaRunningInstalled() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  const minimalUi = window.matchMedia?.('(display-mode: minimal-ui)').matches ?? false;
  return standalone || minimalUi || (navigator as StandaloneNavigator).standalone === true;
}

export function notifyPwaInstalled() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PWA_INSTALLED_STATE_EVENT));
  }
}

export function usePwaInstalledState() {
  const [installed, setInstalled] = useState(isPwaRunningInstalled);
  const [checkComplete, setCheckComplete] = useState(isPwaRunningInstalled);

  useEffect(() => {
    let active = true;
    const onConfirmedInstall = () => {
      setInstalled(true);
      setCheckComplete(true);
    };
    const checkRelatedWebApp = async () => {
      if (isPwaRunningInstalled()) {
        setInstalled(true);
        setCheckComplete(true);
        return;
      }

      const getInstalledRelatedApps = (navigator as RelatedAppsNavigator).getInstalledRelatedApps;
      if (typeof getInstalledRelatedApps !== 'function') {
        setCheckComplete(true);
        return;
      }

      const detectionTimeout = window.setTimeout(() => {
        if (active) setCheckComplete(true);
      }, 1500);

      try {
        const relatedApps = await getInstalledRelatedApps.call(navigator);
        const expectedManifest = new URL('manifest.webmanifest', document.baseURI);
        const thisAppIsInstalled = relatedApps.some((app) => {
          if (app.platform !== 'webapp' || !app.url) return false;
          try {
            const appManifest = new URL(app.url, document.baseURI);
            return appManifest.origin === expectedManifest.origin
              && appManifest.pathname === expectedManifest.pathname;
          } catch {
            return false;
          }
        });
        if (active && thisAppIsInstalled) setInstalled(true);
      } catch {
        // Browsers can expose the API but deny or fail the related-app check.
      } finally {
        window.clearTimeout(detectionTimeout);
        if (active) setCheckComplete(true);
      }
    };
    const syncDisplayMode = () => {
      if (isPwaRunningInstalled()) setInstalled(true);
      void checkRelatedWebApp();
    };

    void checkRelatedWebApp();
    const standaloneMode = window.matchMedia('(display-mode: standalone)');
    const minimalUiMode = window.matchMedia('(display-mode: minimal-ui)');

    window.addEventListener('appinstalled', onConfirmedInstall);
    window.addEventListener(PWA_INSTALLED_STATE_EVENT, onConfirmedInstall);
    window.addEventListener('focus', syncDisplayMode);
    document.addEventListener('visibilitychange', syncDisplayMode);
    standaloneMode.addEventListener?.('change', syncDisplayMode);
    minimalUiMode.addEventListener?.('change', syncDisplayMode);

    return () => {
      active = false;
      window.removeEventListener('appinstalled', onConfirmedInstall);
      window.removeEventListener(PWA_INSTALLED_STATE_EVENT, onConfirmedInstall);
      window.removeEventListener('focus', syncDisplayMode);
      document.removeEventListener('visibilitychange', syncDisplayMode);
      standaloneMode.removeEventListener?.('change', syncDisplayMode);
      minimalUiMode.removeEventListener?.('change', syncDisplayMode);
    };
  }, []);

  return { installed, checkComplete };
}
