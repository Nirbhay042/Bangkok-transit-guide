import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Save, Star } from "lucide-react";
import {
  getListAdminFeedbackQueryKey,
  useListAdminFeedback,
  useUpdateAdminFeedbackTriage,
} from "@workspace/api-client-react";
import type { AdminFeedbackEntry, ListAdminFeedbackParams } from "@workspace/api-client-react";
import { ErrorPanel, LoadingPanel } from "../components/AppShell";
import { adminErrorMessage } from "../lib/adminErrorMessage";

type StatusFilter = NonNullable<ListAdminFeedbackParams["status"]>;
type Status = AdminFeedbackEntry["status"];
type Priority = AdminFeedbackEntry["priority"];
type Assignment = "keep" | "me" | "unassigned";

const STATUS_LABEL: Record<Status, string> = { new: "New", in_progress: "In progress", resolved: "Resolved", closed: "Closed" };
const PRIORITY_LABEL: Record<Priority, string> = { low: "Low", normal: "Normal", high: "High", urgent: "Urgent" };

function fmt(value: string): string {
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function TriageForm({ entry }: { entry: AdminFeedbackEntry }) {
  const cache = useQueryClient();
  const [status, setStatus] = useState<Status>(entry.status);
  const [priority, setPriority] = useState<Priority>(entry.priority);
  const [note, setNote] = useState(entry.internalNote ?? "");
  const [assignment, setAssignment] = useState<Assignment>("keep");
  const [saved, setSaved] = useState(false);
  const update = useUpdateAdminFeedbackTriage();
  const dirty = status !== entry.status || priority !== entry.priority || note !== (entry.internalNote ?? "") || assignment !== "keep";
  const base = `feedback-${entry.id}`;

  return (
    <form className="admin-triage" onSubmit={(event) => {
      event.preventDefault();
      setSaved(false);
      update.mutate({ id: entry.id, data: { status, priority, internalNote: note.trim() ? note.trim() : null, assignment } }, {
        onSuccess: () => {
          setSaved(true);
          setAssignment("keep");
          void cache.invalidateQueries({ queryKey: getListAdminFeedbackQueryKey() });
          void cache.invalidateQueries({ queryKey: ["/api/admin/feedback"] });
          void cache.invalidateQueries({ queryKey: ["admin-audit"] });
        },
      });
    }}>
      <label htmlFor={`${base}-status`}>Status
        <select id={`${base}-status`} value={status} onChange={(e) => { setStatus(e.target.value as Status); setSaved(false); }} data-testid={`select-status-${entry.id}`}>
          {(Object.keys(STATUS_LABEL) as Status[]).map((key) => <option key={key} value={key}>{STATUS_LABEL[key]}</option>)}
        </select>
      </label>
      <label htmlFor={`${base}-priority`}>Priority
        <select id={`${base}-priority`} value={priority} onChange={(e) => { setPriority(e.target.value as Priority); setSaved(false); }} data-testid={`select-priority-${entry.id}`}>
          {(Object.keys(PRIORITY_LABEL) as Priority[]).map((key) => <option key={key} value={key}>{PRIORITY_LABEL[key]}</option>)}
        </select>
      </label>
      <label htmlFor={`${base}-assign`}>Assignment
        <select id={`${base}-assign`} value={assignment} onChange={(e) => { setAssignment(e.target.value as Assignment); setSaved(false); }} data-testid={`select-assignment-${entry.id}`}>
          <option value="keep">{entry.assignedToUserId ? "Keep current assignee" : "Keep unassigned"}</option>
          <option value="me">Assign to me</option>
          {entry.assignedToUserId && <option value="unassigned">Unassign</option>}
        </select>
      </label>
      <label htmlFor={`${base}-note`} className="admin-triage-note">Internal note <small>Visible only to administrators. Never shown publicly or sent to the submitter.</small>
        <textarea id={`${base}-note`} maxLength={2000} rows={2} value={note} onChange={(e) => { setNote(e.target.value); setSaved(false); }} placeholder="Context for other admins" data-testid={`input-note-${entry.id}`} />
      </label>
      <div className="admin-triage-actions">
        <button type="submit" className="admin-action" disabled={!dirty || update.isPending} data-testid={`button-save-triage-${entry.id}`}><Save size={14} aria-hidden="true" />{update.isPending ? "Saving…" : "Save triage"}</button>
        {saved && !dirty && <span role="status">Saved.</span>}
        {update.isError && <span className="admin-error" role="alert">{adminErrorMessage(update.error, "Feedback triage could not be saved.")}</span>}
      </div>
    </form>
  );
}

export default function AdminFeedbackWorkspace() {
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<StatusFilter>("all");
  const params: ListAdminFeedbackParams = { page, status };
  const feedback = useListAdminFeedback(params, { query: { queryKey: getListAdminFeedbackQueryKey(params) } });
  const data = feedback.data;
  const pageSize = data?.pageSize ?? 30;

  return (
    <section className="admin-section" aria-label="Visitor feedback triage">
      <div className="admin-section-heading">
        <div><span className="mini-label">PRIVATE ADMIN TRIAGE</span><h2>Visitor feedback</h2></div>
        <span>{(data?.total ?? 0).toLocaleString()} matching submissions</span>
      </div>
      <p className="admin-sessions-note">Feedback is anonymous. Triage is for internal tracking only; there is no way to reply to the person who submitted it.</p>
      <div className="admin-user-tools">
        <label className="admin-user-filter">Status
          <select value={status} onChange={(e) => { setStatus(e.target.value as StatusFilter); setPage(0); }} data-testid="select-feedback-filter">
            <option value="all">All statuses</option>
            {(Object.keys(STATUS_LABEL) as Status[]).map((key) => <option key={key} value={key}>{STATUS_LABEL[key]}</option>)}
          </select>
        </label>
      </div>
      {feedback.isLoading ? <LoadingPanel label="Loading visitor feedback" /> : feedback.isError ? (
        <ErrorPanel message={adminErrorMessage(feedback.error, "Visitor feedback could not be loaded.")} retry={() => feedback.refetch()} />
      ) : (
        <>
          <div className="admin-feedback-summary">
            <article><span>Average rating in results</span><strong>{data?.averageRating?.toFixed(1) ?? "—"} <small>/ 5</small></strong></article>
            <article><span>Rated submissions in results</span><strong>{(data?.ratedCount ?? 0).toLocaleString()}</strong></article>
          </div>
          {(data?.entries.length ?? 0) === 0 ? (
            <p className="admin-empty">{status === "all" ? "No feedback has been submitted yet." : `No feedback is marked ${STATUS_LABEL[status as Status].toLowerCase()}.`}</p>
          ) : (
            <div className="admin-feedback-list">
              {data?.entries.map((entry) => (
                <article className="admin-feedback-entry" key={entry.id} data-testid={`card-feedback-${entry.id}`}>
                  <div className="admin-feedback-entry-heading">
                    {entry.rating === null ? <span className="admin-feedback-no-rating">Comment only</span> : (
                      <span className="admin-feedback-stars" aria-label={`${entry.rating} out of 5 stars`}>
                        {Array.from({ length: 5 }, (_, index) => (
                          <Star key={index} size={15} fill={index < (entry.rating ?? 0) ? "currentColor" : "none"} aria-hidden="true" />
                        ))}
                        <strong>{entry.rating}/5</strong>
                      </span>
                    )}
                    <span className="admin-triage-badges">
                      <span className={`admin-status ${entry.status === "resolved" || entry.status === "closed" ? "is-healthy" : "is-unavailable"}`}>{STATUS_LABEL[entry.status]}</span>
                      <span className={`admin-triage-priority is-${entry.priority}`}>{PRIORITY_LABEL[entry.priority]} priority</span>
                       <span className="admin-triage-assignee">{entry.assignedToUserId ? `Assigned admin ID: ${entry.assignedToUserId}` : "Unassigned"}</span>
                    </span>
                    <time dateTime={entry.createdAt}>{fmt(entry.createdAt)}</time>
                  </div>
                  {entry.comment ? <p>{entry.comment}</p> : <p className="admin-feedback-no-comment">No written comment.</p>}
                  <TriageForm key={`${entry.id}-${entry.updatedAt}`} entry={entry} />
                  <small className="admin-triage-updated">Triage updated {fmt(entry.updatedAt)}</small>
                </article>
              ))}
            </div>
          )}
          <div className="admin-pagination">
            <button type="button" disabled={page === 0} onClick={() => setPage((v) => Math.max(0, v - 1))}>Previous</button>
            <span>Page {page + 1} of {Math.max(1, Math.ceil((data?.total ?? 0) / pageSize))}</span>
            <button type="button" disabled={(page + 1) * pageSize >= (data?.total ?? 0)} onClick={() => setPage((v) => v + 1)}>Next</button>
          </div>
        </>
      )}
    </section>
  );
}
