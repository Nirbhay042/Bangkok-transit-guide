import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle, ArrowUpRight, Bot, Database, Gauge, Send, ShieldCheck, Sparkles } from "lucide-react";
import { ErrorPanel, LoadingPanel } from "../components/AppShell";
import "./AdminIntelligence.css";

type HealthComponent = {
  name: string;
  status: "healthy" | "attention" | "critical" | "no-data";
  summary: string;
};
type HealthSnapshot = {
  generatedAt: string;
  health: {
    score: number;
    status: "healthy" | "attention" | "critical";
    components: HealthComponent[];
    limitations: string[];
  };
  signals: {
    database: { connected: boolean; probeMs: number | null; sizeBytes: number | null };
    api: { apiRequests24h: number; apiErrors24h: number; averageApiMs24h: number | null; openIncidents: number };
    runtime: { uptimeSeconds: number; heapUsedBytes: number };
  };
  caveat: string;
};
type AssistantAnswer = {
  answer: string;
  generatedAt: string;
  disclaimer: string;
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error || `Request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

const suggestedQuestions = [
  "Aaj ke visitors aur average session duration ka summary do.",
  "Last 30 days mein sabse popular pages aur features kaunse hain?",
  "Pichhle 24 ghante mein API errors aur response time kaise rahe?",
  "Website health mein sabse pehle kya check karna chahiye?",
];

function formatBytes(value: number): string {
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(value: number): string {
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export default function AdminIntelligencePanel() {
  const [question, setQuestion] = useState("");
  const snapshot = useQuery({
    queryKey: ["admin-intelligence-health"],
    queryFn: () => requestJson<HealthSnapshot>("/api/admin/intelligence/health"),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const ask = useMutation({
    mutationFn: (value: string) => requestJson<AssistantAnswer>("/api/admin/intelligence/ask", {
      method: "POST",
      body: JSON.stringify({ question: value }),
    }),
  });

  const submit = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed || ask.isPending) return;
    ask.mutate(trimmed);
  };
  const data = snapshot.data;

  return (
    <section className="admin-section admin-intelligence" aria-label="AI admin assistant and health analysis">
      <header className="admin-intelligence-header">
        <div className="admin-intelligence-title">
          <span className="admin-intelligence-mark"><Sparkles size={19} aria-hidden="true" /></span>
          <div>
            <span className="mini-label">PHASE 3 · INTELLIGENCE</span>
            <h2>Admin assistant</h2>
            <p>Ask about privacy-limited site metrics, API health, and recorded incidents. AI requests use Replit credits.</p>
          </div>
        </div>
        <span className="admin-intelligence-safety"><ShieldCheck size={14} /> Read-only · admin-only</span>
      </header>

      {snapshot.isLoading ? <LoadingPanel label="Checking current health signals" /> : snapshot.isError ? (
        <ErrorPanel message="The health snapshot could not be loaded." retry={() => void snapshot.refetch()} />
      ) : data && (
        <div className="admin-intelligence-health">
          <div className="admin-intelligence-score">
            <span>Operational signal score</span>
            <strong>{data.health.score}<small>/100</small></strong>
            <span className={`admin-intelligence-status is-${data.health.status}`}>{data.health.status}</span>
            <p>Rule-based snapshot, refreshed {new Date(data.generatedAt).toLocaleTimeString()}.</p>
          </div>
          <div className="admin-intelligence-signals">
            <article><Database size={16} /><span>Database</span><strong>{data.signals.database.connected ? "Connected" : "Unavailable"}</strong><small>{data.signals.database.probeMs == null ? "No probe" : `${data.signals.database.probeMs} ms probe`} · {data.signals.database.sizeBytes == null ? "size unavailable" : formatBytes(data.signals.database.sizeBytes)}</small></article>
            <article><Gauge size={16} /><span>API · 24 hours</span><strong>{data.signals.api.apiRequests24h.toLocaleString()} requests</strong><small>{data.signals.api.apiErrors24h.toLocaleString()} server errors · {data.signals.api.averageApiMs24h == null ? "no latency data" : `${Math.round(data.signals.api.averageApiMs24h)} ms average`}</small></article>
            <article><AlertTriangle size={16} /><span>Open incidents</span><strong>{data.signals.api.openIncidents}</strong><small>Unresolved, seen in the last 7 days</small></article>
            <article><Activity size={16} /><span>Current process</span><strong>{formatDuration(data.signals.runtime.uptimeSeconds)}</strong><small>{formatBytes(data.signals.runtime.heapUsedBytes)} heap currently used</small></article>
          </div>
          <div className="admin-intelligence-components">
            {data.health.components.map((component) => (
              <article key={component.name}>
                <span className={`admin-intelligence-dot is-${component.status}`} />
                <div><strong>{component.name}</strong><p>{component.summary}</p></div>
              </article>
            ))}
          </div>
          <p className="admin-intelligence-caveat">{data.caveat} {data.health.limitations[0]}</p>
        </div>
      )}

      <div className="admin-assistant">
        <div className="admin-assistant-heading">
          <Bot size={18} aria-hidden="true" />
          <div><h3>Ask about your site</h3><p>Answers use aggregated metrics only; the assistant cannot run commands or change settings.</p></div>
        </div>
        <div className="admin-assistant-prompts" aria-label="Suggested questions">
          {suggestedQuestions.map((prompt) => (
            <button type="button" key={prompt} onClick={() => { setQuestion(prompt); submit(prompt); }} disabled={ask.isPending}>
              {prompt}<ArrowUpRight size={13} aria-hidden="true" />
            </button>
          ))}
        </div>
        <form className="admin-assistant-form" onSubmit={(event) => { event.preventDefault(); submit(question); }}>
          <label htmlFor="admin-assistant-question">Your question</label>
          <textarea
            id="admin-assistant-question"
            value={question}
            onChange={(event) => setQuestion(event.target.value.slice(0, 500))}
            placeholder="For example: Why did the API error count increase?"
            rows={3}
            maxLength={500}
          />
          <div className="admin-assistant-submit">
            <small>{question.length}/500 · AI response may be incomplete; verify before acting.</small>
            <button type="submit" disabled={ask.isPending || question.trim().length < 2}>
              <Send size={14} />{ask.isPending ? "Analyzing…" : "Ask assistant"}
            </button>
          </div>
        </form>
        {ask.isError && <p className="admin-assistant-error" role="alert">{ask.error.message}</p>}
        {ask.data && (
          <article className="admin-assistant-answer" aria-live="polite">
            <div><Sparkles size={15} /><strong>Assistant response</strong><time>{new Date(ask.data.generatedAt).toLocaleString()}</time></div>
            <p>{ask.data.answer}</p>
            <small>{ask.data.disclaimer}</small>
          </article>
        )}
        <p className="admin-assistant-privacy"><ShieldCheck size={13} /> No passwords, email addresses, raw IPs, search text, or individual browsing histories are sent in the analytics snapshot.</p>
      </div>
    </section>
  );
}
