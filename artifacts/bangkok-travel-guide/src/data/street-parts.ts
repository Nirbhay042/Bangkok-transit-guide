export const streetParts = [
  {
    id: 'old-town',
    label: 'Old Town & Chinatown',
    streetIds: [
      'khao-san', 'yaowarat', 'phahurat', 'phra-athit', 'soi-rambuttri',
      'ratchadamnoen-klang', 'soi-nana-chinatown', 'ong-ang', 'bamrung-mueang',
      'maharat', 'dinso', 'maha-chai', 'samsen', 'phraeng-phuthon', 'krung-kasem',
    ],
  },
  {
    id: 'sukhumvit',
    label: 'Sukhumvit & East',
    streetIds: [
      'sukhumvit', 'thong-lo', 'ekkamai', 'soi-cowboy', 'rca',
      'sukhumvit-soi-11', 'nana-plaza', 'asok-montri', 'sukhumvit-soi-38',
    ],
  },
  {
    id: 'silom-sathorn',
    label: 'Silom & Sathorn',
    streetIds: [
      'silom', 'silom-soi-4', 'sathorn', 'convent', 'soi-lalai-sap',
      'surawong', 'yen-akat', 'chan-road',
    ],
  },
  {
    id: 'central-siam',
    label: 'Siam & Central',
    streetIds: [
      'rama-i', 'banthat-thong', 'phloen-chit', 'ratchadamri',
      'lang-suan', 'ratchaprarop', 'rama-iv', 'phaya-thai',
    ],
  },
  {
    id: 'river-thonburi',
    label: 'River & Thonburi',
    streetIds: [
      'charoen-krung', 'song-wat', 'charoen-nakhon',
      'captain-bush-lane', 'charan-sanitwong', 'borommaratchachonnani',
    ],
  },
  {
    id: 'north-local',
    label: 'North & Local Bangkok',
    streetIds: [
      'phahonyothin', 'ari', 'pradiphat',
      'ratchadaphisek', 'pracharat-sai-1', 'pracha-songkhro',
    ],
  },
] as const;

export const streetPartById = Object.fromEntries(
  streetParts.flatMap((part) => part.streetIds.map((streetId) => [streetId, part.id])),
) as Record<string, string>;
