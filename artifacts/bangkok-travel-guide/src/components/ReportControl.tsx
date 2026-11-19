import { useState, type FormEvent } from 'react';
import { Flag, X } from 'lucide-react';
import { useAuth } from '../lib/auth-client';
import { useCreateContentReport } from '@workspace/api-client-react';
import type { ContentReportInputReason, ContentReportInputTargetType } from '@workspace/api-client-react';
import { SignInNudge } from './AppShell';

const reasons: { value: ContentReportInputReason; label: string }[] = [
  { value: 'misleading', label: 'Misleading information' },
  { value: 'abusive', label: 'Abusive or harmful' },
  { value: 'spam', label: 'Spam or promotion' },
  { value: 'outdated', label: 'Outdated information' },
  { value: 'other', label: 'Something else' },
];

function isDuplicateError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /duplicate|already reported|already exists|conflict/i.test(message);
}

export function ReportControl({ targetType, targetId, testId }: {
  targetType: ContentReportInputTargetType;
  targetId: number;
  testId: string;
}) {
  const { isSignedIn } = useAuth();
  const report = useCreateContentReport({ request: { credentials: 'include' } });
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ContentReportInputReason>('misleading');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isSignedIn || report.isPending) return;
    setMessage('');
    report.mutate({
      data: {
        targetType,
        targetId,
        reason,
        ...(note.trim() ? { note: note.trim() } : {}),
      },
    }, {
      onSuccess: () => {
        setMessage('Report received. A moderator will review this note.');
        setNote('');
        setOpen(false);
      },
      onError: (error) => {
        setMessage(isDuplicateError(error)
          ? 'You have already reported this content.'
          : 'We could not send your report. Please try again.');
      },
    });
  }

  return (
    <div className="report-control" data-testid={`report-control-${testId}`}>
      {message && <p className={`report-feedback ${report.isError ? 'error' : 'success'}`} role={report.isError ? 'alert' : 'status'} data-testid={`status-report-${testId}`}>{message}</p>}
      {!message.startsWith('Report received') && <button
        type="button"
        className="report-trigger"
        aria-expanded={open}
        aria-label="Report this content"
        data-testid={`button-report-${testId}`}
        onClick={() => { setOpen((value) => !value); setMessage(''); }}
      ><Flag size={13} /> Report</button>}
      {open && <div className="report-popover">
        <div className="report-popover-heading"><strong>Tell us what’s wrong</strong><button type="button" aria-label="Close report form" data-testid={`button-close-report-${testId}`} onClick={() => setOpen(false)}><X size={14} /></button></div>
        {!isSignedIn ? <SignInNudge>Sign in to report content for moderator review.</SignInNudge> : <form onSubmit={submit}>
          <label htmlFor={`report-reason-${testId}`}>Reason
            <select id={`report-reason-${testId}`} value={reason} onChange={(event) => setReason(event.target.value as ContentReportInputReason)} data-testid={`select-report-reason-${testId}`}>
              {reasons.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label htmlFor={`report-note-${testId}`}>Additional context <span>Optional</span>
            <textarea id={`report-note-${testId}`} value={note} maxLength={1000} rows={3} placeholder="A short note can help the moderator understand." onChange={(event) => setNote(event.target.value)} data-testid={`input-report-note-${testId}`} />
          </label>
          <div className="report-form-actions"><button type="button" className="text-button" onClick={() => setOpen(false)}>Cancel</button><button className="button-primary" type="submit" disabled={report.isPending} data-testid={`button-submit-report-${testId}`}>{report.isPending ? 'Sending…' : 'Send report'}</button></div>
          {report.isError && <p className="form-error" role="alert">{message}</p>}
        </form>}
      </div>}
    </div>
  );
}
