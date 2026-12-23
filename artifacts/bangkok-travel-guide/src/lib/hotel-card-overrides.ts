import type { AdminHotelCardOverride, HotelCardOverrideData, PublicHotelCardOverride } from "@workspace/api-client-react";
import type { HotelVideoListing } from "../components/HotelVideoDirectory";
import type { HotelDirectoryListing } from "../data/hotel-directory";
import { formatSnapshotPrice } from "../data/hotel-rate-snapshot";

export type SavedHotelCardOverride = PublicHotelCardOverride | AdminHotelCardOverride;

export function isCustomHotelCardId(hotelId: string) {
  return hotelId.startsWith("custom-hotel-");
}

export function makeHotelCardOverrideMap(
  items: SavedHotelCardOverride[] | undefined,
): Map<string, SavedHotelCardOverride> {
  return new Map((items ?? []).map((item) => [item.hotelId, item]));
}

export function makeCustomHotelDirectoryListing(
  hotelId: string,
  overrides: HotelCardOverrideData,
): HotelDirectoryListing | null {
  if (!isCustomHotelCardId(hotelId) || !overrides.name?.trim() || !overrides.imageUrl?.trim()) return null;
  const location = overrides.address?.trim() || overrides.location?.trim() || "Bangkok";
  return {
    id: hotelId,
    name: overrides.name.trim(),
    location: overrides.location?.trim() || location,
    address: location,
    about: overrides.description?.trim() ?? "",
    nightlyPrice: overrides.nightlyPrice?.trim() || "Not listed",
    singleBed: "Not listed",
    doubleBed: "Not listed",
    imageUrl: overrides.imageUrl,
    ...(overrides.imageAlt?.trim() ? { imageAlt: overrides.imageAlt.trim() } : {}),
    ...(overrides.imageCredit?.trim() ? { imageCredit: overrides.imageCredit.trim() } : {}),
    ...(overrides.imageSource?.trim() ? { imageSource: overrides.imageSource.trim() } : {}),
    ...(overrides.imageLicense?.trim() ? { imageLicense: overrides.imageLicense.trim() } : {}),
    ...(overrides.imageLicenseUrl?.trim() ? { imageLicenseUrl: overrides.imageLicenseUrl.trim() } : {}),
    ...(overrides.website?.trim() ? { website: overrides.website.trim() } : {}),
    ...(overrides.bookingUrl?.trim() ? { bookingUrl: overrides.bookingUrl.trim() } : {}),
    sourceName: "Hotel listing",
    ...(overrides.propertyType?.trim() ? { propertyType: overrides.propertyType.trim() } : {}),
    ...(overrides.stars?.trim() ? { stars: overrides.stars.trim() } : {}),
  };
}

export function makeCustomHotelVideoListing(
  hotelId: string,
  overrides: HotelCardOverrideData,
): HotelVideoListing | null {
  if (!isCustomHotelCardId(hotelId) || !overrides.name?.trim() || !overrides.imageUrl?.trim()) return null;
  const finalPriceAmount = overrides.offerPriceInr ?? null;
  const originalPriceAmount = overrides.originalPriceAmount ?? null;
  const tripSavingsAmount = overrides.tripSavingsAmount ?? null;
  const couponAppliedAmount = overrides.couponAppliedAmount ?? null;
  return {
    id: hotelId,
    directoryId: hotelId,
    name: overrides.name.trim(),
    imageUrl: overrides.imageUrl,
    imageAlt: overrides.imageAlt ?? "",
    imageCredit: overrides.imageCredit ?? "",
    imageSource: overrides.imageSource ?? "",
    imageLicense: overrides.imageLicense ?? "",
    imageLicenseUrl: overrides.imageLicenseUrl ?? "",
    starClass: overrides.starClass ?? overrides.stars ?? "",
    areaName: overrides.location?.trim() || "Bangkok",
    location: overrides.location?.trim() || "Bangkok",
    transit: overrides.transit ?? "",
    description: overrides.description ?? "",
    bookingUrl: overrides.bookingUrl ?? "",
    nearby: overrides.nearby ?? [],
    finalPriceAmount,
    originalPriceAmount,
    tripSavingsAmount,
    couponAppliedAmount,
    finalPrice: finalPriceAmount == null ? "" : String(finalPriceAmount),
    originalPrice: overrides.originalPrice ?? (originalPriceAmount == null ? "" : String(originalPriceAmount)),
    discountPercent: overrides.discountPercent ?? "",
    tripSavings: overrides.tripSavings ?? (tripSavingsAmount == null ? "" : String(tripSavingsAmount)),
    couponApplied: overrides.couponApplied ?? (couponAppliedAmount == null ? "" : String(couponAppliedAmount)),
    perks: overrides.perks ?? [],
    promoLabels: overrides.promoLabels ?? [],
    soldOutText: overrides.soldOutText ?? "",
    bookingActivity: overrides.bookingActivity ?? "",
  };
}

function overrideValue<T>(value: T | null | undefined, fallback: T): T {
  return value == null ? fallback : value;
}

