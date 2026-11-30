import {
  UpsertAdminBangkokAreaGuideBody,
  type AdminAreaGuide,
  type AreaGuideInput,
} from "@workspace/api-zod";
import type { SiteContentItem } from "@workspace/db";

const BUILT_IN_UPDATED_AT = new Date("2026-11-30T00:00:00.000Z");
const OSM_COPYRIGHT_URL = "https://www.openstreetmap.org/copyright";

export const AREA_GUIDE_CATEGORY = "area-guide";
export const AREA_GUIDE_CONTENT_PREFIX = "area-guide-";

export const builtInAreaGuides: AdminAreaGuide[] = [
  {
    slug: "siam",
    name: "Siam",
    summary: "A central Pathum Wan district around Siam Square, major shopping centres and the Siam rail interchange.",
    description: "Siam is a central shopping and cultural district in Pathum Wan. Use the guide to compare nearby mapped places; exact entrances, opening hours and access conditions can change.",
    latitude: 13.7456249,
    longitude: 100.5342129,
    radiusMeters: 1_800,
    transportTips: ["BTS Siam is the main rail landmark for this area.", "Check the exact destination entrance before choosing a walking route."],
    featuredPlaceIds: [],
    sources: [
      { name: "OpenStreetMap location search via Photon", url: OSM_COPYRIGHT_URL, checkedAt: null },
      { name: "Bangkok Transit Guide editorial overview", url: null, checkedAt: null },
    ],
    verificationStatus: "partially-verified",
    verifiedAt: null,
    updatedAt: BUILT_IN_UPDATED_AT,
    translations: {},
    published: true,
    isBuiltIn: true,
  },
  {
    slug: "sukhumvit",
    name: "Sukhumvit",
    summary: "A long central corridor of hotels, shopping, dining and residential neighbourhoods.",
    description: "Sukhumvit covers a long stretch of central Bangkok rather than one compact district. This guide uses Phrom Phong as its search centre; check the selected place and nearest station for the part of Sukhumvit you plan to visit.",
    latitude: 13.7304102,
    longitude: 100.5697659,
    radiusMeters: 2_000,
    transportTips: ["Phrom Phong is the reference point for nearby results on this guide.", "Sukhumvit spans multiple stations; choose a stop based on the exact address."],
    featuredPlaceIds: [],
    sources: [
      { name: "OpenStreetMap location search via Photon", url: OSM_COPYRIGHT_URL, checkedAt: null },
      { name: "Bangkok Transit Guide editorial overview", url: null, checkedAt: null },
    ],
    verificationStatus: "partially-verified",
    verifiedAt: null,
    updatedAt: BUILT_IN_UPDATED_AT,
    translations: {},
    published: true,
    isBuiltIn: true,
  },
  {
    slug: "silom",
    name: "Silom",
    summary: "A central business, dining and nightlife area in Bang Rak.",
    description: "Silom is a busy central Bangkok district with offices, restaurants, hotels and evening venues. Nearby place results are drawn from OpenStreetMap and may not include every business or current opening detail.",
    latitude: 13.727,
    longitude: 100.526,
    radiusMeters: 1_800,
    transportTips: ["Sala Daeng and Si Lom are useful rail landmarks for the district.", "Allow extra time for road travel during busy periods; no live traffic estimate is provided here."],
    featuredPlaceIds: [],
    sources: [
      { name: "Existing Bangkok Transit Guide mapped area anchor", url: null, checkedAt: null },
      { name: "Bangkok Transit Guide editorial overview", url: null, checkedAt: null },
    ],
    verificationStatus: "unverified",
    verifiedAt: null,
    updatedAt: BUILT_IN_UPDATED_AT,
    translations: {},
    published: true,
    isBuiltIn: true,
  },
  {
    slug: "asok",
    name: "Asok",
    summary: "A central interchange district around BTS Asok and MRT Sukhumvit.",
    description: "Asok is a transport and commercial hub along Sukhumvit Road. The station names are geographic references, not a promise of current train schedules, service status or step-free access.",
    latitude: 13.7371261,
    longitude: 100.5602488,
    radiusMeters: 1_800,
    transportTips: ["BTS Asok and MRT Sukhumvit are the principal interchange landmarks.", "Check current operator information for service times, fares and accessibility."],
    featuredPlaceIds: [],
    sources: [
      { name: "OpenStreetMap location search via Photon", url: OSM_COPYRIGHT_URL, checkedAt: null },
      { name: "Bangkok Transit Guide editorial overview", url: null, checkedAt: null },
    ],
    verificationStatus: "partially-verified",
    verifiedAt: null,
    updatedAt: BUILT_IN_UPDATED_AT,
    translations: {},
    published: true,
    isBuiltIn: true,
  },
  {
    slug: "chatuchak",
    name: "Chatuchak",
    summary: "A northern Bangkok area known for its parks, market district and rail connections.",
    description: "Chatuchak includes large public green spaces and a popular market district. The nearby list is limited to mapped OpenStreetMap records; market hours and event schedules are not inferred.",
    latitude: 13.808487,
    longitude: 100.5560011,
    radiusMeters: 2_200,
    transportTips: ["Mo Chit BTS and Chatuchak Park MRT are nearby rail landmarks.", "Confirm market opening days and current rail service before travelling."],
    featuredPlaceIds: [],
    sources: [
      { name: "OpenStreetMap location search via Photon", url: OSM_COPYRIGHT_URL, checkedAt: null },
      { name: "Bangkok Transit Guide editorial overview", url: null, checkedAt: null },
    ],
    verificationStatus: "partially-verified",
    verifiedAt: null,
    updatedAt: BUILT_IN_UPDATED_AT,
    translations: {},
    published: true,
    isBuiltIn: true,
  },
  {
    slug: "pratunam",
    name: "Pratunam",
    summary: "A busy central shopping district with wholesale and retail markets.",
    description: "Pratunam is a central shopping area in Ratchathewi. Nearby place results show mapped locations only; they do not confirm current stock, prices, opening hours or business status.",
    latitude: 13.7522704,
    longitude: 100.5405377,
    radiusMeters: 1_700,
    transportTips: ["Ratchaprarop Airport Rail Link and nearby central rail stations are useful landmarks.", "Check the precise shop address and walking access before setting off."],
    featuredPlaceIds: [],
    sources: [
      { name: "OpenStreetMap location search via Photon", url: OSM_COPYRIGHT_URL, checkedAt: null },
      { name: "Bangkok Transit Guide editorial overview", url: null, checkedAt: null },
    ],
    verificationStatus: "partially-verified",
    verifiedAt: null,
    updatedAt: BUILT_IN_UPDATED_AT,
    translations: {},
    published: true,
    isBuiltIn: true,
  },
  {
    slug: "riverside",
    name: "Riverside",
    summary: "A broad Chao Phraya riverfront area with landmarks and places on both banks.",
    description: "Bangkok's riverside is spread across both sides of the Chao Phraya and is not one walkable neighbourhood. This guide uses the existing ICONSIAM map point as a reference centre; confirm which bank and pier your destination uses.",
    latitude: 13.7268227,
    longitude: 100.510294,
    radiusMeters: 2_200,
    transportTips: ["This guide is centred near ICONSIAM; other riverside districts can be far away.", "Check the exact pier, bank and boat service before planning a river crossing."],
    featuredPlaceIds: [],
    sources: [
      { name: "Existing Bangkok Transit Guide ICONSIAM map point", url: null, checkedAt: null },
      { name: "Bangkok Transit Guide editorial overview", url: null, checkedAt: null },
    ],
    verificationStatus: "unverified",
    verifiedAt: null,
    updatedAt: BUILT_IN_UPDATED_AT,
    translations: {},
    published: true,
    isBuiltIn: true,
  },
  {
    slug: "thonglor",
    name: "Thong Lo",
    summary: "A Sukhumvit neighbourhood known for dining, cafés and evening venues.",
    description: "Thong Lo centres on Sukhumvit Soi 55, with residential streets and dining options around the corridor. Nearby businesses and access details can change, so use the mapped place records as leads rather than confirmed listings.",
    latitude: 13.7242017,
    longitude: 100.5785682,
    radiusMeters: 1_800,
    transportTips: ["BTS Thong Lo is the main rail landmark.", "The soi network is extensive; confirm the destination address before walking or booking a ride."],
    featuredPlaceIds: [],
    sources: [
      { name: "OpenStreetMap location search via Photon", url: OSM_COPYRIGHT_URL, checkedAt: null },
      { name: "Bangkok Transit Guide editorial overview", url: null, checkedAt: null },
    ],
    verificationStatus: "partially-verified",
    verifiedAt: null,
    updatedAt: BUILT_IN_UPDATED_AT,
    translations: {},
    published: true,
    isBuiltIn: true,
  },
];

