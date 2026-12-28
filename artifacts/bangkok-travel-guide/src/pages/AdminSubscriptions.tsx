import {
  getGetAdminSubscriptionSummaryQueryKey,
  getGetSubscriptionAccessPolicyQueryKey,
  useGetAdminSubscriptionSummary,
  useUpdateAdminSubscriptionAccessPolicy,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { CreditCard, LockKeyhole, UnlockKeyhole } from "lucide-react";
import { useState } from "react";
import { adminErrorMessage } from "../lib/adminErrorMessage";
import { ErrorPanel, LoadingPanel } from "../components/AppShell";
import "./AdminSubscriptions.css";

function formatMonth(value: string): string {
  const date = new Date(`${value}-01T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(date);
}

export default function AdminSubscriptions() {
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState("");
  const summary = useGetAdminSubscriptionSummary({
    query: { queryKey: getGetAdminSubscriptionSummaryQueryKey(), refetchInterval: 60_000 },
    request: { credentials: "include" },
  });
  const updatePolicy = useUpdateAdminSubscriptionAccessPolicy({
    request: { credentials: "include" },
    mutation: {
      onMutate: () => setMutationError(""),
      onSuccess: async (policy) => {
        queryClient.setQueryData(getGetSubscriptionAccessPolicyQueryKey(), policy);
        queryClient.setQueryData(
          getGetAdminSubscriptionSummaryQueryKey(),
          (current: typeof summary.data) => current ? { ...current, policy } : current,
        );
        await queryClient.invalidateQueries({ queryKey: getGetSubscriptionAccessPolicyQueryKey() });
      },
      onError: (error) => setMutationError(adminErrorMessage(error, "Premium access settings could not be saved.")),
    },
  });

  if (summary.isLoading) return <section className="admin-section" aria-label="Premium access"><LoadingPanel label="Loading subscription report" /></section>;
  if (summary.isError || !summary.data) {
    return <section className="admin-section" aria-label="Premium access">
      <ErrorPanel message={adminErrorMessage(summary.error, "Subscription data could not be loaded.")} retry={() => summary.refetch()} />
    </section>;
  }

  const { policy } = summary.data;
  const mostPopularMonth = [...summary.data.monthly]
    .sort((left, right) => right.paidAccounts - left.paidAccounts || right.month.localeCompare(left.month))[0];
  const months = [...summary.data.monthly].reverse();

  return (
    <div className="admin-subscriptions">
      <section className="admin-section" aria-labelledby="admin-subscriptions-title">
        <div className="admin-section-heading admin-subscriptions__heading">
          <div>
            <span className="mini-label">PREMIUM ACCESS</span>
            <h2 id="admin-subscriptions-title">Subscriptions and free limits</h2>
            <p>Review paid Premium passes and control whether feature limits are active.</p>
          </div>
          <button
            type="button"
            className={`admin-subscriptions__toggle${policy.enabled ? " is-enabled" : ""}`}
            aria-pressed={policy.enabled}
            disabled={updatePolicy.isPending}
            onClick={() => updatePolicy.mutate({ data: { enabled: !policy.enabled } })}
          >
            {policy.enabled ? <LockKeyhole size={17} /> : <UnlockKeyhole size={17} />}
            {updatePolicy.isPending ? "Saving…" : policy.enabled ? "Turn limits off" : "Turn limits on"}
          </button>
        </div>

        {mutationError && <p className="admin-feedback" role="alert">{mutationError}</p>}
        <div className={`admin-subscriptions__status${policy.enabled ? " is-enabled" : ""}`} role="status">
          <span>{policy.enabled ? "Premium limits are ON" : "Premium limits are OFF"}</span>
          <p>{policy.enabled
            ? "The Map stays free. Free allowances are 100 hotels, 200 restaurant listings, 10 attractions, 50 markets, 10 Metro route/fare calculations, and 10 bus searches each Bangkok day. Turning limits on restores these caps; a valid Premium pass unlocks the rest."
            : "All Premium-locked listings and daily Metro and bus limits are free for everyone while this is off. Turning limits back on restores the caps above. Sign-in-only personal trips and saved places still require an account."}</p>
        </div>

        <div className="admin-subscriptions__metrics">
          <article><span>Accounts with a paid pass</span><strong>{summary.data.totalPaidAccounts.toLocaleString()}</strong></article>
          <article><span>Active Premium passes</span><strong>{summary.data.activePremiumPasses.toLocaleString()}</strong></article>
          <article><span>Successful pass purchases</span><strong>{summary.data.totalCapturedPassPurchases.toLocaleString()}</strong></article>
          <article><span>Highest month</span><strong>{mostPopularMonth?.paidAccounts ? formatMonth(mostPopularMonth.month) : "No payments yet"}</strong></article>
        </div>
      </section>

      <section className="admin-section" aria-labelledby="admin-subscription-months-title">
        <div className="admin-section-heading">
          <div><span className="mini-label">LAST 12 MONTHS</span><h2 id="admin-subscription-months-title">Paid pass activity</h2></div>
          <span>Only captured one-time payments count; months with no purchases show 0.</span>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Month</th><th>Paid accounts</th><th>Pass purchases</th></tr></thead>
            <tbody>
              {months.map((month) => (
                <tr key={month.month}>
                  <td>{formatMonth(month.month)}</td>
                  <td>{month.paidAccounts.toLocaleString()}</td>
                  <td>{month.passPurchases.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="admin-subscriptions__note"><CreditCard size={15} /> Premium passes are one-time purchases and expire automatically; they do not renew.</p>
      </section>
    </div>
  );
}
