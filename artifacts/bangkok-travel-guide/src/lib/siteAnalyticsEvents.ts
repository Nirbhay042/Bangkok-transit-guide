import type { AggregateAnalyticsEventInputFeatureKey } from "@workspace/api-client-react";

export const ANALYTICS_FEATURE_EVENT = "btg-analytics-feature-use";

export function trackAnalyticsFeature(featureKey: AggregateAnalyticsEventInputFeatureKey): void {
  window.dispatchEvent(new CustomEvent(ANALYTICS_FEATURE_EVENT, { detail: featureKey }));
}
