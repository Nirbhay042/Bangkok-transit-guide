export const streetParts = [
  {
    id: 'historical-cultural',
    label: 'Historical & Cultural Sites',
    streetIds: [
      'charoen-krung', 'song-wat', 'phahurat', 'ratchadamnoen-klang',
      'bamrung-mueang', 'maharat', 'dinso', 'samsen', 'phraeng-phuthon',
      'captain-bush-lane', 'krung-kasem',
    ],
  },
  {
    id: 'nightlife-entertainment',
    label: 'Nightlife & Entertainment',
    streetIds: [
      'khao-san', 'sukhumvit', 'silom', 'thong-lo', 'ekkamai', 'soi-cowboy',
      'soi-nana-chinatown', 'rca', 'sukhumvit-soi-11', 'silom-soi-4',
      'sathorn', 'nana-plaza',
    ],
  },
  {
    id: 'food-street-food',
    label: 'Food & Street Food',
    streetIds: [
      'yaowarat', 'banthat-thong', 'soi-rambuttri', 'pradiphat', 'convent',
      'surawong', 'maha-chai', 'pracha-songkhro', 'chan-road', 'sukhumvit-soi-38',
    ],
  },
  {
    id: 'shopping-markets',
    label: 'Shopping & Markets',
    streetIds: [
      'rama-i', 'phloen-chit', 'phahonyothin', 'ratchadaphisek',
      'soi-lalai-sap', 'ratchaprarop', 'ong-ang',
    ],
  },
  {
    id: 'cafes-neighborhoods',
    label: 'Cafés & Local Neighborhoods',
    streetIds: [
      'ari', 'phra-athit', 'pracharat-sai-1',
      'yen-akat', 'charan-sanitwong', 'borommaratchachonnani',
    ],
  },
  {
    id: 'landmarks-riverside',
    label: 'Landmarks & Riverside',
    streetIds: [
      'lang-suan', 'ratchadamri', 'charoen-nakhon',
      'rama-iv', 'asok-montri', 'phaya-thai',
    ],
  },
] as const;

export const streetPartById = Object.fromEntries(
  streetParts.flatMap((part) => part.streetIds.map((streetId) => [streetId, part.id])),
) as Record<string, string>;
