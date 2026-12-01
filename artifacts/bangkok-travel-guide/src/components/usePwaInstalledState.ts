import { useEffect, useState } from 'react';

type StandaloneNavigator = Navigator & { standalone?: boolean };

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

  useEffect(() => {
    const onConfirmedInstall = () => setInstalled(true);
    const syncDisplayMode = () => setInstalled(isPwaRunningInstalled());
    const standaloneMode = window.matchMedia('(display-mode: standalone)');
    const minimalUiMode = window.matchMedia('(display-mode: minimal-ui)');

    window.addEventListener('appinstalled', onConfirmedInstall);
    window.addEventListener(PWA_INSTALLED_STATE_EVENT, onConfirmedInstall);
    standaloneMode.addEventListener?.('change', syncDisplayMode);
    minimalUiMode.addEventListener?.('change', syncDisplayMode);
    syncDisplayMode();

    return () => {
      window.removeEventListener('appinstalled', onConfirmedInstall);
      window.removeEventListener(PWA_INSTALLED_STATE_EVENT, onConfirmedInstall);
      standaloneMode.removeEventListener?.('change', syncDisplayMode);
      minimalUiMode.removeEventListener?.('change', syncDisplayMode);
    };
  }, []);

  return installed;
}
