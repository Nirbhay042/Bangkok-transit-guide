import assert from 'node:assert/strict';
import test from 'node:test';
import { createBasicTripDays } from '../src/lib/basic-trip-draft.ts';

test('keeps selected places in an editable three-day fallback draft', () => {
  const days = createBasicTripDays(
    { id: 'siam', name: 'Siam' },
    [{ id: 'wat-arun', name: 'Wat Arun' }],
    3,
  );

  assert.equal(days.length, 3);
  assert.deepEqual(days[0].stops.map((stop) => stop.placeId), ['siam', 'wat-arun']);
  assert.equal(days[1].stops.length, 0);
  assert.equal(days[2].stops.length, 0);
  assert.match(days[0].stops[1].transitTip, /Transport details were not generated/);
  assert.doesNotMatch(days[0].stops[1].transitTip, /BTS Silom|Saphan Taksin/);
});
