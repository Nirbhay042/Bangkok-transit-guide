const BANGKOK_AGODA_CITY_ID = '9395';

export function buildAgodaHotelSearchUrl(hotelName: string): string {
  const params = new URLSearchParams({
    city: BANGKOK_AGODA_CITY_ID,
    textToSearch: hotelName.trim(),
    adults: '2',
    rooms: '1',
  });
  return `https://www.agoda.com/search?${params.toString()}`;
}
