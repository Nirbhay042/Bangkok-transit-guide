import assert from 'node:assert/strict';
import test from 'node:test';
import { isSameMetroItinerary } from '../src/lib/metro-itinerary-alignment.ts';

test('rejects workbook station lists assigned to the wrong rail line', () => {
  const workbookLegs = [
    {
      lineName: 'BTS Sukhumvit Line',
      stops: [
        { name: 'Asok' },
        { name: 'QSNCC' },
        { name: 'Khlong Toei' },
        { name: 'Lumphini' },
        { name: 'Si Lom' },
      ],
    },
    {
      lineName: 'BTS Silom Line',
      stops: [
        { name: 'Sala Daeng' },
        { name: 'Chong Nonsi' },
        { name: 'Saint Louis' },
        { name: 'Surasak' },
        { name: 'Saphan Taksin' },
      ],
    },
  ];
  const mappedLegs = [
    {
      lineName: 'MRT Blue Line',
      stops: [
        { name: 'Asok' },
        { name: 'Sukhumvit' },
        { name: 'QSNCC' },
        { name: 'Khlong Toei' },
        { name: 'Lumphini' },
        { name: 'Si Lom' },
      ],
    },
    {
      lineName: 'BTS Silom Line',
      stops: [
        { name: 'Sala Daeng' },
        { name: 'Chong Nonsi' },
        { name: 'Saint Louis' },
        { name: 'Surasak' },
        { name: 'Saphan Taksin' },
      ],
    },
  ];

  assert.equal(isSameMetroItinerary(workbookLegs, mappedLegs), false);
});

test('accepts route legs when line labels and station order agree', () => {
  const legs = [
    {
      lineName: 'BTS Sukhumvit Line',
      stops: [{ name: 'Siam' }, { name: 'Mo Chit' }],
    },
    {
      lineName: 'Station transfer',
      stops: [{ name: 'Mo Chit' }, { name: 'Chatuchak Park' }],
    },
  ];

  assert.equal(isSameMetroItinerary(legs, structuredClone(legs)), true);
});
