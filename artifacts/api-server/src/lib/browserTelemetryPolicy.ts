const reliabilityNames = new Set(["JS_ERROR", "REJECTION", "IMAGE_ERROR"]);

export function normalizeBrowserReportDays(value: unknown): unknown {
  return typeof value === "string" && /^(7|30|90)$/.test(value) ? Number(value) : value;
}

export function validBrowserMetricValues(metrics: { name: string; value: number }[]): boolean {
  return new Set(metrics.map((metric) => metric.name)).size === metrics.length
    && metrics.every((metric) => (
      Number.isFinite(metric.value)
      && metric.value >= 0
      && (metric.name === "CLS" ? metric.value <= 10
        : reliabilityNames.has(metric.name) ? metric.value === 1
          : metric.value <= 600_000)
    ));
}
