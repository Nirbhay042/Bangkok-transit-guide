import { useState } from 'react';
import { useAuth } from '../lib/auth-client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CircleAlert, Flag, Image, Map, MessageSquare, ShieldCheck, Star, Trash2, Users } from 'lucide-react';
import { Link } from 'wouter';
import {
  getCheckModerationAccessQueryKey,
  getListModerationReportsQueryKey,
  useCheckModerationAccess,
  useListModerationReports,
  useResolveContentReport,
} from '@workspace/api-client-react';
import { AppShell, ErrorPanel, LoadingPanel } from '../components/AppShell';

const reasonLabels: Record<string, string> = {
  misleading: 'Misleading information',
  abusive: 'Abusive or harmful',
  spam: 'Spam or promotion',
  outdated: 'Outdated information',
  other: 'Other concern',
};
const targetLabels: Record<string, string> = {
  review: 'Place review',
  forum_post: 'Discussion',
  forum_comment: 'Reply',
};

type ModeratorOverview = {
  travelerProfiles: number;
  tripPlans: number;
  publishedReviews: number;
  discussions: number;
  travelerPhotos: number;
  pendingReports: number;
};

async function loadModeratorOverview(): Promise<ModeratorOverview> {
  const response = await fetch('/api/moderation/overview', { credentials: 'include' });
  if (!response.ok) throw new Error('Overview request failed');
  return response.json() as Promise<ModeratorOverview>;
}