export function applyHotelDirectoryOverride(
  listing: HotelDirectoryListing,
  overrides?: HotelCardOverrideData,
): HotelDirectoryListing {
  if (!overrides) return listing;
  const name = overrideValue(overrides.name, listing.name);
  const location = overrideValue(overrides.location, listing.location);
  const address = overrideValue(overrides.address, listing.address ?? "");
  const about = overrideValue(overrides.description, listing.about);
  const imageUrl = overrideValue(overrides.imageUrl, listing.imageUrl ?? "");
  const imageAlt = overrideValue(overrides.imageAlt, listing.imageAlt ?? "");
  const imageCredit = overrideValue(overrides.imageCredit, listing.imageCredit ?? "");
  const imageSource = overrideValue(overrides.imageSource, listing.imageSource ?? "");
  const imageLicense = overrideValue(overrides.imageLicense, listing.imageLicense ?? "");
  const imageLicenseUrl = overrideValue(overrides.imageLicenseUrl, listing.imageLicenseUrl ?? "");
  const transit = overrideValue(overrides.transit, listing.rateSnapshot?.transit ?? "");
  const snapshotCurrency = overrideValue(overrides.snapshotCurrency, listing.rateSnapshot?.currency ?? "");
  const snapshotCurrentPrice = overrides.snapshotPriceAmount == null
    ? listing.rateSnapshot?.currentPrice
    : String(overrides.snapshotPriceAmount);
  const rateSnapshot = listing.rateSnapshot ? {
    ...listing.rateSnapshot,
    transit,
    currency: snapshotCurrency,
    ...(snapshotCurrentPrice === undefined ? {} : { currentPrice: snapshotCurrentPrice }),
  } : undefined;
  const snapshotNightlyPrice = rateSnapshot
    ? formatSnapshotPrice(rateSnapshot.currentPrice, rateSnapshot.currency)
    : listing.nightlyPrice;
  const nightlyPrice = overrideValue(overrides.nightlyPrice, snapshotNightlyPrice || listing.nightlyPrice);
  const stars = overrideValue(overrides.stars, listing.stars ?? "");
  const propertyType = overrideValue(overrides.propertyType, listing.propertyType ?? "");
  const website = overrideValue(overrides.website, listing.website ?? "");
  const bookingUrl = overrideValue(overrides.bookingUrl, listing.bookingUrl ?? "");

  return {
    ...listing,
    name,
    location,
    ...(address ? { address } : { address: undefined }),
    about,
    ...(imageUrl ? { imageUrl } : { imageUrl: undefined }),
    ...(imageAlt ? { imageAlt } : { imageAlt: undefined }),
    ...(imageCredit ? { imageCredit } : { imageCredit: undefined }),
    ...(imageSource ? { imageSource } : { imageSource: undefined }),
    ...(imageLicense ? { imageLicense } : { imageLicense: undefined }),
    ...(imageLicenseUrl ? { imageLicenseUrl } : { imageLicenseUrl: undefined }),
    nightlyPrice,
    ...(stars ? { stars } : { stars: undefined }),
    ...(propertyType ? { propertyType } : { propertyType: undefined }),
    ...(website ? { website } : { website: undefined }),
    ...(bookingUrl ? { bookingUrl } : { bookingUrl: undefined }),
    ...(rateSnapshot ? { rateSnapshot } : {}),
    ...(listing.guideEntry ? {
      guideEntry: {
        ...listing.guideEntry,
        name,
        location: address || location,
        detail: about,
        nightlyPrice,
        ...(website ? { link: website } : { link: undefined }),
      },
    } : {}),
  };
}

export function applyHotelVideoOverride(
  listing: HotelVideoListing,
  overrides?: HotelCardOverrideData,
): HotelVideoListing {
  if (!overrides) return listing;
  const finalPriceAmount = overrides.offerPriceInr == null
    ? listing.finalPriceAmount
    : overrides.offerPriceInr;
  const originalPriceAmount = overrides.originalPriceAmount == null
    ? listing.originalPriceAmount
    : overrides.originalPriceAmount;
  const tripSavingsAmount = overrides.tripSavingsAmount == null
    ? listing.tripSavingsAmount
    : overrides.tripSavingsAmount;
  const couponAppliedAmount = overrides.couponAppliedAmount == null
    ? listing.couponAppliedAmount
    : overrides.couponAppliedAmount;
  return {
    ...listing,
    name: overrideValue(overrides.name, listing.name),
    location: overrideValue(overrides.location, listing.location),
    imageUrl: overrideValue(overrides.imageUrl, listing.imageUrl),
    imageAlt: overrideValue(overrides.imageAlt, listing.imageAlt ?? ""),
    imageCredit: overrideValue(overrides.imageCredit, listing.imageCredit ?? ""),
    imageSource: overrideValue(overrides.imageSource, listing.imageSource ?? ""),
    imageLicense: overrideValue(overrides.imageLicense, listing.imageLicense ?? ""),
    imageLicenseUrl: overrideValue(overrides.imageLicenseUrl, listing.imageLicenseUrl ?? ""),
    starClass: overrideValue(overrides.starClass, listing.starClass),
    transit: overrideValue(overrides.transit, listing.transit),
    description: overrideValue(overrides.description, listing.description ?? ""),
    bookingUrl: overrideValue(overrides.bookingUrl, listing.bookingUrl ?? ""),
    finalPriceAmount,
    ...(overrides.offerPriceInr == null ? {} : { finalPrice: String(overrides.offerPriceInr) }),
    originalPriceAmount,
    tripSavingsAmount,
    couponAppliedAmount,
    originalPrice: overrideValue(overrides.originalPrice, listing.originalPrice),
    discountPercent: overrideValue(overrides.discountPercent, listing.discountPercent),
    tripSavings: overrideValue(overrides.tripSavings, listing.tripSavings),
    couponApplied: overrideValue(overrides.couponApplied, listing.couponApplied),
    nearby: overrideValue(overrides.nearby, listing.nearby),
    perks: overrideValue(overrides.perks, listing.perks),
    promoLabels: overrideValue(overrides.promoLabels, listing.promoLabels),
    soldOutText: overrideValue(overrides.soldOutText, listing.soldOutText),
    bookingActivity: overrideValue(overrides.bookingActivity, listing.bookingActivity),
  };
}
