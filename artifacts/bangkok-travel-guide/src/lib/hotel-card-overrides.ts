import type { AdminHotelCardOverride, HotelCardOverrideData, PublicHotelCardOverride } from "@workspace/api-client-react";
import type { HotelVideoListing } from "../components/HotelVideoDirectory";
import type { HotelDirectoryListing } from "../data/hotel-directory";
import { formatSnapshotPrice } from "../data/hotel-rate-snapshot";

export type SavedHotelCardOverride = PublicHotelCardOverride | AdminHotelCardOverride;

export function makeHotelCardOverrideMap(
  items: SavedHotelCardOverride[] | undefined,
): Map<string, SavedHotelCardOverride> {
  return new Map((items ?? []).map((item) => [item.hotelId, item]));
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
  return {
    ...listing,
    name: overrideValue(overrides.name, listing.name),
    location: overrideValue(overrides.location, listing.location),
    imageUrl: overrideValue(overrides.imageUrl, listing.imageUrl),
    imageAlt: overrideValue(overrides.imageAlt, listing.imageAlt ?? ""),
    starClass: overrideValue(overrides.starClass, listing.starClass),
    transit: overrideValue(overrides.transit, listing.transit),
    description: overrideValue(overrides.description, listing.description ?? ""),
    bookingUrl: overrideValue(overrides.bookingUrl, listing.bookingUrl ?? ""),
    finalPriceAmount,
    ...(overrides.offerPriceInr == null ? {} : { finalPrice: String(overrides.offerPriceInr) }),
    perks: overrideValue(overrides.perks, listing.perks),
    promoLabels: overrideValue(overrides.promoLabels, listing.promoLabels),
  };
}
