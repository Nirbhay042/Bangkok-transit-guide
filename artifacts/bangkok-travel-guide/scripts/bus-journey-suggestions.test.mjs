import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { findOneTransferBusJourneys } from '../src/lib/bus-journey-suggestions.ts';

const data = JSON.parse(await readFile(
  new URL('../src/data/bangkok-bus-routes-public.json', import.meta.url),
  'utf8',
));

test('suggests a route-data one-change journey from Victory Monument to Khao San Road', () => {
  const suggestions = findOneTransferBusJourneys(
    data.routes,
    'Victory Monument (Phaya Thai Side)',
    'Khao San Road',
    3,
  );

  assert.ok(suggestions.length > 0);
  assert.ok(suggestions.some((suggestion) => (
    suggestion.firstRoute.code === '59'
    && suggestion.secondRoute.code === '82'
    && suggestion.firstTransferStop.name === 'Sanamluang (Thammasat U.)'
    && suggestion.secondTransferStop.name === 'Sanamluang (Thammasat U.)'
  )));
});

test('uses other exact Victory Monument stop variants when one stop has no direct trip', () => {
  const suggestions = findOneTransferBusJourneys(
    data.routes,
    'Victory Monument (Din Daeng Side)',
    'Khao San Road',
    3,
  );

  assert.ok(suggestions.length > 0);
  assert.ok(suggestions.every((suggestion) => (
    suggestion.fromStop.name.startsWith('Victory Monument (')
  )));
});
