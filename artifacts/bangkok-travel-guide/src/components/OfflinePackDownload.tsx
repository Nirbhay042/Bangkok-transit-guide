import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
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
  const operationIdRef = useRef<string | null>(null);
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
        operationIdRef.current = null;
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
      operationIdRef.current = null;
      channelRef.current?.close();
      channelRef.current = null;
      return;
    }

    if (data.type === 'offline-pack-error') {
      setViewState(data.code === 'quota' ? 'quota-error' : 'error');
      operationIdRef.current = null;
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

  const startDownload = () => {
    const controller = navigator.serviceWorker?.controller;
    if (!controller) {
      setViewState('unavailable');
      return;
    }

    const operationId = typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const channel = new MessageChannel();
    channelRef.current?.close();
    channelRef.current = channel.port1;
    operationIdRef.current = operationId;
    channel.port1.onmessage = (event: MessageEvent<Record<string, unknown>>) => readMessage(event.data);
    setViewState('downloading');
    messageTimeoutRef.current = window.setTimeout(() => {
      setViewState('error');
      operationIdRef.current = null;
      channel.port1.close();
      channelRef.current = null;
    }, 120_000);
    controller.postMessage({ type: 'DOWNLOAD_OFFLINE_PACK', operationId }, [channel.port2]);
  };

  const cancelDownload = () => {
    const operationId = operationIdRef.current;
    if (!operationId) return;
    navigator.serviceWorker?.controller?.postMessage({ type: 'CANCEL_OFFLINE_PACK', operationId });
  };

  const totalBytes = packStatus?.totalBytes ?? 0;
  const totalFiles = packStatus?.totalFiles ?? 0;
  const availableBytes = packStatus?.cachedBytes ?? 0;
  const downloadedBytes = packStatus?.completedBytes ?? availableBytes;
  const downloadedFiles = packStatus?.completedFiles ?? packStatus?.cachedFiles ?? 0;
  const percent = totalBytes > 0 ? Math.min(100, Math.floor((downloadedBytes / totalBytes) * 100)) : 0;
  const sizeMb = totalBytes > 0 ? Math.ceil(totalBytes / 1_048_576) : 0;

  return (
    <section className="offline-pack">
      <button
        className="offline-pack__button"
        type="button"
        onClick={viewState === 'downloading' ? cancelDownload : startDownload}
        disabled={viewState === 'checking' || viewState === 'unavailable' || viewState === 'complete'}
        data-testid="button-download-offline-pack"
      >
        {viewState === 'downloading'
          ? <><X size={14} aria-hidden="true" /> Cancel offline download</>
          : viewState === 'complete'
            ? <><Download size={14} aria-hidden="true" /> Saved offline</>
            : <><Download size={14} aria-hidden="true" /> Download offline pack</>}
      </button>
      {sizeMb > 0 && (
        <p className="offline-pack__hint">
          {`Offline pack: about ${sizeMb} MB. Photos and videos included; route calculations still need internet.`}
        </p>
      )}
      {viewState === 'downloading' && (
        <div className="offline-pack__progress-group">
          <progress
            className="offline-pack__progress"
            value={percent}
            max={100}
            aria-label="Offline download progress"
          />
          <span>{`Downloading offline pack: ${percent}% (${downloadedFiles}/${totalFiles})`}</span>
        </div>
      )}
      {viewState === 'complete' && <p className="offline-pack__status" role="status">Offline pack ready.</p>}
      {viewState === 'partial' && <p className="offline-pack__status" role="status">Some files failed. Tap retry to finish.</p>}
      {viewState === 'unavailable' && <p className="offline-pack__status" role="status">Offline pack is available on the published website.</p>}
      {viewState === 'quota-error' && <p className="offline-pack__status" role="alert">Not enough device storage. Free space, then retry.</p>}
      {viewState === 'error' && <p className="offline-pack__status" role="alert">Offline download failed. Check the connection and retry.</p>}
      {viewState === 'checking' && <p className="offline-pack__status">Checking offline pack…</p>}
    </section>
  );
}
