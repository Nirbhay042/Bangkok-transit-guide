import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

test("the area-guide contract includes all eight requested Bangkok areas and source-aware detail fields", async () => {
  const [spec, guideDefaults, publicRoutes] = await Promise.all([
    readFile(new URL("../../../lib/api-spec/openapi.yaml", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/areaGuides.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/routes/areas.ts", import.meta.url), "utf8"),
  ]);
  for (const slug of ["siam", "sukhumvit", "silom", "asok", "chatuchak", "pratunam", "riverside", "thonglor"]) {
    assert.match(guideDefaults, new RegExp(`slug: "${slug}"`));
  }
  assert.match(spec, /\/areas\/\{slug\}/);
  assert.match(spec, /nearbyFetchedAt/);
  assert.match(spec, /verificationStatus/);
  assert.match(publicRoutes, /searchNearbyMapPlaces/);
  assert.match(publicRoutes, /router\.get\("\/areas", async/);
  assert.match(publicRoutes, /router\.get\("\/areas\/:slug", async/);
  assert.match(publicRoutes, /Cache-Control", "public, max-age=120/);
  assert.match(publicRoutes, /Cache-Control", "public, max-age=60/);
  assert.match(publicRoutes, /router\.get\("\/admin\/areas", requireAuth, requireAdmin/);
  assert.match(publicRoutes, /sameOrigin/);
  assert.match(publicRoutes, /verified guide needs a verification date and at least one source/);
  assert.match(publicRoutes, /siteContentVersionsTable/);
});

test("generic CMS endpoints reserve area-guide records for the dedicated editor", async () => {
  const source = await readFile(new URL("../src/routes/adminContent.ts", import.meta.url), "utf8");
  assert.match(source, /ne\(siteContentItemsTable\.category, "area-guide"\)/);
  assert.match(source, /Use the Area Guides workspace to manage neighborhood content\./);
  assert.match(source, /input\.category === "area-guide"/);
});
