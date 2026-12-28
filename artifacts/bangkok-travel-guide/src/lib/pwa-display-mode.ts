export const ANDROID_TWA_PACKAGE_ID = "com.bangkoktransitguide.app";

type StandaloneNavigator = Navigator & { standalone?: boolean };

export function isPwaRunningInstalled() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches ?? false;
  const minimalUi = window.matchMedia?.("(display-mode: minimal-ui)").matches ?? false;
  const fullscreen = window.matchMedia?.("(display-mode: fullscreen)").matches ?? false;
  const windowControlsOverlay = window.matchMedia?.("(display-mode: window-controls-overlay)").matches ?? false;
  const launchedFromAndroidTwa = document.referrer.startsWith(`android-app://${ANDROID_TWA_PACKAGE_ID}`);
  return standalone
    || minimalUi
    || fullscreen
    || windowControlsOverlay
    || launchedFromAndroidTwa
    || (navigator as StandaloneNavigator).standalone === true;
}
