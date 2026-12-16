import { useEffect, useRef, useState } from 'react';

type StandaloneNavigator = Navigator & { standalone?: boolean };
type RelatedInstalledApp = { id?: string; platform?: string; url?: string };
type RelatedAppsNavigator = Navigator & {
  getInstalledRelatedApps?: () => Promise<RelatedInstalledApp[]>;
};

export const PWA_INSTALLED_STATE_EVENT = 'bkk-guide-pwa-installed';
export const ANDROID_TWA_PACKAGE_ID = 'com.bangkoktransitguide.app';

export type InstalledAppKind = 'android-twa' | 'webapp';

export function isPwaRunningInstalled() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  const minimalUi = window.matchMedia?.('(display-mode: minimal-ui)').matches ?? false;
  const fullscreen = window.matchMedia?.('(display-mode: fullscreen)').matches ?? false;
  const windowControlsOverlay = window.matchMedia?.('(display-mode: window-controls-overlay)').matches ?? false;
  const launchedFromAndroidTwa = document.referrer.startsWith(`android-app://${ANDROID_TWA_PACKAGE_ID}`);
  return standalone
    || minimalUi
    || fullscreen
    || windowControlsOverlay
    || launchedFromAndroidTwa
    || (navigator as StandaloneNavigator).standalone === true;
}

export function notifyPwaInstalled() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PWA_INSTALLED_STATE_EVENT));
  }
}

export function usePwaInstalledState() {
  const initialStandalone = isPwaRunningInstalled();
  const installConfirmedRef = useRef(false);
  const [installed, setInstalled] = useState(initialStandalone);
  const [runningInstalled, setRunningInstalled] = useState(initialStandalone);
  const [installedAppKind, setInstalledAppKind] = useState<InstalledAppKind | null>(
    initialStandalone ? 'webapp' : null,
  );
  const [checkComplete, setCheckComplete] = useState(initialStandalone);

  useEffect(() => {
    let active = true;
    const onConfirmedInstall = () => {
      installConfirmedRef.current = true;
      setInstalled(true);
      setInstalledAppKind('webapp');
      setCheckComplete(true);
    };
    const checkRelatedWebApp = async () => {
      if (isPwaRunningInstalled()) {
        setInstalled(true);
        setRunningInstalled(true);
        setInstalledAppKind((current) => current ?? 'webapp');
        setCheckComplete(true);
        return;
      }
      setRunningInstalled(false);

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
        const installedTwa = relatedApps.some(
          (app) => app.platform === 'play' && app.id === ANDROID_TWA_PACKAGE_ID,
        );
        const installedWebApp = relatedApps.some((app) => {
          if (app.platform !== 'webapp' || !app.url) return false;
          try {
            const appManifest = new URL(app.url, document.baseURI);
            return appManifest.origin === expectedManifest.origin
              && appManifest.pathname === expectedManifest.pathname;
          } catch {
            return false;
          }
        });
        if (active) {
          const kind = installedTwa ? 'android-twa' : installedWebApp ? 'webapp' : null;
          if (kind) {
            setInstalled(true);
            setInstalledAppKind(kind);
          } else if (!installConfirmedRef.current) {
            setInstalled(false);
            setInstalledAppKind(null);
          }
        }
      } catch {
        // Browsers can expose the API but deny or fail the related-app check.
      } finally {
        window.clearTimeout(detectionTimeout);
        if (active) setCheckComplete(true);
      }
    };
    const syncDisplayMode = () => {
      setRunningInstalled(isPwaRunningInstalled());
      void checkRelatedWebApp();
    };

    void checkRelatedWebApp();
    const installedDisplayModes = ['standalone', 'minimal-ui', 'fullscreen', 'window-controls-overlay']
      .map((mode) => window.matchMedia(`(display-mode: ${mode})`));

    window.addEventListener('appinstalled', onConfirmedInstall);
    window.addEventListener(PWA_INSTALLED_STATE_EVENT, onConfirmedInstall);
    window.addEventListener('focus', syncDisplayMode);
    document.addEventListener('visibilitychange', syncDisplayMode);
    installedDisplayModes.forEach((mode) => mode.addEventListener?.('change', syncDisplayMode));

    return () => {
      active = false;
      window.removeEventListener('appinstalled', onConfirmedInstall);
      window.removeEventListener(PWA_INSTALLED_STATE_EVENT, onConfirmedInstall);
      window.removeEventListener('focus', syncDisplayMode);
      document.removeEventListener('visibilitychange', syncDisplayMode);
      installedDisplayModes.forEach((mode) => mode.removeEventListener?.('change', syncDisplayMode));
    };
  }, []);

  return { installed, runningInstalled, installedAppKind, checkComplete };
}