export default function Moderation() {
  const { isLoaded, isSignedIn } = useAuth();
  const cache = useQueryClient();
  const access = useCheckModerationAccess({
    query: { enabled: Boolean(isLoaded && isSignedIn), queryKey: getCheckModerationAccessQueryKey() },
    request: { credentials: 'include' },
  });
  const queueParams = { status: 'pending' as const };
  const historyParams = { status: 'resolved' as const };
  const queue = useListModerationReports(queueParams, {
    query: {
      enabled: Boolean(isLoaded && isSignedIn && access.data?.canModerate),
      queryKey: getListModerationReportsQueryKey(queueParams),
    },
    request: { credentials: 'include' },
  });
  const history = useListModerationReports(historyParams, {
    query: {
      enabled: Boolean(isLoaded && isSignedIn && access.data?.canModerate),
      queryKey: getListModerationReportsQueryKey(historyParams),
    },
    request: { credentials: 'include' },
  });
  const overview = useQuery({
    queryKey: ['/api/moderation/overview'],
    queryFn: loadModeratorOverview,
    enabled: Boolean(isLoaded && isSignedIn && access.data?.canModerate),
  });
  const resolve = useResolveContentReport({ request: { credentials: 'include' } });
  const [confirmRemove, setConfirmRemove] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('');

  function decide(id: number, action: 'dismiss' | 'hide') {
    resolve.mutate({ id, data: { action } }, {
      onSuccess: () => {
        setConfirmRemove(null);
        setFeedback(action === 'hide' ? 'Content hidden and report resolved.' : 'Report dismissed.');
        cache.invalidateQueries({ queryKey: getListModerationReportsQueryKey({ status: 'pending' }) });
        cache.invalidateQueries({ queryKey: getListModerationReportsQueryKey({ status: 'resolved' }) });
        cache.invalidateQueries({ queryKey: ['/api/moderation/overview'] });
      },
    });
  }

  if (!isLoaded || (isSignedIn && access.isLoading)) return <AppShell eyebrow="Moderation" title="Moderator desk"><LoadingPanel label="Checking moderator access" /></AppShell>;
  if (!isSignedIn) return <AppShell eyebrow="Moderator desk" title="Sign in to continue"><div className="moderation-gate"><ShieldCheck size={24} /><h2>This queue is for designated moderators.</h2><p>Sign in with an account that has moderator access to review traveler reports.</p><Link href="/sign-in">Sign in</Link></div></AppShell>;
  if (access.isError) return <AppShell eyebrow="Moderator desk" title="Could not load reports."><ErrorPanel message="We could not check moderator access." retry={() => access.refetch()} /></AppShell>;
  if (!access.data?.canModerate) return <AppShell eyebrow="Moderator desk" title="Moderator access required."><div className="moderation-gate"><ShieldCheck size={24} /><h2>This queue is for designated moderators.</h2><p>Your account does not have moderator access.</p></div></AppShell>;

  return <AppShell eyebrow="Community care" title="Moderator desk" intro="Review traveler flags with context. Dismiss reports that do not need action, or hide content that violates the community guidelines.">
    <div className="moderation-summary"><span><ShieldCheck size={17} /> Designated moderator view</span><b data-testid="text-report-count">{queue.data?.reports.length ?? 0} pending {queue.data?.reports.length === 1 ? 'report' : 'reports'}</b></div>
    <section className="moderation-overview" aria-label="Guide operations overview">
      <div className="moderation-overview-heading"><div><span className="mini-label">OPERATIONS SNAPSHOT</span><h2>Guide activity</h2></div>{overview.isError && <button className="text-button" type="button" onClick={() => overview.refetch()}>Retry</button>}</div>
      <div className="moderation-overview-grid">
        {[
          { label: 'Traveler profiles', value: overview.data?.travelerProfiles, Icon: Users },
          { label: 'Trip plans', value: overview.data?.tripPlans, Icon: Map },
          { label: 'Published reviews', value: overview.data?.publishedReviews, Icon: Star },
          { label: 'Discussions', value: overview.data?.discussions, Icon: MessageSquare },
          { label: 'Traveler photos', value: overview.data?.travelerPhotos, Icon: Image },
          { label: 'Pending reports', value: overview.data?.pendingReports, Icon: Flag },
        ].map(({ label, value, Icon }) => <article className="moderation-overview-card" key={label}>
          <span className="moderation-overview-icon"><Icon size={17} aria-hidden="true" /></span>
          <strong>{overview.isLoading ? '—' : overview.isError ? '—' : (value ?? 0).toLocaleString()}</strong>
          <span>{label}</span>
        </article>)}
      </div>
    </section>
    {feedback && <p className="moderation-feedback" role="status" data-testid="status-moderation">{feedback}</p>}
    {queue.isLoading ? <LoadingPanel label="Loading reports" /> : queue.isError ? <ErrorPanel message="The report queue could not be loaded." retry={() => queue.refetch()} /> : (queue.data?.reports.length ?? 0) === 0 ? <div className="empty-panel moderation-empty"><ShieldCheck size={25} /><span className="mini-label">NO PENDING REPORTS</span><h2>No reports are waiting.</h2><p>New traveler reports will appear here for review.</p></div> : <section className="moderation-queue" aria-label="Pending content reports">
      {queue.data?.reports.map((item) => <article className="moderation-card" key={item.id} data-testid={`card-report-${item.id}`}>
        <div className="moderation-card-top"><span className="report-type">{targetLabels[item.targetType] ?? item.targetType}</span><time>{new Date(item.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time></div>
        <div className="moderation-content">
          <div><span className="mini-label">REPORTED CONTENT</span><h2>{item.contentTitle || targetLabels[item.targetType] || 'Traveler content'}</h2><p className="moderation-quote">{item.contentText}</p><div className="moderation-author">By <strong>{item.authorName}</strong>{item.topic && <span> · {item.topic}</span>}{item.placeId && <span> · Place: {item.placeId}</span>}{item.rating != null && <span> · Rating: {item.rating}/5</span>}</div></div>
          <aside className="report-context"><span className="mini-label">REPORT CONTEXT</span><strong><CircleAlert size={14} />{reasonLabels[item.reason] ?? item.reason}</strong><p>{item.note || 'No additional note was provided.'}</p><small>Report #{item.id} · Content ID {item.targetId}</small></aside>
        </div>
        {confirmRemove === item.id ? <div className="remove-confirm" role="alertdialog" aria-label={`Confirm hiding content for report ${item.id}`}><div><strong>Hide this content?</strong><span>It will no longer appear to travelers. The report record will remain in the audit history.</span></div><button className="text-button" type="button" onClick={() => setConfirmRemove(null)} data-testid={`button-cancel-remove-${item.id}`}>Keep content</button><button className="button-danger" type="button" disabled={resolve.isPending} onClick={() => decide(item.id, 'hide')} data-testid={`button-confirm-remove-${item.id}`}>{resolve.isPending ? 'Hiding…' : 'Confirm hide'}</button></div> : <div className="moderation-actions"><button className="button-secondary" type="button" disabled={resolve.isPending} onClick={() => decide(item.id, 'dismiss')} data-testid={`button-dismiss-report-${item.id}`}><Check size={14} /> Dismiss report</button><button className="button-danger" type="button" disabled={resolve.isPending} onClick={() => setConfirmRemove(item.id)} data-testid={`button-remove-report-${item.id}`}><Trash2 size={14} /> Hide content</button></div>}
        {resolve.isError && <p className="form-error" role="alert">That decision could not be saved. Please try again.</p>}
      </article>)}
    </section>}
    <section className="moderation-history" aria-label="Resolved report history">
      <div className="moderation-history-heading"><div><span className="mini-label">AUDIT TRAIL</span><h2>Recently resolved</h2></div><span>{history.data?.reports.length ?? 0} records</span></div>
      {history.isLoading ? <LoadingPanel label="Loading resolution history" /> : history.isError ? <ErrorPanel message="Resolution history could not be loaded." retry={() => history.refetch()} /> : (history.data?.reports.length ?? 0) === 0 ? <p className="moderation-history-empty">Resolved reports will appear here with the moderator and time recorded.</p> : <div className="moderation-history-list">
        {history.data?.reports.map((item) => <article className="moderation-history-item" key={item.id} data-testid={`history-report-${item.id}`}>
          <div><strong>{item.status === 'removed' ? 'Content hidden' : 'Report dismissed'}</strong><span>{item.contentTitle} · {targetLabels[item.targetType] ?? item.targetType}</span><span>Reason: {reasonLabels[item.reason] ?? item.reason}{item.note ? ` · ${item.note}` : ''}</span></div>
          <div><span>Moderator {item.resolvedByUserId ?? 'unknown'} · Report #{item.id}</span><time>{item.resolvedAt ? new Date(item.resolvedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Time not recorded'}</time></div>
        </article>)}
      </div>}
    </section>
  </AppShell>;
}
