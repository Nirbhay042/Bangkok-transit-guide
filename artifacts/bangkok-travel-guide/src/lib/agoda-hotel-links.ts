const HOTEL_SLUG_OVERRIDES = new Map([
  ['palettethetravellershotel', 'the-travellers-hotel_4'],
  ['palettethetravellershotelbangkok', 'the-travellers-hotel_4'],
]);

function normalizeHotelName(value: string) {
  return value.normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function slugifyHotelName(value: string) {
  return value.normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function buildAgodaHotelDetailsUrl(hotelName: string): string {
  const normalizedName = normalizeHotelName(hotelName);
  const slug = HOTEL_SLUG_OVERRIDES.get(normalizedName) ?? slugifyHotelName(hotelName);
  return `https://www.agoda.com/${slug}/hotel/bangkok-th.html`;
}
