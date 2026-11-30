import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useLocation } from 'wouter';
import { PWA_INSTALL_REQUEST_EVENT } from './pwaInstallEvents';
import './PwaInstallPrompt.css';

type InstallChoice = { outcome: 'accepted' | 'dismissed'; platform: string };
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<InstallChoice>;
};
type StandaloneNavigator = Navigator & { standalone?: boolean };

const DISMISSED_UNTIL_KEY = 'bkk-guide-install-dismissed-until-v2';
const INSTALLED_ON_DEVICE_KEY = 'bkk-guide-installed-on-device';
const DISMISS_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

function isRunningInstalled() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches
    || window.matchMedia('(display-mode: minimal-ui)').matches;
  return standalone || (navigator as StandaloneNavigator).standalone === true;
}

function isAppleMobileDevice() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function readDismissal() {
  try {
    return Number(window.localStorage.getItem(DISMISSED_UNTIL_KEY) ?? 0) > Date.now();
  } catch {
    return false;
  }
}

function readInstalledReceipt() {
  try {
    return window.localStorage.getItem(INSTALLED_ON_DEVICE_KEY) === 'yes';
  } catch {
    return false;
  }
}

function saveInstalledReceipt() {
  try {
    window.localStorage.setItem(INSTALLED_ON_DEVICE_KEY, 'yes');
  } catch {
    // Standalone display-mode detection still hides the prompt when storage is unavailable.
  }
}

function clearInstalledReceipt() {
  try {
    window.localStorage.removeItem(INSTALLED_ON_DEVICE_KEY);
  } catch {
    // A future installability event can still show the prompt for this visit.
  }
}

function saveDismissal() {
  try {
    window.localStorage.setItem(DISMISSED_UNTIL_KEY, String(Date.now() + DISMISS_DURATION_MS));
  } catch {
    // The prompt can still be dismissed for the current visit when storage is unavailable.
  }
}

export function PwaInstallPrompt() {
  const [pathname] = useLocation();
  const deferredPrompt = useRef<InstallPromptEvent | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [appleInstructions, setAppleInstructions] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [mobileBannerBottom, setMobileBannerBottom] = useState<number | null>(null);
  const hasMobileGuideNav = pathname === '/dashboard'
    || ['/guide/hotels', '/guide/metro', '/guide/food', '/guide/places', '/guide/streets']
      .some((path) => pathname === path || pathname.startsWith(`${path}/`));

  useEffect(() => {
    if (isRunningInstalled()) {
      saveInstalledReceipt();
      return;
    }
    const installedReceipt = readInstalledReceipt();
    setInstalled(installedReceipt);
    if (!readDismissal()) setVisible(true);

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      deferredPrompt.current = event as InstallPromptEvent;
      clearInstalledReceipt();
      setInstalled(false);
      if (!readDismissal()) setVisible(true);
    };
    const onInstalled = () => {
      saveInstalledReceipt();
      setInstalled(true);
      deferredPrompt.current = null;
      setVisible(true);
      setInstructionsOpen(false);
    };
    const onDisplayModeChange = () => {
      if (isRunningInstalled()) {
        saveInstalledReceipt();
        setVisible(false);
      }
    };

    const displayMode = window.matchMedia('(display-mode: standalone)');
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    displayMode.addEventListener?.('change', onDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      displayMode.removeEventListener?.('change', onDisplayModeChange);
    };
  }, []);

  useEffect(() => {
    if (!instructionsOpen) return;
    closeButtonRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setInstructionsOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [instructionsOpen]);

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
      setMobileBannerBottom(Math.max(hasMobileGuideNav ? 82 : 10, offsetAboveConsent));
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
  }, [hasMobileGuideNav]);

  const dismiss = () => {
    saveDismissal();
    setVisible(false);
  };

  const confirmManualInstall = () => {
    saveInstalledReceipt();
    setInstalled(true);
    setVisible(true);
    setInstructionsOpen(false);
  };

  const beginInstall = useCallback(async () => {
    if (installed) {
      setVisible(true);
      return;
    }
    const promptEvent = deferredPrompt.current;
    if (!promptEvent) {
      setVisible(true);
      setAppleInstructions(isAppleMobileDevice());
      setInstructionsOpen(true);
      return;
    }

    setInstalling(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      deferredPrompt.current = null;
      if (choice.outcome === 'accepted') {
        saveInstalledReceipt();
        setInstalled(true);
        setVisible(true);
      } else {
        dismiss();
      }
    } catch {
      setAppleInstructions(isAppleMobileDevice());
      setInstructionsOpen(true);
    } finally {
      setInstalling(false);
    }
  }, [installed]);

  useEffect(() => {
    window.addEventListener(PWA_INSTALL_REQUEST_EVENT, beginInstall);
    return () => window.removeEventListener(PWA_INSTALL_REQUEST_EVENT, beginInstall);
  }, [beginInstall]);

  if (!visible) return null;

  return (
    <>
      <aside
        className={`pwa-install-banner${hasMobileGuideNav ? ' pwa-install-banner--above-mobile-nav' : ''}`}
        style={mobileBannerBottom === null ? undefined : { bottom: `${mobileBannerBottom}px` }}
        role="region"
        aria-label="Install app"
        data-testid="pwa-install-banner"
      >
        <img
          className="pwa-install-banner__icon"
          src={`${import.meta.env.BASE_URL}bangkok-transit-guide-app-icon.png`}
          alt=""
          aria-hidden="true"
        />
        <div className="pwa-install-banner__copy">
          <strong>Install Bangkok Transit Guide</strong>
          <span>
            {installed
              ? 'This website is already installed on this device.'
              : 'Quick home-screen access. The website loads online and updates automatically.'}
          </span>
        </div>
        <button
          className="pwa-install-banner__primary"
          type="button"
          onClick={beginInstall}
          disabled={installing || installed}
          data-testid="button-install-app"
        >
          {installed ? 'Already installed' : installing ? 'Opening…' : 'Install app'}
        </button>
        <button
          className="pwa-install-banner__dismiss"
          type="button"
          onClick={dismiss}
          aria-label="Not now"
          data-testid="button-dismiss-install"
        >
          <X size={17} aria-hidden="true" />
        </button>
      </aside>

      {instructionsOpen && (
        <div
          className="pwa-install-dialog-backdrop"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) setInstructionsOpen(false);
          }}
        >
          <section className="pwa-install-dialog" role="dialog" aria-modal="true" aria-labelledby="pwa-install-title">
            <button
              ref={closeButtonRef}
              className="pwa-install-dialog__close"
              type="button"
              aria-label="Close install instructions"
              onClick={() => setInstructionsOpen(false)}
              data-testid="button-close-install-instructions"
            >
              <X size={19} aria-hidden="true" />
            </button>
            <img
              className="pwa-install-dialog__icon"
              src={`${import.meta.env.BASE_URL}bangkok-transit-guide-app-icon.png`}
              alt=""
              aria-hidden="true"
            />
            <h2 id="pwa-install-title">How to install</h2>
            <p>
              {appleInstructions
                ? 'On iPhone or iPad, open this page in Safari, tap Share, then choose “Add to Home Screen.”'
                : 'On Android or desktop, open the browser menu and choose “Install app” or “Add to Home screen.”'}
            </p>
            <small>Your browser may ask you to confirm installation.</small>
            <button
              className="pwa-install-dialog__done"
              type="button"
              onClick={confirmManualInstall}
              data-testid="button-confirm-manual-install"
            >
              I installed it
            </button>
          </section>
        </div>
      )}
    </>
  );
}
