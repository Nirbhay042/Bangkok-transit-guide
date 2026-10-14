import { useState } from 'react';
import { useAuth } from '@clerk/react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, CircleAlert, ShieldCheck, Trash2 } from 'lucide-react';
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

export default function Moderation() {
  const { isLoaded, isSignedIn } = useAuth();
  const cache = useQueryClient();
  const access = useCheckModerationAccess({
    query: { enabled: Boolean(isLoaded && isSignedIn), queryKey: getCheckModerationAccessQueryKey() },
    request: { credentials: 'include' },
  });
  const queue = useListModerationReports({
    query: {
      enabled: Boolean(isLoaded && isSignedIn && access.data?.canModerate),
      queryKey: getListModerationReportsQueryKey(),
    },
    request: { credentials: 'include' },
  });
  const resolve = useResolveContentReport({ request: { credentials: 'include' } });
  const [confirmRemove, setConfirmRemove] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('');

  function decide(id: number, action: 'dismiss' | 'remove') {
    resolve.mutate({ id, data: { action } }, {
      onSuccess: () => {
        setConfirmRemove(null);
        setFeedback(action === 'remove' ? 'Content removed and report resolved.' : 'Report dismissed.');
        cache.invalidateQueries({ queryKey: getListModerationReportsQueryKey() });
      },
    });
  }

  if (!isLoaded || (isSignedIn && access.isLoading)) return <AppShell eyebrow="A quieter corner of the field guide" title="Moderator desk"><LoadingPanel label="Checking moderator access" /></AppShell>;
  if (!isSignedIn) return <AppShell eyebrow="Moderator desk" title="Sign in to continue"><div className="moderation-gate"><ShieldCheck size={24} /><h2>This queue is for designated moderators.</h2><p>Sign in with an account that has moderator access to review traveler reports.</p><Link href="/sign-in">Sign in</Link></div></AppShell>;
  if (access.isError) return <AppShell eyebrow="Moderator desk" title="The queue is out of reach"><ErrorPanel message="We could not check moderator access." retry={() => access.refetch()} /></AppShell>;
  if (!access.data?.canModerate) return <AppShell eyebrow="Moderator desk" title="Not on your map"><div className="moderation-gate"><ShieldCheck size={24} /><h2>This queue is for designated moderators.</h2><p>Your account does not have moderator access.</p></div></AppShell>;

  return <AppShell eyebrow="Community care · Bangkok field guide" title="Moderator desk" intro="Review traveler flags with context. Dismiss reports that do not need action, or remove content that violates the community guidelines.">
    <div className="moderation-summary"><span><ShieldCheck size={17} /> Designated moderator view</span><b data-testid="text-report-count">{queue.data?.reports.length ?? 0} pending {queue.data?.reports.length === 1 ? 'report' : 'reports'}</b></div>
    {feedback && <p className="moderation-feedback" role="status" data-testid="status-moderation">{feedback}</p>}
    {queue.isLoading ? <LoadingPanel label="Gathering reports for review" /> : queue.isError ? <ErrorPanel message="The report queue could not be loaded." retry={() => queue.refetch()} /> : (queue.data?.reports.length ?? 0) === 0 ? <div className="empty-panel moderation-empty"><ShieldCheck size={25} /><span className="mini-label">ALL CLEAR FOR NOW</span><h2>No reports are waiting.</h2><p>New traveler reports will appear here for review.</p></div> : <section className="moderation-queue" aria-label="Pending content reports">
      {queue.data?.reports.map((item) => <article className="moderation-card" key={item.id} data-testid={`card-report-${item.id}`}>
        <div className="moderation-card-top"><span className="report-type">{targetLabels[item.targetType] ?? item.targetType}</span><time>{new Date(item.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time></div>
        <div className="moderation-content">
          <div><span className="mini-label">REPORTED CONTENT</span><h2>{item.contentTitle || targetLabels[item.targetType] || 'Traveler content'}</h2><p className="moderation-quote">{item.contentText}</p><div className="moderation-author">By <strong>{item.authorName}</strong>{item.topic && <span> · {item.topic}</span>}{item.placeId && <span> · Place: {item.placeId}</span>}{item.rating != null && <span> · Rating: {item.rating}/5</span>}</div></div>
          <aside className="report-context"><span className="mini-label">REPORT CONTEXT</span><strong><CircleAlert size={14} />{reasonLabels[item.reason] ?? item.reason}</strong><p>{item.note || 'No additional note was provided.'}</p><small>Report #{item.id} · Content ID {item.targetId}</small></aside>
        </div>
        {confirmRemove === item.id ? <div className="remove-confirm" role="alertdialog" aria-label={`Confirm removal of report ${item.id}`}><div><strong>Remove this content?</strong><span>This action cannot be undone.</span></div><button className="text-button" type="button" onClick={() => setConfirmRemove(null)} data-testid={`button-cancel-remove-${item.id}`}>Keep content</button><button className="button-danger" type="button" disabled={resolve.isPending} onClick={() => decide(item.id, 'remove')} data-testid={`button-confirm-remove-${item.id}`}>{resolve.isPending ? 'Removing…' : 'Confirm removal'}</button></div> : <div className="moderation-actions"><button className="button-secondary" type="button" disabled={resolve.isPending} onClick={() => decide(item.id, 'dismiss')} data-testid={`button-dismiss-report-${item.id}`}><Check size={14} /> Dismiss report</button><button className="button-danger" type="button" disabled={resolve.isPending} onClick={() => setConfirmRemove(item.id)} data-testid={`button-remove-report-${item.id}`}><Trash2 size={14} /> Remove content</button></div>}
        {resolve.isError && <p className="form-error" role="alert">That decision could not be saved. Please try again.</p>}
      </article>)}
    </section>}
  </AppShell>;
}
