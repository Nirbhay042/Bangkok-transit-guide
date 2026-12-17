import { useEffect, useState } from 'react';

export type ConnectionStatus = 'offline' | 'unstable' | null;

const CONNECTION_ISSUE_EVENT = 'btg:connection-issue';
const CONNECTION_RESTORED_EVENT = 'btg:connection-restored';
const NETWORK_ERROR_PATTERN = /failed to fetch|fetch failed|networkerror|network request failed|load failed|internet disconnected|network connection|connection.*(?:lost|refused|timed out)/i;

type NetworkInformation = Navigator & {
  connection?: {
    effectiveType?: string;
    downlink?: number;
    addEventListener?: (type: 'change', listener: () => void) => void;
    removeEventListener?: (type: 'change', listener: () => void) => void;
  };
};

function getConnectionStatus(): ConnectionStatus {
  if (typeof navigator === 'undefined') return null;
  const connection = (navigator as NetworkInformation).connection;
  return connection?.effectiveType === 'slow-2g'
    || connection?.effectiveType === '2g'
    || (typeof connection?.downlink === 'number' && connection.downlink > 0 && connection.downlink < 0.5)
    ? 'unstable'
    : null;
}

async function canReachApi(): Promise<boolean> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4_000);
  try {
    // navigator.onLine is only a browser hint. A response (including an API
    // error response) confirms that the device can still reach the service.
    await fetch('/api/healthz', {
      cache: 'no-store',
      credentials: 'omit',
      signal: controller.signal,
    });
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function isConnectionFailure(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const message = 'message' in error && typeof error.message === 'string' ? error.message : '';
  return NETWORK_ERROR_PATTERN.test(message);
}

export function getSafeErrorMessage(error: unknown, fallback: string): string {
  if (isConnectionFailure(error)) {
    return 'The connection is slow or unavailable. Check your Wi-Fi and try again.';
  }

  const status = error && typeof error === 'object' && 'status' in error
    ? Number(error.status)
    : undefined;
  if (status === 401) return 'Your session has expired. Sign in again and retry.';
  if (status === 403) return 'You do not have permission to complete this action.';
  return fallback;
}

export function reportConnectionIssue(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CONNECTION_ISSUE_EVENT));
}

export function reportConnectionRestored(): void {
  if (typeof window !== 'undefined' && navigator.onLine) {
    window.dispatchEvent(new Event(CONNECTION_RESTORED_EVENT));
  }
}

export function useConnectionStatus(): ConnectionStatus {
  const [status, setStatus] = useState<ConnectionStatus>(() => (
    typeof navigator === 'undefined' || navigator.onLine ? getConnectionStatus() : null
  ));

  useEffect(() => {
    let active = true;
    let checkVersion = 0;
    const connection = (navigator as NetworkInformation).connection;
    const refresh = () => {
      const version = ++checkVersion;
      if (navigator.onLine) {
        setStatus(getConnectionStatus());
        return;
      }

      // Wait for a real reachability check before blocking pages or saying
      // that the visitor is offline.
      setStatus(null);
      void canReachApi().then((reachable) => {
        if (!active || version !== checkVersion) return;
        setStatus(reachable
          ? getConnectionStatus()
          : navigator.onLine ? getConnectionStatus() : 'offline');
      });
    };
    const onIssue = () => {
      if (navigator.onLine) {
        setStatus('unstable');
        return;
      }
      refresh();
    };

    window.addEventListener('offline', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener(CONNECTION_ISSUE_EVENT, onIssue);
    window.addEventListener(CONNECTION_RESTORED_EVENT, refresh);
    connection?.addEventListener?.('change', refresh);
    return () => {
      active = false;
      checkVersion += 1;
      window.removeEventListener('offline', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener(CONNECTION_ISSUE_EVENT, onIssue);
      window.removeEventListener(CONNECTION_RESTORED_EVENT, refresh);
      connection?.removeEventListener?.('change', refresh);
    };
  }, []);

  return status;
}

export function routeNeedsLiveConnection(path: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
  return /^\/(?:sign-in|sign-up|dashboard|profile|notifications|settings|subscribe|trips|shared-trips|community|photos|moderation|admin|content|guide\/areas)(?:\/|$)/i
    .test(pathname);
}
