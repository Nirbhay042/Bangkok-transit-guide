export type AdminAssistantKnowledgeSection = {
  title: string;
  reference: string;
  content: string;
};

type KnowledgeEntry = AdminAssistantKnowledgeSection & {
  id: string;
  keywords: string[];
};

const knowledge: KnowledgeEntry[] = [
  {
    id: "site-overview",
    title: "Website features and access",
    reference: "Site guide · public pages and account access",
    keywords: ["website", "site", "feature", "map", "hotel", "metro", "food", "eat", "attraction", "market", "trip", "profile", "community", "booking", "points", "guest", "visitor", "sign in", "sign up"],
    content: "Bangkok Transit Guide is a traveler-focused Bangkok guide. Public visitors can browse map and destination guides such as hotels, food, metro, markets and attractions. Sign-in is for personal/account actions such as saved places, trip planning, profile and community contributions. Reservation links lead to providers; the guide does not confirm or process hotel/activity bookings. Guide points have no cash value. Do not claim subscription/payment features are live unless the current admin data says so.",
  },
  {
    id: "admin-map",
    title: "Admin sections and what they control",
    reference: "Admin console · section navigation",
    keywords: ["admin", "control", "button", "panel", "dashboard", "tab", "section", "what can", "where", "how", "kaise", "kahan", "kaam", "option"],
    content: "Admin console sections: Overview shows aggregate account/content/error totals and system status; Analytics shows daily aggregate page-view, country, and feature-use counts; AI assistant contains health, thresholds, SEO draft review, Search Console, automations and Phase 3 operations; Users searches/filters accounts, exports, invites, edits names, inspects/revokes sessions, suspends/restores, or deletes accounts with safeguards; Content & site edits CMS items, site settings/branding/navigation, SEO metadata and redirects/link audit; Notifications drafts, publishes, edits and archives in-app notices for signed-in travelers; Monitoring shows API/database/runtime and historical browser-performance samples (new collection is disabled); Errors & alerts lists grouped server incidents and lets an admin mark them resolved; Admin activity shows and exports the audit trail; Feedback privately triages anonymous feedback. Each section only performs the action named in its UI; no assistant response itself changes these records.",
  },
  {
    id: "analytics",
    title: "Analytics and visitor data",
    reference: "Admin > Analytics · Privacy Policy",
    keywords: ["analytics", "visitor", "country", "page", "session", "duration", "time spent", "click", "traffic", "zero", "consent", "anonymous"],
    content: "Site analytics do not show a consent popup. They store daily aggregate counts for approved page views and feature uses, with a country code from the platform header when available. No visitor/session IDs, account links, raw URLs, search text, browser/device/source details, or raw IP are stored in the analytics table. Country, page, and feature breakdown groups below five events are hidden; totals are counts, not unique visitors. Users can opt out in the Privacy Policy, and DNT/GPC is respected. Aggregates are retained up to 90 days. Earlier opt-in visitor/session records are not extended and expire under their existing retention period. Browser performance samples are historical only; new collection is disabled.",
  },
  {
    id: "users",
    title: "User management and account safeguards",
    reference: "Admin > Users · Phase 1 readiness",
    keywords: ["user", "account", "invite", "suspend", "restore", "delete", "session", "password", "email", "login", "sign in", "profile", "traveler"],
    content: "In Admin > Users, search by supported account fields, filter status, sort and paginate; CSV/Excel exports follow the selected user report. Invite sends a provider invitation. Edit changes profile names. Active sessions lists provider-reported sessions; ending one requires confirmation, is audited, and the current admin session cannot be ended there. Suspend blocks sign-in until restored. Delete is destructive and has exact-email/authorization safeguards; it removes private traveler data and anonymizes retained public contributions. Admins cannot read passwords, password history or override identity-provider email verification. Never return individual account details in the AI answer; use the Users page for authorized account work.",
  },
  {
    id: "content",
    title: "CMS content and website settings",
    reference: "Admin > Content & site · Phase 1 readiness",
    keywords: ["content", "cms", "page", "blog", "announcement", "faq", "banner", "media", "publish", "draft", "schedule", "archive", "branding", "theme", "navigation", "settings"],
    content: "Admin > Content & site > Content manages page, blog, announcement, FAQ, banner and media-reference items. Draft, published and scheduled statuses control visitor visibility; saving a draft does not publish it. Existing published items can be edited; archive removes an item from public content and is not undone from that screen. Media upload stores the asset, then the content item must be saved to use it. Website settings cover site identity/branding, theme, language/timezone, navigation, social links and maintenance mode. Tell the admin to review the preview and public result after saving; do not claim an unsaved draft is live.",
  },
  {
    id: "seo",
    title: "SEO metadata and indexing controls",
    reference: "Admin > Content & site > SEO",
    keywords: ["seo", "search", "google", "index", "noindex", "sitemap", "robots", "title", "description", "canonical", "meta", "search console"],
    content: "Admin > Content & site > SEO selects a public route, edits its metadata and no-index setting, previews completeness, then Save metadata persists the override. No-index asks search engines not to index a page; do not turn it on for pages meant to appear in search. Sitemap/robots support is separate. Google Search Console reporting is a separate private, read-only Admin Intelligence tool; report dates and Google processing may lag. Index requests do not guarantee immediate indexing or top rankings.",
  },
  {
    id: "redirects",
    title: "Redirects and internal link checks",
    reference: "Admin > Content & site > Redirects & links",
    keywords: ["redirect", "301", "302", "broken link", "link audit", "url", "path", "link"],
    content: "Admin > Content & site > Redirects & links accepts a source path and destination path/URL, with 301 permanent or 302 temporary status. Save redirect stores a browser-side rule that applies on the next page visit. Edit changes a saved rule; Delete removes it after confirmation. Run check audits internal links in published CMS pages against known guide routes, CMS pages and redirects; it does not fetch external websites. Recheck the destination and source path after a change.",
  },
  {
    id: "notifications",
    title: "In-app notifications",
    reference: "Admin > Notifications",
    keywords: ["notification", "notice", "announcement", "in app", "expiry", "read count", "publish notice"],
    content: "Admin > Notifications creates or edits a title/message, optional expiry and draft/published status. Save draft keeps it unpublished; Publish shows it to signed-in users. Edit changes a non-archived notice; Archive removes it from active notice history. Read totals are aggregated; there is no per-person read history or email/push delivery through this workspace. Review title, message and expiry before publishing.",
  },
  {
    id: "monitoring",
    title: "Monitoring and error incidents",
    reference: "Admin > Monitoring and Errors & alerts · Phase 2 readiness",
    keywords: ["monitoring", "error", "incident", "latency", "slow", "database", "api", "server", "resolve", "refresh", "health", "crash"],
    content: "Monitoring reports current API-process and database probes, stored API request/status/latency aggregates, runtime/resource estimates, and historical sampled browser-performance values; new browser-performance collection is disabled. Refresh reloads the report; CSV and print/PDF export the displayed snapshot. Errors & alerts shows grouped server incidents by method, route template and status; Mark resolved closes the current record, while a later occurrence can reopen it. The AI gets bounded health summaries and recent sanitized incident route/status/count data, not stack traces, request IDs, raw logs, IPs or account identity. Browser errors are not comprehensively captured. For an active error, note time range/route/status, refresh, compare database/API signals, open Errors & alerts, then inspect Replit deployment logs/monitoring for details unavailable inside this app. HTTP 401/403/429 counts are signals, not proof of an attack.",
  },
  {
    id: "security",
    title: "Security signals and what they cannot prove",
    reference: "Admin > Monitoring · Phase 2 readiness",
    keywords: ["security", "hack", "attack", "vulnerability", "unauthorized", "401", "403", "429", "rate limit", "ip", "risk"],
    content: "Security visibility here is limited to configured-control status and aggregate HTTP 401/403/404/429/5xx patterns. These counts cannot identify a person, show raw IPs, prove an attack, or replace a security scan. Login-risk feeds, IP reputation/block lists, WAF/malware detection, SSL-expiry probes and full provider health are not configured in this admin console. Do not label a visitor a hacker from a status count. Use Security Center/provider tools or a dedicated authorized scan for those questions.",
  },
  {
    id: "search-console",
    title: "Google Search Console report",
    reference: "Admin Intelligence > Google Search Console",
    keywords: ["search console", "google", "clicks", "impressions", "query", "property", "oauth", "connect google"],
    content: "The Admin Intelligence Search Console panel is private and read-only. Connect/reconnect requires an authorized owner account and configured OAuth credentials; Refresh report reloads Google data; Disconnect removes the app connection. It reports Google Search Console performance such as clicks, impressions, CTR, average position, pages and queries for the selected period. Google can omit low-volume/anonymized queries and data may lag. This is not the same as site analytics and cannot guarantee indexing or rankings. Never expose OAuth secrets or tokens.",
  },
  {
    id: "intelligence",
    title: "AI, thresholds, SEO review and automations",
    reference: "Admin > AI assistant",
    keywords: ["ai", "assistant", "threshold", "alert", "automation", "schedule", "seo review", "report", "search console", "replit credits"],
    content: "The Admin AI assistant answers with the site handbook plus the current bounded snapshot; it is read-only. Monitoring thresholds are evaluated when the dashboard refreshes; they do not themselves send email, push, SMS or webhooks. AI SEO draft review uses published CMS text only, makes suggestions and does not save them or use keyword-volume/Search Console data. Automation schedules start disabled; available tasks are health snapshot/alert check, SEO metadata audit and aggregate analytics report. Enabling or running an analytics-report schedule may email daily aggregate page, feature, and country totals to configured admin inboxes after confirmation. Actual scheduled execution requires the separate scheduled deployment configured in the operations runbook.",
  },
  {
    id: "phase3",
    title: "Admin reports, email and approval workflow",
    reference: "Admin > AI assistant > Phase 3 operations · docs/phase-3-operations.md",
    keywords: ["phase 3", "phase3", "email", "resend", "test email", "approval", "approve", "workflow", "report", "export"],
    content: "Phase 3 operations can generate bounded aggregate AI reports for download; they do not automatically change site content. Send test email sends one message to configured administrator addresses only after confirmation; accepted by Resend does not prove inbox delivery. Approval workflow can apply only its validated alert-threshold action after distinct authorized admin approvals; other free-text requests remain review records and are not executed. Scheduled worker configuration and production deployment changes must be checked in Replit Publishing/Deployments; the assistant cannot publish or change them.",
  },
  {
    id: "feedback-audit",
    title: "Feedback triage and admin audit",
    reference: "Admin > Feedback and Admin activity",
    keywords: ["feedback", "rating", "comment", "priority", "assign", "triage", "audit", "activity log", "export"],
    content: "Feedback is anonymous and is a private triage queue, not a two-way support inbox. Filter by status, review rating/comment, set status/priority/assignee/internal note, then Save triage; there is no respondent identity or reply function. Admin activity lists the latest 100 recorded actions and can export an allowed date range as CSV. It is not a complete before/after or identity-provider login history.",
  },
  {
    id: "assistant-limits",
    title: "Assistant data and access limits",
    reference: "AI assistant · privacy and safety boundaries",
    keywords: ["limit", "privacy", "data", "secret", "password", "email", "logs", "source", "knowledge", "replit"],
    content: "This assistant does not know everything Replit knows. It can use this maintained Bangkok Transit Guide handbook and the live snapshots explicitly passed to its server endpoint. It cannot inspect the whole repository on demand, Replit workspace secrets, external provider dashboards, browser state, deployment logs, or unprovided files. It receives aggregate counts and sanitized route/status incident summaries, not passwords, tokens, email addresses, raw IPs, account-linked browsing histories, or raw logs. If requested information is absent from the handbook/snapshot, say so and point to the relevant Admin page or Replit tool; do not invent facts. Never execute a suggested action.",
  },
];

