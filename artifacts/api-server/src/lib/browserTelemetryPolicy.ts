export function normalizeBrowserReportDays(value: unknown): unknown {
  return typeof value === "string" && /^(7|30|90)$/.test(value) ? Number(value) : value;
}
