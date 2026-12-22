export type BasicDraftLocation = {
  id: string;
  name: string;
};

export type BasicDraftStop = {
  placeId: string;
  title: string;
  time: string;
  note: string;
  transitTip: string;
};

export type BasicDraftDay = {
  title: string;
  area: string;
  stops: BasicDraftStop[];
};

export function getBasicTransitTip() {
  return 'Transport details were not generated. Check a current Metro, bus, or boat route before travelling.';
}

export function createBasicTripDays(
  origin: BasicDraftLocation,
  destinations: BasicDraftLocation[],
  requestedDays: number,
): BasicDraftDay[] {
  const dayCount = Math.max(1, Math.floor(requestedDays));
  const days = Array.from({ length: dayCount }, (_, index) => ({
    title: `Day ${index + 1}`,
    area: 'Bangkok',
    stops: [] as BasicDraftStop[],
  }));

  days[0]!.stops.push({
    placeId: origin.id,
    title: origin.name,
    time: '',
    note: 'Your selected starting point. Add visit notes in the trip editor.',
    transitTip: 'This basic draft does not include generated transport details.',
  });

  destinations.forEach((destination, index) => {
    const dayIndex = index % dayCount;
    days[dayIndex]!.stops.push({
      placeId: destination.id,
      title: destination.name,
      time: '',
      note: 'Selected by you. Add a visit time and notes in the trip editor.',
      transitTip: getBasicTransitTip(),
    });
  });

  return days;
}
