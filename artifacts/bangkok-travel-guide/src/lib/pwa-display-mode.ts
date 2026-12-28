export const ANDROID_TWA_PACKAGE_ID = "com.bangkoktransitguide.app";

type StandaloneNavigator = Navigator & { standalone?: boolean };

export function isBundledAndroidApp() {
  return typeof navigator !== "undefined" && /BKKBundledAPK/i.test(navigator.userAgent);
}

export function isAndroidTwa() {
  return typeof document !== "undefined"
    && document.referrer.startsWith(`android-app://${ANDROID_TWA_PACKAGE_ID}`);
}

export function isAndroidBrowser() {
  return typeof navigator !== "undefined"
    && /Android/i.test(navigator.userAgent)
    && !isBundledAndroidApp();
}

export function getAndroidApkDownloadUrl() {
  return `${import.meta.env.BASE_URL}downloads/bangkok-transit-guide.apk`;
}

export function isPwaRunningInstalled() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches ?? false;
  const minimalUi = window.matchMedia?.("(display-mode: minimal-ui)").matches ?? false;
  const fullscreen = window.matchMedia?.("(display-mode: fullscreen)").matches ?? false;
  const windowControlsOverlay = window.matchMedia?.("(display-mode: window-controls-overlay)").matches ?? false;
  const launchedFromAndroidTwa = isAndroidTwa();
  return standalone
    || minimalUi
    || fullscreen
    || windowControlsOverlay
    || launchedFromAndroidTwa
    || (navigator as StandaloneNavigator).standalone === true;
}
