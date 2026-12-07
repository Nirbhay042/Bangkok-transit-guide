import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { OfflinePackDownload } from './OfflinePackDownload';
import { PWA_DOWNLOAD_REQUEST_EVENT } from './pwaInstallEvents';
import {
  isPwaRunningInstalled,
  notifyPwaInstalled,
  usePwaInstalledState,
} from './usePwaInstalledState';
import './PwaInstallPrompt.css';

type InstallPromptChoice = { outcome: 'accepted' | 'dismissed'; platform: string };
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<InstallPromptChoice>;
};
const DISMISSED_UNTIL_KEY = 'bkk-guide-download-dismissed-until-v3';
const DISMISS_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

function installFallbackMessage() {
  const isAppleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  return isAppleMobile
    ? 'On iPhone or iPad, open this page in Safari, tap Share, then choose “Add to Home Screen.”'
    : 'On Android or desktop, open the browser menu and choose “Install app” or “Add to Home screen.”';
}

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

export function PwaInstallPrompt() {
  const { installed, checkComplete } = usePwaInstalledState();
  const [visible, setVisible] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [mobileBannerBottom, setMobileBannerBottom] = useState<number | null>(null);
  const deferredPrompt = useRef<InstallPromptEvent | null>(null);
  const messageTimeout = useRef<number | null>(null);

  const showActionMessage = useCallback((message: string) => {
    setActionMessage(message);
    if (messageTimeout.current !== null) window.clearTimeout(messageTimeout.current);
    messageTimeout.current = window.setTimeout(() => {
      setActionMessage('');
      messageTimeout.current = null;
    }, 8000);
  }, []);

  const handleDownloadRequest = useCallback(() => {
    setVisible(true);
    if (installed || isPwaRunningInstalled()) {
      showActionMessage('This app is already downloaded.');
      return;
    }

    const promptEvent = deferredPrompt.current;
    if (!promptEvent) {
      showActionMessage(installFallbackMessage());
      return;
    }

    deferredPrompt.current = null;
    void (async () => {
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice.outcome === 'accepted') notifyPwaInstalled();
      } catch {
        showActionMessage(installFallbackMessage());
      }
    })();
  }, [installed, showActionMessage]);

  useEffect(() => {
    if (!readDismissal()) setVisible(true);

    const captureInstallPrompt = (event: Event) => {
      event.preventDefault();
      deferredPrompt.current = event as InstallPromptEvent;
    };
    const onAppInstalled = () => {
      deferredPrompt.current = null;
      notifyPwaInstalled();
    };

    window.addEventListener('beforeinstallprompt', captureInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    window.addEventListener(PWA_DOWNLOAD_REQUEST_EVENT, handleDownloadRequest);

    return () => {
      window.removeEventListener('beforeinstallprompt', captureInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
      window.removeEventListener(PWA_DOWNLOAD_REQUEST_EVENT, handleDownloadRequest);
      if (messageTimeout.current !== null) window.clearTimeout(messageTimeout.current);
    };
  }, [handleDownloadRequest, showActionMessage]);

  useEffect(() => {
    const mobileViewport = window.matchMedia('(max-width: 640px)');
    let observedBanner: Element | null = null;
    let resizeObserver: ResizeObserver | null = null;

    const updatePosition = () => {
      const consentBanner = document.querySelector('.analytics-consent-banner');
      if (consentBanner !== observedBanner) {
        resizeObserver?.disconnect();
        observedBanner = consentBanner;
        if (consentBanner && typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(updatePosition);
          resizeObserver.observe(consentBanner);
        }
      }

      if (!mobileViewport.matches || !consentBanner) {
        setMobileBannerBottom(null);
        return;
      }

      const top = consentBanner.getBoundingClientRect().top;
      const offsetAboveConsent = Math.ceil(window.innerHeight - top + 8);
      setMobileBannerBottom(Math.max(10, offsetAboveConsent));
    };

    const mutationObserver = new MutationObserver(updatePosition);
    mutationObserver.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', updatePosition);
    mobileViewport.addEventListener('change', updatePosition);
    updatePosition();

    return () => {
      mutationObserver.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updatePosition);
      mobileViewport.removeEventListener('change', updatePosition);
    };
  }, []);

  const dismiss = () => {
    saveDismissal();
    setVisible(false);
  };

  return (
    installed || !checkComplete ? null : <aside
      className="pwa-install-banner"
      style={mobileBannerBottom === null ? undefined : { bottom: `${mobileBannerBottom}px` }}
      role="region"
      aria-label="Download"
      data-testid="pwa-install-banner"
      hidden={!visible}
    >
      <OfflinePackDownload />
      <button
        className="pwa-install-banner__dismiss"
        type="button"
        onClick={dismiss}
        aria-label="Not now"
        data-testid="button-dismiss-install"
      >
        <X size={17} aria-hidden="true" />
      </button>
      {actionMessage && (
        <p className="pwa-install-banner__message" role="status" aria-live="polite">
          {actionMessage}
        </p>
      )}
    </aside>
  );
}
