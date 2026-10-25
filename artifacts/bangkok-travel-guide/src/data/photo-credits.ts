import { guideEntries } from './guide';
import { curatedPlacePhotos } from './place-photos';
import { getLicensedHotelPhotoCredits } from './hotel-directory';

export type PhotoCredit = {
  title: string;
  credit: string;
  sourceUrl?: string;
  licenseUrl?: string;
};

const homeFeatureCredits: PhotoCredit[] = [
  {
    title: 'Wat Arun',
    credit: 'Diego Delso · CC BY-SA 3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Templo_Wat_Arun,_Bangkok,_Tailandia,_2013-08-22,_DD_30.jpg',
  },
  {
    title: 'The Grand Palace',
    credit: 'Bjørn Erik Pedersen · CC BY-SA 4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:A_roof_of_a_building_at_the_Grand_Palace,_Bangkok,_sunrise,_2017.jpg',
  },
  {
    title: 'Wat Pho',
    credit: 'Diego Delso · CC BY-SA 3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Wat_Pho,_Bangkok,_Tailandia,_2013-08-22,_DD_05.jpg',
  },
  {
    title: 'Yaowarat Road',
    credit: 'Christophe95 · CC BY-SA 4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Yaowarat_Road_at_night.jpg',
  },
  {
    title: 'Chatuchak Weekend Market',
    credit: 'Mussi Katz · CC0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Colorful_covered_alley_lined_with_clothing_and_souvenir_stalls_at_Chatuchak_Weekend_Market,_Bangkok.jpg',
  },
];

const guidePhotoCredits = guideEntries.flatMap((entry): PhotoCredit[] => [
  ...(entry.imageCredit ? [{
    title: entry.name,
    credit: entry.imageCredit,
    ...(entry.imageSource ? { sourceUrl: entry.imageSource } : {}),
  }] : []),
  ...(entry.galleryImages ?? []).map((photo) => ({
    title: entry.name,
    credit: photo.credit,
    sourceUrl: photo.source,
  })),
]);

const curatedPhotoCredits = Object.entries(curatedPlacePhotos).map(([placeId, photo]) => ({
  title: placeId.replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()),
  credit: photo.imageCredit,
  sourceUrl: photo.imageSource,
}));

const iconCredits: PhotoCredit[] = [{
  title: 'User-location map icon',
  credit: 'Md Tanvirul Haque · Flaticon',
  sourceUrl: 'https://www.flaticon.com/free-icon/user-location_12536059',
}];

function uniqueCredits(credits: PhotoCredit[]) {
  const unique = new Map<string, PhotoCredit>();
  for (const credit of credits) {
    const key = credit.sourceUrl ?? `${credit.title}:${credit.credit}`;
    const creativeCommons = credit.credit.match(/CC BY(-SA)?\s*([\d.]+)/i);
    const licenseUrl = credit.licenseUrl
      ?? (creativeCommons
        ? `https://creativecommons.org/licenses/by${creativeCommons[1] ? '-sa' : ''}/${creativeCommons[2]}/`
        : /CC0/i.test(credit.credit)
          ? 'https://creativecommons.org/publicdomain/zero/1.0/'
          : undefined);
    if (!unique.has(key)) unique.set(key, { ...credit, ...(licenseUrl ? { licenseUrl } : {}) });
  }
  return [...unique.values()].sort((a, b) => a.title.localeCompare(b.title));
}

export const photoCredits = uniqueCredits([
  ...homeFeatureCredits,
  ...guidePhotoCredits,
  ...curatedPhotoCredits,
  ...getLicensedHotelPhotoCredits(),
  ...iconCredits,
]);
