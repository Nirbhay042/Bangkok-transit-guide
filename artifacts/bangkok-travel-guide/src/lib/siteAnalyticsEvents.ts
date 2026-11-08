import type { AnalyticsEventInputFeatureKey } from "@workspace/api-client-react";

export const ANALYTICS_FEATURE_EVENT = "btg-analytics-feature-use";

export function trackAnalyticsFeature(featureKey: AnalyticsEventInputFeatureKey): void {
  window.dispatchEvent(new CustomEvent(ANALYTICS_FEATURE_EVENT, { detail: featureKey }));
}
