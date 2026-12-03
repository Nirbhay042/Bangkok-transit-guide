export type StorageThresholds = {
  warningPercent: number;
  criticalPercent: number;
  blockPercent: number;
  fullPercent: number;
};

export type UploadProtectionInput = {
  monitorStatus: "healthy" | "failed" | "unconfigured" | "stale";
  sampledAt: Date | null;
  now: Date;
  monitorFrequencyMinutes: number;
  automaticProtectionEnabled: boolean;
  manualUploadsPaused: boolean;
  paidUsageApproved: boolean;
  currentBytes: number | null;
  allowanceGbMonth: number;
  thresholds: StorageThresholds;
};

export type UploadProtectionDecision = {
  uploadsBlocked: boolean;
  mode: "automatic" | "manual_pause" | "safe" | "paid_approved" | "monitoring_unavailable";
  reason: string | null;
};

export type StorageAlertMetric = "storage" | "class_a" | "class_b";

export function createStorageAlertDedupeKey(
  snapshotId: number,
  metric: StorageAlertMetric,
  thresholdPercent: number,
): string {
  return `r2:${snapshotId}:${metric}:${thresholdPercent}`;
}

export function getStorageAlertMessage(
  metric: StorageAlertMetric,
  thresholdPercent: number,
  blockPercent: number,
): { headline: string; recommendedAction: string } {
  if (metric !== "storage") {
    const label = metric === "class_a" ? "Class A" : "Class B";
    return {
      headline: `${label} operation usage reached ${thresholdPercent}% of its monthly free allowance.`,
      recommendedAction: "Review operation volume and application activity in Storage Management.",
    };
  }
  if (thresholdPercent === 80) {
    return {
      headline: "Storage usage has reached 80%. Please review your storage.",
      recommendedAction: "Review Storage Management and remove unused media if appropriate.",
    };
  }
  if (thresholdPercent === 90) {
    return {
      headline: "Storage usage has reached 90%. Only 10% free allowance remains.",
      recommendedAction: "Review storage and plan a safe cleanup before the allowance is exhausted.",
    };
  }
  if (thresholdPercent === 95) {
    return {
      headline: "Uploads have been automatically paused to prevent unexpected storage charges.",
      recommendedAction: "Review usage and resume only in safe mode or with explicit paid-use approval.",
    };
  }
  if (thresholdPercent === 100) {
    return {
      headline: "The free storage allowance has been exhausted. Uploads remain blocked until an administrator takes action.",
      recommendedAction: "Reduce storage or explicitly approve paid usage after reviewing the current metrics.",
    };
  }
  return {
    headline: thresholdPercent >= blockPercent
      ? `Storage usage reached ${thresholdPercent}%. New uploads are automatically paused.`
      : `Storage usage reached ${thresholdPercent}%.`,
    recommendedAction: thresholdPercent >= blockPercent
      ? "Review usage and resume only in safe mode or with explicit paid-use approval."
      : "Review Storage Management and consider removing unused media.",
  };
}

export function validateStorageThresholds(
  thresholds: StorageThresholds,
): boolean {
  return Number.isInteger(thresholds.warningPercent)
    && Number.isInteger(thresholds.criticalPercent)
    && Number.isInteger(thresholds.blockPercent)
    && Number.isInteger(thresholds.fullPercent)
    && thresholds.warningPercent >= 1
    && thresholds.warningPercent < thresholds.criticalPercent
    && thresholds.criticalPercent < thresholds.blockPercent
    && thresholds.blockPercent < thresholds.fullPercent
    && thresholds.fullPercent <= 100;
}

export function getUsagePhase(percent: number, thresholds: StorageThresholds): number {
  if (percent >= thresholds.fullPercent) return 4;
  if (percent >= thresholds.blockPercent) return 3;
  if (percent >= thresholds.criticalPercent) return 2;
  if (percent >= thresholds.warningPercent) return 1;
  return 0;
}

