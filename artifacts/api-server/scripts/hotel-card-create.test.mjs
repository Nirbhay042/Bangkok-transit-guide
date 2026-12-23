import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { CreateAdminHotelCardBody } from "../../../lib/api-zod/src/generated/api.ts";

const completeCard = {
  overrides: {
    name: "Test Hotel",
    location: "Sukhumvit",
    imageUrl: "/api/content-media/test-image",
    imageAlt: "Hotel exterior",
    imageCredit: "Photo owner · CC BY 4.0",
    imageSource: "https://example.com/photo",
    imageLicense: "CC BY 4.0",
    imageLicenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    description: "A short hotel description.",
    starClass: "4-star hotel",
    stars: "8.5 / 10",
    propertyType: "Hotel",
    transit: "Near BTS Asok",
    nearby: ["Terminal 21"],
    nightlyPrice: "THB 3,500",
    snapshotPriceAmount: 3500,
    snapshotCurrency: "THB",
    offerPriceInr: 8200,
    originalPriceAmount: 10000,
    originalPrice: "₹10,000",
    discountPercent: "18% off",
    tripSavingsAmount: 1000,
    tripSavings: "₹1,000 savings",
    couponAppliedAmount: 800,
    couponApplied: "Coupon applied",
    perks: ["Breakfast"],
    promoLabels: ["Limited offer"],
    bookingActivity: "Popular with travelers",
    soldOutText: "Limited rooms",
    bookingUrl: "https://www.agoda.com/",
    website: "https://example.com/",
  },
};

test("hotel card creation contract accepts the full optional card data", () => {
  assert.equal(CreateAdminHotelCardBody.safeParse(completeCard).success, true);
  assert.equal(CreateAdminHotelCardBody.safeParse({
    overrides: { ...completeCard.overrides, offerPriceInr: -1 },
  }).success, false);
  assert.equal(CreateAdminHotelCardBody.safeParse({
    overrides: { ...completeCard.overrides, nearby: Array(21).fill("Place") },
  }).success, false);
});

test("creating hotel cards stays admin-only and checks the finished uploaded photo", async () => {
  const route = await readFile(new URL("../src/routes/hotelCardOverrides.ts", import.meta.url), "utf8");
  assert.match(route, /router\.post\(\s*"\/admin\/hotel-card-overrides",\s*requireAuth,\s*requireAdmin,\s*requireSameOrigin/);
  assert.match(route, /siteMediaAssetsTable\.mediaUrl,\s*input\.imageUrl/);
  assert.match(route, /siteMediaAssetsTable\.status,\s*"ready"/);
  assert.match(route, /`custom-hotel-\$\{randomUUID\(\)\}`/);
  assert.match(route, /"hotel\.card\.create"/);
});

test("the create control is only rendered for admins and new entries use the public guide", async () => {
  const page = await readFile(new URL("../../bangkok-travel-guide/src/pages/GuideCategoryPage.tsx", import.meta.url), "utf8");
  const detail = await readFile(new URL("../../bangkok-travel-guide/src/pages/HotelDetailsPage.tsx", import.meta.url), "utf8");
  assert.match(page, /canManageHotels && <button[\s\S]*?data-testid="button-create-hotel-card"/);
  assert.match(page, /makeCustomHotelVideoListing/);
  assert.match(detail, /makeCustomHotelVideoListing/);
});
