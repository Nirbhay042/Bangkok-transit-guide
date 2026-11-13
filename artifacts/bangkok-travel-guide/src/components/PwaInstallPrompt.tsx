import { useEffect, useRef, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useLocation } from 'wouter';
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
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [appleInstructions, setAppleInstructions] = useState(false);
  const [installing, setInstalling] = useState(false);
  const showAndroidApk = !isAppleMobileDevice();
  const hasMobileGuideNav = pathname === '/dashboard'
    || ['/guide/hotels', '/guide/metro', '/guide/food', '/guide/places', '/guide/streets']
      .some((path) => pathname === path || pathname.startsWith(`${path}/`));

  useEffect(() => {
    if (isRunningInstalled()) {
      saveInstalledReceipt();
      return;
    }
    if (readDismissal()) return;
    if (!readInstalledReceipt()) setVisible(true);

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      if (readDismissal()) return;
      deferredPrompt.current = event as InstallPromptEvent;
      clearInstalledReceipt();
      setVisible(true);
    };
    const onInstalled = () => {
      saveInstalledReceipt();
      deferredPrompt.current = null;
      setVisible(false);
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

  const dismiss = () => {
    saveDismissal();
    setVisible(false);
  };

  const confirmManualInstall = () => {
    saveInstalledReceipt();
    setVisible(false);
    setInstructionsOpen(false);
  };

  const beginInstall = async () => {
    const promptEvent = deferredPrompt.current;
    if (!promptEvent) {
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
        setVisible(false);
      } else {
        dismiss();
      }
    } catch {
      setAppleInstructions(isAppleMobileDevice());
      setInstructionsOpen(true);
    } finally {
      setInstalling(false);
    }
  };

  if (!visible) return null;

  return (
    <>
      <aside
        className={`pwa-install-banner${hasMobileGuideNav ? ' pwa-install-banner--above-mobile-nav' : ''}`}
        role="region"
        aria-label="Install app"
        data-testid="pwa-install-banner"
      >
        <span className="pwa-install-banner__icon" aria-hidden="true"><Download size={19} /></span>
        <div className="pwa-install-banner__copy">
          <strong>Install Bangkok Transit Guide</strong>
          <span>Open maps and plan trips from your home screen.</span>
          {showAndroidApk && (
            <a
              className="pwa-install-banner__apk"
              href="/api/storage/public-objects/downloads/bangkok-transit-guide.apk"
              download="bangkok-transit-guide.apk"
              data-testid="link-download-android-apk"
            >
              <Download size={14} aria-hidden="true" />
              Download Android APK
            </a>
          )}
        </div>
        <button
          className="pwa-install-banner__primary"
          type="button"
          onClick={beginInstall}
          disabled={installing}
          data-testid="button-install-app"
        >
          {installing ? 'Opening…' : 'Install app'}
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
            <span className="pwa-install-dialog__icon" aria-hidden="true"><Share size={21} /></span>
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
