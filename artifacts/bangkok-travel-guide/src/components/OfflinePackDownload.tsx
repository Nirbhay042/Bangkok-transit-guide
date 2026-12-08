import { useCallback, useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';
import {
  PWA_DOWNLOAD_REQUEST_EVENT,
  publishOfflinePackStatus,
  requestDownloadAction,
} from './pwaInstallEvents';
import './OfflinePackDownload.css';

type OfflinePackStatus = {
  cachedFiles: number;
  cachedBytes: number;
  totalFiles: number;
  totalBytes: number;
  completedFiles?: number;
  completedBytes?: number;
  failedFiles?: number;
};

type PackViewState = 'checking' | 'ready' | 'downloading' | 'complete' | 'partial' | 'unavailable' | 'quota-error' | 'error';
type OfflinePackDownloadProps = {
  installed?: boolean;
  onOpenApp?: () => void;
};

const SERVICE_WORKER_READY_TIMEOUT_MS = 30_000;
const DOWNLOAD_IDLE_TIMEOUT_MS = 300_000;

function formatMegabytes(bytes: number, locale: string) {
  return (bytes / 1_000_000).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function isOfflinePackComplete(status: OfflinePackStatus) {
  const completedFiles = status.cachedFiles ?? status.completedFiles ?? 0;
  return status.totalFiles > 0
    && completedFiles === status.totalFiles
    && (status.failedFiles ?? 0) === 0;
}

function translatedTemplate(locale: string, source: string, values: string[]) {
  return values.reduce(
    (text, value, index) => text.replaceAll(`{{${index}}}`, value),
    getStaticTranslation(locale as Parameters<typeof getStaticTranslation>[0], source),
  );
}

async function getActiveServiceWorker() {
  if (!('serviceWorker' in navigator)) throw new Error('Service workers are not supported.');

  let timeoutId: number | null = null;
  try {
    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(
          () => reject(new Error('The offline app is still starting.')),
          SERVICE_WORKER_READY_TIMEOUT_MS,
        );
      }),
    ]);
    if (timeoutId !== null) window.clearTimeout(timeoutId);
    timeoutId = null;

    // Refresh the registration first so an existing v7 worker cannot read a v8 manifest.
    await registration.update().catch(() => undefined);
    const installingWorker = registration.installing ?? registration.waiting;
    if (installingWorker && installingWorker.state !== 'activated') {
      await Promise.race([
        new Promise<void>((resolve, reject) => {
          const onStateChange = () => {
            if (installingWorker.state === 'activated') {
              installingWorker.removeEventListener('statechange', onStateChange);
              resolve();
            } else if (installingWorker.state === 'redundant') {
              installingWorker.removeEventListener('statechange', onStateChange);
              reject(new Error('The updated offline service worker could not activate.'));
            }
          };
          installingWorker.addEventListener('statechange', onStateChange);
          onStateChange();
        }),
        new Promise<never>((_, reject) => {
          timeoutId = window.setTimeout(
            () => reject(new Error('The offline service worker update is still activating.')),
            SERVICE_WORKER_READY_TIMEOUT_MS,
          );
        }),
      ]);
    }

    const worker = registration.active ?? navigator.serviceWorker.controller;
    if (!worker) throw new Error('The offline service worker is not active yet.');
    return worker;
  } finally {
    if (timeoutId !== null) window.clearTimeout(timeoutId);
  }
}

