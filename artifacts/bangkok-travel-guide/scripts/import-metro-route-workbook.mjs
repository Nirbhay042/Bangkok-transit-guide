#!/usr/bin/env node

import ExcelJS from 'exceljs';
import { readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const inputDirectory = process.argv[2];
if (!inputDirectory) {
  throw new Error('Usage: node scripts/import-metro-route-workbook.mjs <extracted-workbook-directory>');
}

const expectedHeaders = [
  'From Station',
  'From Line',
  'To Station',
  'To Line',
  'Fare (THB)',
  'Time (HH:MM)',
  'Time (min)',
  'Distance (km)',
  'Transfers',
  'Intermediate Count',
  'Intermediate Stations',
];
const files = readdirSync(inputDirectory)
  .filter((file) => /^bangkok_metro_routes_part_\d+\.xlsx$/i.test(file))
  .sort((left, right) => {
    const leftPart = Number(left.match(/part_(\d+)/i)?.[1]);
    const rightPart = Number(right.match(/part_(\d+)/i)?.[1]);
    return leftPart - rightPart;
  });

if (files.length !== 22) {
  throw new Error(`Expected 22 Metro workbook parts; found ${files.length}.`);
}

const rawRecords = [];
const stationNames = new Set();
const lineNames = new Set();
let sourceRowCount = 0;

function requiredText(value, field, file, rowNumber) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${file} row ${rowNumber}: ${field} is missing.`);
  }
  return value.trim();
}

function requiredInteger(value, field, file, rowNumber) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0) {
    throw new Error(`${file} row ${rowNumber}: invalid ${field} ${JSON.stringify(value)}.`);
  }
  return number;
}

for (const file of files) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(resolve(inputDirectory, file));
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new Error(`${file} does not contain a worksheet.`);

  const headers = sheet.getRow(1).values.slice(1).map((value) => String(value ?? '').trim());
  if (JSON.stringify(headers) !== JSON.stringify(expectedHeaders)) {
    throw new Error(`${file} has unexpected columns: ${JSON.stringify(headers)}.`);
  }

  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const cells = row.values.slice(1);
    if (cells.every((value) => value === null || value === undefined || value === '')) return;

    const [
      rawFrom,
      rawFromLine,
      rawTo,
      rawToLine,
      rawFare,
      rawTime,
      rawMinutes,
      rawDistance,
      rawTransfers,
      rawIntermediateCount,
      rawVia,
    ] = cells;
    const from = requiredText(rawFrom, 'From Station', file, rowNumber);
    const fromLine = requiredText(rawFromLine, 'From Line', file, rowNumber);
    const to = requiredText(rawTo, 'To Station', file, rowNumber);
    const toLine = requiredText(rawToLine, 'To Line', file, rowNumber);
    const via = requiredText(rawVia, 'Intermediate Stations', file, rowNumber);
    const fare = requiredInteger(rawFare, 'Fare (THB)', file, rowNumber);
    const timeMinutes = requiredInteger(rawMinutes, 'Time (min)', file, rowNumber);
    const transfers = requiredInteger(rawTransfers, 'Transfers', file, rowNumber);
    const intermediateCount = requiredInteger(rawIntermediateCount, 'Intermediate Count', file, rowNumber);
    const distance = Number(rawDistance);
    const distanceTenthsKm = Math.round(distance * 10);
    if (!Number.isFinite(distance) || distance < 0 || Math.abs(distanceTenthsKm / 10 - distance) > 0.000001) {
      throw new Error(`${file} row ${rowNumber}: invalid Distance (km) ${JSON.stringify(rawDistance)}.`);
    }

    const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(String(rawTime ?? '').trim());
    if (!timeMatch || Number(timeMatch[1]) * 60 + Number(timeMatch[2]) !== timeMinutes) {
      throw new Error(`${file} row ${rowNumber}: Time (HH:MM) and Time (min) do not match.`);
    }
    const markerCount = [...via.matchAll(/\[Transfer to [^\]]+\]/g)].length;
    if (markerCount !== transfers) {
      throw new Error(`${file} row ${rowNumber}: transfer markers (${markerCount}) do not match Transfers (${transfers}).`);
    }

    stationNames.add(from);
    stationNames.add(to);
    lineNames.add(fromLine);
    lineNames.add(toLine);
    rawRecords.push({
      from,
      to,
      fromLine,
      toLine,
      fare,
      timeMinutes,
      distanceTenthsKm,
      transfers,
      intermediateCount,
      via,
    });
    sourceRowCount += 1;
  });
}

const stations = [...stationNames].sort((left, right) => left.localeCompare(right, 'en'));
const lines = [...lineNames].sort((left, right) => left.localeCompare(right, 'en'));
const stationIds = new Map(stations.map((name, index) => [name, index]));
const lineIds = new Map(lines.map((name, index) => [name, index]));
const pathIds = new Map();
const paths = [];
const routeKeys = new Set();
const routes = [];
for (const record of rawRecords) {
  const steps = record.via === 'Direct (No intermediate stations)'
    ? []
    : record.via.split(' → ').map((token) => {
      const transfer = /^(.*?)\s+\[Transfer to ([^\]]+)\]$/.exec(token);
      const stationText = transfer?.[1] ?? token;
      const stationIndexes = stationText.split('/').map((name) => {
        const stationId = stationIds.get(name.trim());
        if (stationId === undefined) {
          throw new Error(`Unknown station ${JSON.stringify(name.trim())} in ${JSON.stringify(record.via)}.`);
        }
        return stationId.toString(36);
      });
      if (stationIndexes.length > 2) {
        throw new Error(`Unexpected interchange aliases in ${JSON.stringify(token)}.`);
      }
      const transferLine = transfer ? lineIds.get(transfer[2].trim()) : undefined;
      if (transfer && transferLine === undefined) {
        throw new Error(`Unknown transfer line ${JSON.stringify(transfer[2])}.`);
      }
      return `${stationIndexes.join('/')}${transferLine === undefined ? '' : `>${transferLine.toString(36)}`}`;
    });
  const encodedPath = steps.join(';');
  let pathId = pathIds.get(encodedPath);
  if (pathId === undefined) {
    pathId = paths.length;
    pathIds.set(encodedPath, pathId);
    paths.push(encodedPath);
  }
  const route = [
    stationIds.get(record.from),
    stationIds.get(record.to),
    lineIds.get(record.fromLine),
    lineIds.get(record.toLine),
    record.fare,
    record.timeMinutes,
    record.distanceTenthsKm,
    record.transfers,
    record.intermediateCount,
    pathId,
  ];
  const key = JSON.stringify(route);
  if (routeKeys.has(key)) continue;
  routeKeys.add(key);
  routes.push(route);
}

const pairKeys = new Set(routes.map(([from, to]) => `${from}:${to}`));
const payload = {
  schemaVersion: 1,
  sourcePartCount: files.length,
  sourceRowCount,
  candidateCount: routes.length,
  stationCount: stations.length,
  directedPairCount: pairKeys.size,
  stations,
  lines,
  paths,
  routes,
};
const outputPath = fileURLToPath(new URL('../src/data/metro-route-workbook.json', import.meta.url));
writeFileSync(outputPath, `${JSON.stringify(payload)}\n`, 'utf8');
console.log(JSON.stringify({
  outputPath,
  sourcePartCount: files.length,
  sourceRowCount,
  candidateCount: routes.length,
  stationCount: stations.length,
  directedPairCount: pairKeys.size,
  byteCount: Buffer.byteLength(JSON.stringify(payload)),
}, null, 2));
