export const popularPlaceParts = [
  {
    id: 'temples-cultural',
    label: 'Temples & Cultural Sites',
    placeIds: [
      'grand-palace', 'wat-arun', 'wat-pho', 'wat-traimit', 'wat-saket', 'giant-swing',
    ],
  },
  {
    id: 'shopping-markets',
    label: 'Shopping Malls & Markets',
    placeIds: [
      'chatuchak', 'siam-paragon', 'mbk-center', 'centralworld', 'iconsiam',
      'jodd-fairs-night-market', 'pak-khlong-talat', 'sampeng-lane-market',
    ],
  },
  {
    id: 'modern-attractions-parks',
    label: 'Modern Attractions, Parks & Viewpoints',
    placeIds: [
      'lumphini', 'mahanakhon-skywalk', 'sea-life-bangkok-ocean-world',
      'madame-tussauds-bangkok', 'safari-world', 'dream-world',
      'national-museum-bangkok', 'jim-thompson-house',
    ],
  },
  {
    id: 'nightlife-entertainment',
    label: 'Nightlife & Entertainment Hubs',
    placeIds: [
      'khaosan-rambuttri', 'yaowarat-nightlife', 'thong-lo-ekkamai',
      'soi-cowboy-nana-plaza', 'royal-city-avenue',
    ],
  },
] as const;

export const popularPlacePartById = Object.fromEntries(
  popularPlaceParts.flatMap((part) => part.placeIds.map((placeId) => [placeId, part.id])),
) as Record<string, string>;
