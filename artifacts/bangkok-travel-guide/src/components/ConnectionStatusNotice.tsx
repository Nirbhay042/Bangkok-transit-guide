import { WifiOff, RefreshCw } from 'lucide-react';
import type { ConnectionStatus } from '../lib/connectionStatus';
import './ConnectionStatusNotice.css';

export function ConnectionStatusNotice({ status }: { status: ConnectionStatus }) {
  if (!status) return null;

  const offline = status === 'offline';
  return (
    <aside className="connection-status-notice" role="status" aria-live="polite" data-testid="connection-status">
      <WifiOff size={18} aria-hidden="true" />
      <p>
        <strong>{offline ? "You're offline." : 'Your connection is slow or unavailable.'}</strong>{' '}
        {offline
          ? 'Saved public guides and transit data may be out of date. Account, admin, payment, and community actions need internet.'
          : 'Check your Wi-Fi, then retry the page.'}
      </p>
      <button type="button" onClick={() => window.location.reload()} data-testid="button-retry-connection">
        <RefreshCw size={15} aria-hidden="true" />
        Try again
      </button>
    </aside>
  );
}