export function OfflinePackDownload({ installed = false, onOpenApp }: OfflinePackDownloadProps) {
  const { locale } = useLanguage();
  const channelRef = useRef<MessagePort | null>(null);
  const messageTimeoutRef = useRef<number | null>(null);
  const downloadRequestedRef = useRef(false);
  const statusCheckIdRef = useRef(0);
  const [viewState, setViewState] = useState<PackViewState>('checking');
  const [packStatus, setPackStatus] = useState<OfflinePackStatus | null>(null);

  const readMessage = useCallback((data: Record<string, unknown>) => {
    if (data.type === 'offline-pack-status' && downloadRequestedRef.current) return;
    if (messageTimeoutRef.current !== null) {
      window.clearTimeout(messageTimeoutRef.current);
      messageTimeoutRef.current = null;
    }

    if (data.type === 'offline-pack-status') {
      const status = data as unknown as OfflinePackStatus;
      const complete = isOfflinePackComplete(status);
      publishOfflinePackStatus(complete);
      setPackStatus(status);
      setViewState(complete ? 'complete' : 'ready');
      return;
    }

    if (data.type === 'offline-pack-progress') {
      publishOfflinePackStatus(false);
      messageTimeoutRef.current = window.setTimeout(() => {
        setViewState('error');
        channelRef.current?.close();
        channelRef.current = null;
      }, DOWNLOAD_IDLE_TIMEOUT_MS);
      setPackStatus((current) => ({
        cachedFiles: current?.cachedFiles ?? 0,
        cachedBytes: current?.cachedBytes ?? 0,
        totalFiles: Number(data.totalFiles) || current?.totalFiles || 0,
        totalBytes: Number(data.totalBytes) || current?.totalBytes || 0,
        completedFiles: Number(data.completedFiles) || 0,
        completedBytes: Number(data.completedBytes) || 0,
        failedFiles: Number(data.failedFiles) || 0,
      }));
      setViewState('downloading');
      return;
    }

    if (data.type === 'offline-pack-complete' || data.type === 'offline-pack-cancelled') {
      const status = data as unknown as OfflinePackStatus;
      const complete = data.type === 'offline-pack-complete' && isOfflinePackComplete(status);
      publishOfflinePackStatus(complete);
      downloadRequestedRef.current = false;
      setPackStatus(status);
      setViewState(data.type === 'offline-pack-cancelled' ? 'ready' : complete ? 'complete' : 'partial');
      channelRef.current?.close();
      channelRef.current = null;
      return;
    }

    if (data.type === 'offline-pack-error') {
      publishOfflinePackStatus(false);
      downloadRequestedRef.current = false;
      setViewState(data.code === 'quota' ? 'quota-error' : 'error');
      channelRef.current?.close();
      channelRef.current = null;
    }
  }, []);

  const checkPackStatus = useCallback(() => {
    const checkId = ++statusCheckIdRef.current;
    if (!('serviceWorker' in navigator)) {
      setViewState('unavailable');
      return;
    }

    setViewState('checking');
    void getActiveServiceWorker().then((worker) => {
      if (checkId !== statusCheckIdRef.current || downloadRequestedRef.current) return;
      if (messageTimeoutRef.current !== null) window.clearTimeout(messageTimeoutRef.current);
      const channel = new MessageChannel();
      channelRef.current?.close();
      channelRef.current = channel.port1;
      channel.port1.onmessage = (event: MessageEvent<Record<string, unknown>>) => {
        if (!downloadRequestedRef.current) readMessage(event.data);
      };
      messageTimeoutRef.current = window.setTimeout(() => {
        if (checkId !== statusCheckIdRef.current || downloadRequestedRef.current) return;
        messageTimeoutRef.current = null;
        setViewState('error');
        channel.port1.close();
        if (channelRef.current === channel.port1) channelRef.current = null;
      }, 10_000);
      worker.postMessage({ type: 'CHECK_OFFLINE_PACK' }, [channel.port2]);
    }).catch(() => {
      if (checkId === statusCheckIdRef.current && !downloadRequestedRef.current) setViewState('unavailable');
    });
  }, [readMessage]);

  useEffect(() => {
    checkPackStatus();
    navigator.serviceWorker?.addEventListener('controllerchange', checkPackStatus);
    return () => {
      statusCheckIdRef.current += 1;
      navigator.serviceWorker?.removeEventListener('controllerchange', checkPackStatus);
      if (messageTimeoutRef.current !== null) window.clearTimeout(messageTimeoutRef.current);
      channelRef.current?.close();
    };
  }, [checkPackStatus]);

  const startDownload = useCallback(() => {
    if (!('serviceWorker' in navigator)) {
      publishOfflinePackStatus(false);
      setViewState('unavailable');
      return;
    }
    if (viewState === 'downloading' || viewState === 'complete') return;
    publishOfflinePackStatus(false);
    downloadRequestedRef.current = true;
    setViewState('downloading');

    void getActiveServiceWorker().then((worker) => {
      const operationId = typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      if (messageTimeoutRef.current !== null) window.clearTimeout(messageTimeoutRef.current);
      const channel = new MessageChannel();
      channelRef.current?.close();
      channelRef.current = channel.port1;
      channel.port1.onmessage = (event: MessageEvent<Record<string, unknown>>) => readMessage(event.data);
      messageTimeoutRef.current = window.setTimeout(() => {
        downloadRequestedRef.current = false;
        messageTimeoutRef.current = null;
        setViewState('error');
        channel.port1.close();
        if (channelRef.current === channel.port1) channelRef.current = null;
      }, DOWNLOAD_IDLE_TIMEOUT_MS);
      worker.postMessage({ type: 'DOWNLOAD_OFFLINE_PACK', operationId }, [channel.port2]);
    }).catch(() => {
      publishOfflinePackStatus(false);
      downloadRequestedRef.current = false;
      if (messageTimeoutRef.current !== null) window.clearTimeout(messageTimeoutRef.current);
      messageTimeoutRef.current = null;
      channelRef.current?.close();
      channelRef.current = null;
      setViewState('error');
    });
  }, [readMessage, viewState]);

  useEffect(() => {
    window.addEventListener(PWA_DOWNLOAD_REQUEST_EVENT, startDownload);
    return () => window.removeEventListener(PWA_DOWNLOAD_REQUEST_EVENT, startDownload);
  }, [startDownload]);

  const totalBytes = packStatus?.totalBytes ?? 0;
  const availableBytes = packStatus?.cachedBytes ?? 0;
  const downloadedBytes = packStatus?.completedBytes ?? availableBytes;
  const percent = totalBytes > 0 ? Math.min(100, Math.floor((downloadedBytes / totalBytes) * 100)) : 0;
  const totalMegabytes = formatMegabytes(totalBytes, locale);
  const isDownloading = viewState === 'downloading';
  const canOpenApp = installed && viewState === 'complete';
  return (
    <section className="offline-pack">
      <button
        className="offline-pack__button"
        type="button"
        onClick={canOpenApp ? onOpenApp : requestDownloadAction}
        disabled={isDownloading || (!installed && viewState === 'complete')}
        aria-busy={isDownloading}
        data-testid={canOpenApp ? 'button-open-in-app' : 'button-download-offline-pack'}
      >
        {canOpenApp
          ? getStaticTranslation(locale, 'Open in app')
          : isDownloading
          ? getStaticTranslation(locale, 'Downloading')
          : viewState === 'complete'
          ? getStaticTranslation(locale, 'Downloaded')
          : <><Download size={15} aria-hidden="true" /> {getStaticTranslation(locale, 'Download as app')}</>}
      </button>
      {isDownloading && (
        <div className="offline-pack__progress-group">
          <progress
            className="offline-pack__progress"
            value={percent}
            max={100}
            aria-label={getStaticTranslation(locale, 'Download progress')}
          />
          <span>{`${translatedTemplate(locale, 'Downloading: {{0}}%', [String(percent)])} · ${formatMegabytes(downloadedBytes, locale)} / ${totalMegabytes} MB`}</span>
        </div>
      )}
      {viewState === 'partial' && <p className="offline-pack__status" role="status">
        {`${getStaticTranslation(locale, 'Some files could not be downloaded. Tap to retry.')} (${packStatus?.failedFiles ?? 0})`}
      </p>}
      {viewState === 'quota-error' && <p className="offline-pack__status" role="alert">{getStaticTranslation(locale, 'Not enough device storage. Free space, then retry.')}</p>}
      {(viewState === 'unavailable' || viewState === 'error') && <p className="offline-pack__status" role="alert">
        {getStaticTranslation(locale, 'Download failed. Check the connection and retry.')}
      </p>}
    </section>
  );
}
