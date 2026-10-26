/**
 * User-supplied Bangkok rail network reference.
 * Stored for later Metro-page integration; it does not drive the UI yet.
 */
export const bangkokTransitReference = {
  source: {
    kind: "user-supplied",
    mapFile: "attached_assets/BangkokTransitMap-261019-web_1793040368162.pdf",
    mapTitle: "BKK_Msys_Metro_2026-10-19_Sq.indd",
    scope: "Bangkok routes only",
  },
  lines: [
    {
      operator: "BTS",
      name: "Sukhumvit Line",
      stations: 46,
      firstTrain: "05:15",
      lastTrain: "00:24",
    },
    {
      operator: "BTS",
      name: "Silom Line",
      stations: 14,
      firstTrain: "05:30",
      lastTrain: "00:18",
    },
    {
      operator: "ARL",
      name: "Airport Rail Link",
      stations: 8,
      firstTrain: "05:30",
      lastTrain: "00:00",
    },
    {
      operator: "MRT",
      name: "Purple Line",
      stations: 16,
      firstTrain: "05:30",
      lastTrain: "00:00",
    },
    {
      operator: "MRT",
      name: "Blue Line",
      stations: 39,
      firstTrain: "05:30",
      lastTrain: "00:00",
    },
    {
      operator: "BTS",
      name: "Gold Line",
      stations: 3,
      firstTrain: "06:00",
      lastTrain: "00:00",
    },
    {
      operator: "SRT",
      name: "Dark Red Line",
      suppliedLabel: "SRT SRT Dark Red Line",
      stations: 10,
      firstTrain: "05:00",
      lastTrain: "00:00",
    },
    {
      operator: "SRT",
      name: "Light Red Line",
      suppliedLabel: "SRT SRT Light Red Line",
      stations: 4,
      firstTrain: "05:00",
      lastTrain: "00:00",
    },
    {
      operator: "MRT",
      name: "Yellow Line",
      stations: 23,
      firstTrain: "06:00",
      lastTrain: "00:00",
    },
    {
      operator: "MRT",
      name: "Pink Line",
      stations: 30,
      firstTrain: "06:00",
      lastTrain: "00:00",
    },
  ],
} as const;