export function cmsSlugForArea(slug: string): string {
  return `${AREA_GUIDE_CONTENT_PREFIX}${slug}`;
}

export function parseStoredAreaGuide(item: SiteContentItem): AdminAreaGuide {
  if (item.contentType !== "page" || item.category !== AREA_GUIDE_CATEGORY || !item.slug.startsWith(AREA_GUIDE_CONTENT_PREFIX)) {
    throw new Error("Stored area guide metadata is invalid.");
  }
  const slug = item.slug.slice(AREA_GUIDE_CONTENT_PREFIX.length);
  const parsedBody = JSON.parse(item.body) as unknown;
  const parsed = UpsertAdminBangkokAreaGuideBody.safeParse(parsedBody);
  if (!parsed.success) throw new Error("Stored area guide content is invalid.");
  const input: AreaGuideInput = parsed.data;
  return {
    slug,
    name: input.name,
    summary: input.summary,
    description: input.description,
    latitude: input.latitude,
    longitude: input.longitude,
    radiusMeters: input.radiusMeters,
    transportTips: input.transportTips,
    featuredPlaceIds: input.featuredPlaceIds,
    sources: input.sources,
    verificationStatus: input.verificationStatus,
    verifiedAt: input.verifiedAt,
    updatedAt: item.updatedAt,
    translations: input.translations,
    published: input.published,
    isBuiltIn: builtInAreaGuides.some((area) => area.slug === slug),
  };
}
