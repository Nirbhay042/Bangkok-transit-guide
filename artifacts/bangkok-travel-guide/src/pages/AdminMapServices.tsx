import { AlertTriangle, CheckCircle2, CircleHelp, ExternalLink, RefreshCw, XCircle } from "lucide-react";
import {
  getGetAdminMapProviderReadinessQueryKey,
  useGetAdminMapProviderReadiness,
} from "@workspace/api-client-react";
import { ErrorPanel, LoadingPanel } from "../components/AppShell";
import { adminErrorMessage } from "../lib/adminErrorMessage";
import "./AdminMapServices.css";

function statusCopy(status: "configured" | "public-default" | "not-configured") {
  if (status === "configured") return { label: "Endpoint configured", Icon: CheckCircle2, className: "is-configured" };
  if (status === "public-default") return { label: "Shared public service", Icon: AlertTriangle, className: "is-public" };
  return { label: "Missing / invalid", Icon: XCircle, className: "is-missing" };
}

export default function AdminMapServices() {
  const readiness = useGetAdminMapProviderReadiness({
    query: { queryKey: getGetAdminMapProviderReadinessQueryKey(), retry: false },
    request: { credentials: "include" },
  });

  if (readiness.isLoading) {
    return <section className="admin-section" aria-label="Map service configuration"><LoadingPanel label="Checking map-service configuration" /></section>;
  }
  if (readiness.isError || !readiness.data) {
    return <section className="admin-section" aria-label="Map service configuration">
      <ErrorPanel message={adminErrorMessage(readiness.error, "Map-service configuration could not be loaded.")} retry={() => void readiness.refetch()} />
    </section>;
  }

  const { data } = readiness;
  return (
    <section className="admin-section admin-map-services" aria-label="Map service configuration" data-testid="admin-map-services">
      <header className="admin-map-services__header">
        <div>
          <span className="mini-label">MAP INFRASTRUCTURE</span>
          <h2>Map services</h2>
          <p>See which external service endpoints are configured for search, nearby places, driving, walking, and transit.</p>
        </div>
        <button type="button" className="admin-action" onClick={() => void readiness.refetch()} disabled={readiness.isFetching} data-testid="button-refresh-map-services">
          <RefreshCw size={14} className={readiness.isFetching ? "is-spinning" : ""} />
          {readiness.isFetching ? "Refreshing…" : "Refresh"}
        </button>
      </header>

      <div className={`admin-map-services__summary ${data.readyForProduction ? "is-ready" : "is-blocked"}`} role="status" data-testid="map-production-readiness">
        {data.readyForProduction ? <CheckCircle2 size={19} /> : <CircleHelp size={19} />}
        <div>
          <strong>{data.readyForProduction ? "All required endpoints are configured" : "Production map setup is incomplete"}</strong>
          <span>This checks configuration only, not whether a service is reachable or returns accurate routes.</span>
        </div>
        <time dateTime={data.checkedAt}>Checked {new Date(data.checkedAt).toLocaleString()}</time>
      </div>

      <div className="admin-map-services__grid">
        {data.services.map((service) => {
          const status = statusCopy(service.status);
          const StatusIcon = status.Icon;
          return (
            <article key={service.id} className="admin-map-services__card" data-testid={`map-service-${service.id}`}>
              <div className="admin-map-services__card-heading">
                <h3>{service.name}</h3>
                <span className={`admin-map-services__status ${status.className}`}>
                  <StatusIcon size={14} />{status.label}
                </span>
              </div>
              <p>{service.detail}</p>
              {!service.productionReady && <small>For production, configure this provider endpoint in the deployment environment.</small>}
            </article>
          );
        })}
      </div>

      <aside className="admin-map-services__feed">
        <div>
          <span className="mini-label">TRANSIT DATA</span>
          <h3>Official OTP Namtang GTFS source</h3>
          <p>{data.transitFeedNotice}</p>
          <p className="admin-map-services__feed-caution">The full feed has validation issues; the rail subset must be revalidated when imported into the selected MOTIS version, including its station transfers and service dates. This app does not activate transit from a feed URL alone.</p>
        </div>
        <a href="https://namtang-api.otp.go.th/opendata" target="_blank" rel="noreferrer">
          View CC-BY source <ExternalLink size={14} />
        </a>
      </aside>
    </section>
  );
}
