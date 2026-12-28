import { db, siteSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const PREMIUM_ACCESS_POLICY_KEY = "premium_access_policy";
const PREMIUM_ACCESS_ENABLED_BY_DEFAULT = true;

export async function arePremiumLimitsEnabled(): Promise<boolean> {
  const [row] = await db.select({ value: siteSettingsTable.value })
    .from(siteSettingsTable)
    .where(eq(siteSettingsTable.key, PREMIUM_ACCESS_POLICY_KEY))
    .limit(1);

  return typeof row?.value.enabled === "boolean"
    ? row.value.enabled
    : PREMIUM_ACCESS_ENABLED_BY_DEFAULT;
}
