let googleMapsPromise: Promise<void> | null = null;

declare global {
  interface Window {
    __bangkokTransitGuideGoogleMapsReady?: () => void;
  }
}

export function ensureGoogleMapsLoaded(language = 'en'): Promise<void> {
  const isReady = () => {
    const googleRuntime = Reflect.get(globalThis, 'google') as { maps?: { importLibrary?: unknown } } | undefined;
    return typeof googleRuntime?.maps?.importLibrary === 'function';
  };
  if (isReady()) return Promise.resolve();
  if (googleMapsPromise) return googleMapsPromise;

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey) {
    return Promise.reject(new Error('Google Maps API key is not configured.'));
  }

  googleMapsPromise = new Promise<void>((resolve, reject) => {
    const callbackName = '__bangkokTransitGuideGoogleMapsReady';
    const script = document.createElement('script');
    script.async = true;
    script.defer = true;
    script.dataset.bangkokGoogleMaps = 'true';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&loading=async&language=${encodeURIComponent(language)}&region=TH&callback=${callbackName}`;

    const cleanup = () => {
      delete window[callbackName];
      script.onerror = null;
      script.onload = null;
    };
    const finish = () => {
      if (!isReady()) {
        cleanup();
        reject(new Error('Google Maps JavaScript API did not initialize.'));
        return;
      }
      cleanup();
      resolve();
    };

    window[callbackName] = finish;
    script.onload = finish;
    script.onerror = () => {
      cleanup();
      reject(new Error('Google Maps could not load. Check the API key and allowed website domains.'));
    };
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    googleMapsPromise = null;
    throw error;
  });

  return googleMapsPromise;
}
