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

function formatAgodaDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildAgodaHotelDetailsUrl(hotelName: string, today = new Date()): string {
  const normalizedName = normalizeHotelName(hotelName);
  const slug = HOTEL_SLUG_OVERRIDES.get(normalizedName) ?? slugifyHotelName(hotelName);
  const checkIn = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const checkOut = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2);
  const params = new URLSearchParams({
    checkIn: formatAgodaDate(checkIn),
    checkOut: formatAgodaDate(checkOut),
    los: '1',
    rooms: '1',
    adults: '2',
    children: '0',
  });
  return `https://www.agoda.com/${slug}/hotel/bangkok-th.html?${params.toString()}`;
}
