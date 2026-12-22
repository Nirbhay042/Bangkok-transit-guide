export type MetroItineraryLeg = {
  lineName: string;
  stops: Array<{ name: string }>;
};

function normalizeItineraryValue(value: string) {
  return value
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

export function isSameMetroItinerary(
  expected: MetroItineraryLeg[],
  mapped: MetroItineraryLeg[],
): boolean {
  if (expected.length !== mapped.length) return false;

  return expected.every((leg, index) => {
    const mappedLeg = mapped[index];
    if (!mappedLeg || normalizeItineraryValue(leg.lineName) !== normalizeItineraryValue(mappedLeg.lineName)) {
      return false;
    }
    if (leg.stops.length !== mappedLeg.stops.length) return false;
    return leg.stops.every((stop, stopIndex) => (
      normalizeItineraryValue(stop.name)
      === normalizeItineraryValue(mappedLeg.stops[stopIndex]?.name ?? '')
    ));
  });
}
