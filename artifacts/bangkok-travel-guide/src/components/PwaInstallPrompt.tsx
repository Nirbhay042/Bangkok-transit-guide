import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { OfflinePackDownload } from './OfflinePackDownload';
import { PWA_DOWNLOAD_REQUEST_EVENT, requestOfflinePackDownload } from './pwaInstallEvents';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';
import {
  ANDROID_TWA_PACKAGE_ID,
  isPwaRunningInstalled,
  notifyPwaInstalled,
  usePwaInstalledState,
} from './usePwaInstalledState';
import './PwaInstallPrompt.css';

type PwaInstallPromptProps = {
  onAppReadyChange?: (ready: boolean) => void;
};

const DISMISSED_UNTIL_KEY = 'bkk-guide-download-dismissed-until-v3';
const DISMISS_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

function readDismissal() {
  try {
    return Number(window.localStorage.getItem(DISMISSED_UNTIL_KEY) ?? 0) > Date.now();
  } catch {
    return false;
  }
}

function saveDismissal() {
  try {
    window.localStorage.setItem(DISMISSED_UNTIL_KEY, String(Date.now() + DISMISS_DURATION_MS));
  } catch {
    // Keep dismissal available for the current visit when storage is unavailable.
  }
}

export function PwaInstallPrompt({ onAppReadyChange }: PwaInstallPromptProps) {
  const { locale } = useLanguage();
  const { installed, runningInstalled, installedAppKind, checkComplete } = usePwaInstalledState();
  const [visible, setVisible] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<InstallPromptEvent | null>(null);
  const [showInstallHelp, setShowInstallHelp] = useState(false);

  const handleDownloadRequest = useCallback(() => {
    setVisible(true);
    const promptEvent = deferredPrompt;
    if (!promptEvent) {
      setShowInstallHelp(true);
      return;
    }

    setDeferredPrompt(null);
    setShowInstallHelp(false);
    try {
      void promptEvent.prompt()
        .then(() => promptEvent.userChoice)
        .then((choice) => {
          if (choice.outcome === 'accepted') {
            notifyPwaInstalled();
            requestOfflinePackDownload();
          } else {
            setShowInstallHelp(true);
          }
        })
        .catch(() => {
          setVisible(true);
          setShowInstallHelp(true);
        });
    } catch {
      setVisible(true);
      setShowInstallHelp(true);
    }
  }, [deferredPrompt]);

  useEffect(() => {
    if (!readDismissal()) setVisible(true);
    if (installed && !runningInstalled) setVisible(true);

    const captureInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as InstallPromptEvent);
      setShowInstallHelp(false);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      notifyPwaInstalled();
      requestOfflinePackDownload();
    };

    window.addEventListener('beforeinstallprompt', captureInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    window.addEventListener(PWA_DOWNLOAD_REQUEST_EVENT, handleDownloadRequest);

    return () => {
      window.removeEventListener('beforeinstallprompt', captureInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
      window.removeEventListener(PWA_DOWNLOAD_REQUEST_EVENT, handleDownloadRequest);
    };
  }, [handleDownloadRequest, installed, runningInstalled]);

  const dismiss = () => {
    saveDismissal();
    setVisible(false);
  };

  const openInstalledApp = () => {
    const appUrl = new URL(import.meta.env.BASE_URL, window.location.origin);
    if (installedAppKind === 'android-twa') {
      const fallbackUrl = encodeURIComponent(appUrl.href);
      const intentUrl = `intent://${appUrl.host}${appUrl.pathname}#Intent;scheme=${appUrl.protocol.slice(0, -1)};package=${ANDROID_TWA_PACKAGE_ID};S.browser_fallback_url=${fallbackUrl};end`;
      window.location.assign(intentUrl);
      return;
    }
    window.location.assign(appUrl.href);
  };

  if (!checkComplete) return null;

  if (runningInstalled) {
    return (
      <OfflinePackDownload
        installed
        launchGate
        onLaunchReadyChange={onAppReadyChange}
      />
    );
  }

  return (
    <aside
      className="pwa-install-banner"
      role="region"
      aria-label={installed ? getStaticTranslation(locale, 'Open as app') : getStaticTranslation(locale, 'Download as app')}
      data-testid="pwa-install-banner"
      hidden={!installed && !visible}
    >
      <>
        <OfflinePackDownload installed={installed} onOpenApp={openInstalledApp} />
        {showInstallHelp && !installed && <p className="pwa-install-banner__help">
          {getStaticTranslation(locale, 'On Android or desktop, open the browser menu and choose “Install app” or “Add to Home screen.”')}
        </p>}
        {!installed && (
          <button
            className="pwa-install-banner__dismiss"
            type="button"
            onClick={dismiss}
            aria-label="Not now"
            data-testid="button-dismiss-install"
          >
            <X size={17} aria-hidden="true" />
          </button>
        )}
      </>
    </aside>
  );
}