export function getCrossedThresholds(
  previousPhase: number,
  nextPhase: number,
  thresholds: StorageThresholds,
): number[] {
  if (nextPhase <= previousPhase) return [];
  const ordered = [
    thresholds.warningPercent,
    thresholds.criticalPercent,
    thresholds.blockPercent,
    thresholds.fullPercent,
  ];
  return ordered.slice(Math.max(0, previousPhase), Math.min(nextPhase, ordered.length));
}

export function getUploadProtectionDecision(
  input: UploadProtectionInput,
): UploadProtectionDecision {
  if (input.manualUploadsPaused) {
    return {
      uploadsBlocked: true,
      mode: "manual_pause",
      reason: "An administrator has paused new uploads.",
    };
  }

  const maxAgeMs = Math.max(input.monitorFrequencyMinutes * 2.5 * 60_000, 30 * 60_000);
  const ageMs = input.sampledAt ? input.now.getTime() - input.sampledAt.getTime() : Number.POSITIVE_INFINITY;
  if (
    input.monitorStatus !== "healthy"
    || ageMs < 0
    || ageMs > maxAgeMs
    || input.currentBytes === null
  ) {
    return {
      uploadsBlocked: true,
      mode: "monitoring_unavailable",
      reason: "Storage usage could not be verified recently, so uploads are paused for safety.",
    };
  }

  if (input.paidUsageApproved) {
    return {
      uploadsBlocked: false,
      mode: "paid_approved",
      reason: "An administrator has explicitly approved paid storage usage.",
    };
  }

  if (!input.automaticProtectionEnabled) {
    return { uploadsBlocked: false, mode: "safe", reason: null };
  }

  const allowanceBytes = input.allowanceGbMonth * 1_000_000_000;
  const projectedPercent = ((input.currentBytes / allowanceBytes) * 100);
  if (projectedPercent >= input.thresholds.blockPercent) {
    return {
      uploadsBlocked: true,
      mode: "automatic",
      reason: `Uploads are paused because measured storage is at ${projectedPercent.toFixed(1)}% of the configured allowance.`,
    };
  }

  return { uploadsBlocked: false, mode: "safe", reason: null };
}

export function canResumeSafely(input: {
  monitorStatus: UploadProtectionInput["monitorStatus"];
  sampledAt: Date | null;
  now: Date;
  monitorFrequencyMinutes: number;
  currentBytes: number | null;
  projectedGbMonthEstimate: number | null;
  allowanceGbMonth: number;
  automaticProtectionEnabled: boolean;
  blockPercent: number;
}): { allowed: boolean; reason: string | null } {
  const maxAgeMs = Math.max(input.monitorFrequencyMinutes * 2.5 * 60_000, 30 * 60_000);
  const ageMs = input.sampledAt ? input.now.getTime() - input.sampledAt.getTime() : Number.POSITIVE_INFINITY;
  if (
    input.monitorStatus !== "healthy"
    || ageMs < 0
    || ageMs > maxAgeMs
    || input.currentBytes === null
  ) {
    return {
      allowed: false,
      reason: "A recent successful storage check is required before safe resume.",
    };
  }

  const safeBytesLimit = input.allowanceGbMonth * 1_000_000_000
    * (input.automaticProtectionEnabled ? input.blockPercent / 100 : 1);
  if (input.currentBytes >= safeBytesLimit) {
    return {
      allowed: false,
      reason: input.automaticProtectionEnabled
        ? "Current storage is at or above the automatic pause threshold."
        : "Current storage is at or above the configured free allowance.",
    };
  }

  if (input.projectedGbMonthEstimate === null) {
    return {
      allowed: false,
      reason: "Observed GB-month usage is not available yet.",
    };
  }

  if (input.projectedGbMonthEstimate >= input.allowanceGbMonth) {
    return {
      allowed: false,
      reason: "Projected GB-month usage is at or above the configured free allowance.",
    };
  }

  return { allowed: true, reason: null };
}
