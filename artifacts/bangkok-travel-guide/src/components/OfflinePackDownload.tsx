import { useCallback, useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { PWA_OFFLINE_DOWNLOAD_REQUEST_EVENT } from './pwaInstallEvents';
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

export function OfflinePackDownload() {
  const channelRef = useRef<MessagePort | null>(null);
  const messageTimeoutRef = useRef<number | null>(null);
  const [viewState, setViewState] = useState<PackViewState>('checking');
  const [packStatus, setPackStatus] = useState<OfflinePackStatus | null>(null);

  const readMessage = useCallback((data: Record<string, unknown>) => {
    if (messageTimeoutRef.current !== null) {
      window.clearTimeout(messageTimeoutRef.current);
      messageTimeoutRef.current = null;
    }

    if (data.type === 'offline-pack-status') {
      const status = data as unknown as OfflinePackStatus;
      setPackStatus(status);
      setViewState(status.cachedFiles === status.totalFiles ? 'complete' : 'ready');
      return;
    }

    if (data.type === 'offline-pack-progress') {
      messageTimeoutRef.current = window.setTimeout(() => {
        setViewState('error');
        channelRef.current?.close();
        channelRef.current = null;
      }, 120_000);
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
      setPackStatus(status);
      setViewState(data.type === 'offline-pack-cancelled'
        ? 'ready'
        : status.failedFiles ? 'partial' : 'complete');
      channelRef.current?.close();
      channelRef.current = null;
      return;
    }

    if (data.type === 'offline-pack-error') {
      setViewState(data.code === 'quota' ? 'quota-error' : 'error');
      channelRef.current?.close();
      channelRef.current = null;
    }
  }, []);

  const checkPackStatus = useCallback(() => {
    const controller = navigator.serviceWorker?.controller;
    if (!controller) {
      setViewState('unavailable');
      return;
    }

    setViewState('checking');
    const channel = new MessageChannel();
    channelRef.current?.close();
    channelRef.current = channel.port1;
    channel.port1.onmessage = (event: MessageEvent<Record<string, unknown>>) => readMessage(event.data);
    messageTimeoutRef.current = window.setTimeout(() => {
      setViewState('error');
      channel.port1.close();
      channelRef.current = null;
    }, 10_000);
    controller.postMessage({ type: 'CHECK_OFFLINE_PACK' }, [channel.port2]);
  }, [readMessage]);

  useEffect(() => {
    checkPackStatus();
    navigator.serviceWorker?.addEventListener('controllerchange', checkPackStatus);
    return () => {
      navigator.serviceWorker?.removeEventListener('controllerchange', checkPackStatus);
      if (messageTimeoutRef.current !== null) window.clearTimeout(messageTimeoutRef.current);
      channelRef.current?.close();
    };
  }, [checkPackStatus]);

  const startDownload = useCallback(() => {
    const controller = navigator.serviceWorker?.controller;
    if (!controller) {
      setViewState('unavailable');
      return;
    }
    if (viewState === 'downloading' || viewState === 'complete') return;

    const operationId = typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const channel = new MessageChannel();
    channelRef.current?.close();
    channelRef.current = channel.port1;
    channel.port1.onmessage = (event: MessageEvent<Record<string, unknown>>) => readMessage(event.data);
    setViewState('downloading');
    messageTimeoutRef.current = window.setTimeout(() => {
      setViewState('error');
      channel.port1.close();
      channelRef.current = null;
    }, 120_000);
    controller.postMessage({ type: 'DOWNLOAD_OFFLINE_PACK', operationId }, [channel.port2]);
  }, [readMessage, viewState]);

  useEffect(() => {
    window.addEventListener(PWA_OFFLINE_DOWNLOAD_REQUEST_EVENT, startDownload);
    return () => window.removeEventListener(PWA_OFFLINE_DOWNLOAD_REQUEST_EVENT, startDownload);
  }, [startDownload]);

  const totalBytes = packStatus?.totalBytes ?? 0;
  const totalFiles = packStatus?.totalFiles ?? 0;
  const availableBytes = packStatus?.cachedBytes ?? 0;
  const downloadedBytes = packStatus?.completedBytes ?? availableBytes;
  const downloadedFiles = packStatus?.completedFiles ?? packStatus?.cachedFiles ?? 0;
  const percent = totalBytes > 0 ? Math.min(100, Math.floor((downloadedBytes / totalBytes) * 100)) : 0;
  return (
    <section className="offline-pack">
      <button
        className="offline-pack__button"
        type="button"
        onClick={startDownload}
        disabled={viewState === 'checking' || viewState === 'unavailable' || viewState === 'complete' || viewState === 'downloading'}
        aria-busy={viewState === 'downloading'}
        data-testid="button-download-offline-pack"
      >
        {viewState === 'downloading'
          ? 'Downloading…'
          : viewState === 'complete'
            ? 'Downloaded'
            : <><Download size={15} aria-hidden="true" /> Download</>}
      </button>
      {viewState === 'downloading' && (
        <div className="offline-pack__progress-group">
          <progress
            className="offline-pack__progress"
            value={percent}
            max={100}
            aria-label="Offline download progress"
          />
          <span className="sr-only">{`Downloading offline pack: ${percent}% (${downloadedFiles}/${totalFiles})`}</span>
        </div>
      )}
      {viewState === 'complete' && <p className="sr-only" role="status">Offline pack ready.</p>}
      {viewState === 'partial' && <p className="offline-pack__status" role="status">Some files failed. Tap retry to finish.</p>}
      {viewState === 'unavailable' && <p className="offline-pack__status" role="status">Offline pack is available on the published website.</p>}
      {viewState === 'quota-error' && <p className="offline-pack__status" role="alert">Not enough device storage. Free space, then retry.</p>}
      {viewState === 'error' && <p className="offline-pack__status" role="alert">Offline download failed. Check the connection and retry.</p>}
    </section>
  );
}
