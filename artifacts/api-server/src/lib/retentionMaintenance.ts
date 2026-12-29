// Small interface keeps the job independently testable without a live database.
type Client = {
  query: (text: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>;
  release: (error?: boolean) => void;
};
type Pool = { connect: () => Promise<Client> };
const LOCK_ID = 3649021;
const CHECKPOINT_KEY = "maintenance_retention";
const TABLES = [
  ["site_analytics_daily_aggregates", "day", 500],
  ["site_analytics_events", "created_at", 500],
  // Cascaded event deletion can add work, so use a smaller session batch.
  ["site_analytics_sessions", "started_at", 50],
  ["browser_telemetry_samples", "recorded_at", 500],
  ["metro_daily_usage", "usage_date", 500],
  ["metro_usage_requests", "usage_date", 500],
] as const;

/** Cross-instance lock and durable checkpoint; each delete commits a bounded batch. */
export async function runRetentionSweep(
  pool: Pool,
  analyticsCutoff: Date,
  metroCutoff: string,
  now = Date.now,
) {
  const client = await pool.connect();
  let locked = false;
  let broken = false;
  let deleted = 0;
  const deadline = now() + 30_000;
  try {
    const lock = await client.query("SELECT pg_try_advisory_lock($1) AS acquired", [LOCK_ID]);
    locked = lock.rows[0]?.acquired === true;
    if (!locked) return { ran: false, deleted, complete: false };
    await client.query("SET statement_timeout = '10s'");
    await client.query("SET lock_timeout = '1s'");
    const checkpoint = await client.query(
      "SELECT value FROM site_settings WHERE key = $1", [CHECKPOINT_KEY],
    );
    const value = checkpoint.rows[0]?.value as { nextRunAt?: number } | undefined;
    if (typeof value?.nextRunAt === "number" && value.nextRunAt > now()) {
      return { ran: false, deleted, complete: true, nextRunAt: value.nextRunAt };
    }
    for (const [table, column, batch] of TABLES) {
      for (;;) {
        if (now() >= deadline) return { ran: true, deleted, complete: false };
        // Identifiers come exclusively from the fixed allowlist above.
        const result = await client.query(
          `DELETE FROM ${table} WHERE ctid IN (
            SELECT ctid FROM ${table} WHERE ${column} < $1
            ORDER BY ${column} LIMIT ${batch}
          )`,
          [column === "usage_date" ? metroCutoff : analyticsCutoff],
        );
        deleted += result.rowCount ?? 0;
        if ((result.rowCount ?? 0) < batch) break;
      }
    }
    const nextRunAt = now() + 6 * 60 * 60_000;
    await client.query(
      `INSERT INTO site_settings (key, value, updated_by, updated_at)
       VALUES ($1, $2::jsonb, 'maintenance', now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [CHECKPOINT_KEY, JSON.stringify({ nextRunAt })],
    );
    return { ran: true, deleted, complete: true, nextRunAt };
  } finally {
    try {
      if (locked) {
        await client.query("SELECT pg_advisory_unlock($1)", [LOCK_ID]);
        await client.query("RESET statement_timeout");
        await client.query("RESET lock_timeout");
      }
    } catch {
      broken = true; // Never return a session holding a lock/settings to the pool.
    }
    client.release(broken);
  }
}
