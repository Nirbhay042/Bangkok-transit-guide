/**
 * User-supplied BTS SkyTrain service information preserved for later timetable
 * integration. Keep the source intervals as printed; do not infer the meanings
 * of the * and ** markers without the accompanying official footnote.
 */
export const btsSkytrainServiceSource = {
  sourceTitle: 'BTS SkyTrain Service Information',
  sourceDate: null,
  serviceIntervalUnit: 'minutes and seconds, as printed in the source',
  lines: [
    {
      id: 'bts-sukhumvit',
      name: 'BTS Sukhumvit Line',
      stationScheduleImages: [
        'attached_assets/Screenshot_2026-10-27_145308_1793093216182.png',
        'attached_assets/Screenshot_2026-10-27_145341_1793093216181.png',
        'attached_assets/Screenshot_2026-10-27_145412_1793093216181.png',
      ],
    },
    {
      id: 'bts-silom',
      name: 'BTS Silom Line',
      stationScheduleImages: [
        'attached_assets/Screenshot_2026-10-27_145438_1793093216180.png',
      ],
    },
    {
      id: 'bts-gold',
      name: 'BTS Gold Line',
      stationScheduleImages: [
        'attached_assets/Screenshot_2026-10-27_145759_1793093359602.png',
      ],
      serviceIntervalImages: [
        'attached_assets/Screenshot_2026-10-27_145824_1793093359601.png',
      ],
    },
  ],
  intervalTables: {
    weekdays: {
      label: 'Monday to Friday',
      periods: [
        { serviceHours: '06:00–07:00', sukhumvit: '5.00', silom: '6.00' },
        { serviceHours: '07:00–09:00', sukhumvit: '2.40*/5.20**', silom: '3.45' },
        { serviceHours: '09:00–09:30', sukhumvit: '3.35', silom: '6.00' },
        { serviceHours: '09:30–16:00', sukhumvit: '6.30', silom: '6.00' },
        { serviceHours: '16:00–16:30', sukhumvit: '4.25', silom: '6.00' },
        { serviceHours: '16:30–17:00', sukhumvit: '2.40*/5.20**', silom: '6.00' },
        { serviceHours: '17:00–20:00', sukhumvit: '2.40*/5.20**', silom: '3.45' },
        { serviceHours: '20:00–21:00', sukhumvit: '4.25', silom: '6.00' },
        { serviceHours: '21:00–22:00', sukhumvit: '6.00', silom: '6.00' },
        { serviceHours: '22:00–24:00', sukhumvit: '8.00', silom: '8.00' },
      ],
    },
    weekendsAndPublicHolidays: {
      label: 'Saturday to Sunday and Public Holiday',
      periods: [
        { serviceHours: '06:00–08:00', sukhumvit: '7.00', silom: '7.00' },
        { serviceHours: '08:00–09:00', sukhumvit: '5.55', silom: '7.00' },
        { serviceHours: '09:00–11:00', sukhumvit: '5.55', silom: '5.40' },
        { serviceHours: '11:00–21:00', sukhumvit: '4.30*/6.00**', silom: '5.40' },
        { serviceHours: '21:00–22:00', sukhumvit: '7.00', silom: '7.00' },
        { serviceHours: '22:00–24:00', sukhumvit: '8.00', silom: '8.00' },
      ],
    },
    goldLine: {
      weekdays: {
        label: 'Monday to Friday',
        periods: [
          { serviceHours: '06:00–11:00', interval: '20:00' },
          { serviceHours: '11:00–22:00', interval: '15:00' },
          { serviceHours: '22:00–24:00', interval: '20:00' },
        ],
      },
      weekendsAndPublicHolidays: {
        label: 'Saturday to Sunday and Public Holiday',
        periods: [
          { serviceHours: '06:00–11:00', interval: '20:00' },
          { serviceHours: '11:00–22:00', interval: '15:00' },
          { serviceHours: '22:00–24:00', interval: '20:00' },
        ],
      },
    },
  },
  stationTimetables: {
    goldLine: {
      directions: [
        {
          from: 'Krung Thon Buri',
          to: 'Khlong San',
          stations: [
            { code: 'G1', name: 'Krung Thon Buri', firstTrain: '06:00', lastTrain: '00:00' },
            { code: 'G2', name: 'Charoen Nakhon', firstTrain: '06:04', lastTrain: '00:04' },
            { code: 'G3', name: 'Khlong San', firstTrain: 'Last station', lastTrain: 'Last station' },
          ],
        },
        {
          from: 'Khlong San',
          to: 'Krung Thon Buri',
          stations: [
            { code: 'G3', name: 'Khlong San', firstTrain: '06:08', lastTrain: '00:08' },
            { code: 'G2', name: 'Charoen Nakhon', firstTrain: '06:10', lastTrain: '00:10' },
            { code: 'G1', name: 'Krung Thon Buri', firstTrain: 'Last station', lastTrain: 'Last station' },
          ],
        },
      ],
      lastTrainToAllGreenLineStations: [
        { code: 'G1', station: 'Krung Thon Buri', time: 'Last station' },
        { code: 'G2', station: 'Charoen Nakhon', time: '23:32' },
        { code: 'G3', station: 'Khlong San', time: '23:30' },
      ],
      greenLineConnectionNote:
        'Passengers arriving at Krung Thon Buri (G1) at 23:36 can travel to all Green Line stations.',
    },
  },
  notes: [
    'Station-level first-train, last-train, and supplementary-service tables are preserved in the linked source screenshots.',
    'The screenshot set does not show a publication/effective date.',
    'The source screenshot shows * and ** markers, but their footnote definitions were not supplied.',
    'The Gold Line screenshots include superscript 1 and 2 markers, but their footnote definitions were not supplied.',
  ],
} as const;