const alwaysIncludeIds = ["site-overview", "admin-map", "assistant-limits"];
const stopWords = new Set([
  "a", "an", "and", "are", "can", "do", "does", "for", "from", "how", "i", "in", "is",
  "it", "me", "my", "of", "on", "or", "the", "this", "to", "what", "when", "where",
  "which", "why", "with", "you", "your", "kya", "kaise", "kahan", "hai", "h", "ka",
  "ke", "ki", "ko", "me", "mein", "pr", "par", "mujhe", "batao", "btao", "kro",
]);

function normalize(value: string): string {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function scoreEntry(query: string, queryTokens: Set<string>, entry: KnowledgeEntry): number {
  let score = 0;
  const title = normalize(entry.title);
  if (query.includes(title)) score += 8;
  for (const keyword of entry.keywords) {
    const normalized = normalize(keyword);
    if (!normalized) continue;
    if (query.includes(normalized)) {
      score += normalized.includes(" ") ? 5 : 3;
      continue;
    }
    const keywordTokens = normalized.split(" ").filter((token) => token.length > 2 && !stopWords.has(token));
    if (keywordTokens.length && keywordTokens.some((token) => queryTokens.has(token))) score += 1;
  }
  return score;
}

export function retrieveAdminAssistantKnowledge(question: string, maxRelevantSections = 3): AdminAssistantKnowledgeSection[] {
  const query = normalize(question);
  const queryTokens = new Set(query.split(" ").filter((token) => token.length > 1 && !stopWords.has(token)));
  const alwaysIncluded = knowledge.filter((entry) => alwaysIncludeIds.includes(entry.id));
  const relevant = knowledge
    .filter((entry) => !alwaysIncludeIds.includes(entry.id))
    .map((entry) => ({ entry, score: scoreEntry(query, queryTokens, entry) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title))
    .slice(0, Math.max(0, maxRelevantSections))
    .map(({ entry }) => entry);
  const chosen = [...alwaysIncluded, ...relevant];
  return chosen.map(({ title, reference, content }) => ({ title, reference, content }));
}
