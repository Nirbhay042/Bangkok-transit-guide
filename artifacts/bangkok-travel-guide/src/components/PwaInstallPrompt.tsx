import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useLocation } from 'wouter';
import { OfflinePackDownload } from './OfflinePackDownload';
import { PWA_OFFLINE_DOWNLOAD_REQUEST_EVENT } from './pwaInstallEvents';
import './PwaInstallPrompt.css';

const DISMISSED_UNTIL_KEY = 'bkk-guide-download-dismissed-until-v3';
const DISMISS_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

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
  const [pathname] = useLocation();
  const [visible, setVisible] = useState(false);
  const [mobileBannerBottom, setMobileBannerBottom] = useState<number | null>(null);
  const hasMobileGuideNav = pathname === '/dashboard'
    || ['/guide/hotels', '/guide/metro', '/guide/food', '/guide/places', '/guide/streets']
      .some((path) => pathname === path || pathname.startsWith(`${path}/`));

  useEffect(() => {
    if (!readDismissal()) setVisible(true);

    const reopenForDownload = () => setVisible(true);
    window.addEventListener(PWA_OFFLINE_DOWNLOAD_REQUEST_EVENT, reopenForDownload);

    return () => {
      window.removeEventListener(PWA_OFFLINE_DOWNLOAD_REQUEST_EVENT, reopenForDownload);
    };
  }, []);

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

  return (
    <aside
      className={`pwa-install-banner${hasMobileGuideNav ? ' pwa-install-banner--above-mobile-nav' : ''}`}
      style={mobileBannerBottom === null ? undefined : { bottom: `${mobileBannerBottom}px` }}
      role="region"
      aria-label="Download"
      data-testid="pwa-install-banner"
      hidden={!visible}
    >
      <img
        className="pwa-install-banner__icon"
        src={`${import.meta.env.BASE_URL}bangkok-transit-guide-app-icon.png`}
        alt=""
        aria-hidden="true"
      />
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
    </aside>
  );
}
